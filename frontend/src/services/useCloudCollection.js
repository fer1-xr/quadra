import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabaseClient'
import { espacioId } from './estudio'
import { authService } from './authService'
import { puede, avisarDenegado } from './permisos'
import { avisarBorrado, EVENTO_RECARGA } from './papelera'

const TABLE = 'workspace_items'
const SAVE_DELAY = 500
// filas por pedido: el «Max rows» de la API de Supabase (1000 por defecto)
export const PAGINA = 1000
// copia local por colección: más grande no conviene (localStorage tiene ~5 MB para todo el sitio)
const MAX_CACHE = 1_000_000

const readCache = (key) => {
  try {
    const raw = localStorage.getItem(key)
    const parsed = raw ? JSON.parse(raw) : null
    return Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

const quitarCache = (key) => {
  try { localStorage.removeItem(key) } catch { /* sin storage */ }
}

/**
 * Guarda la copia local sin romper nada: si es muy grande o el navegador no tiene
 * lugar, la borra (los datos siguen en la nube; solo se pierde la carga instantánea).
 */
const writeCache = (key, items) => {
  try {
    const json = JSON.stringify(items)
    if (json.length > MAX_CACHE) { quitarCache(key); return }
    localStorage.setItem(key, json)
  } catch {
    quitarCache(key)
  }
}

/**
 * Lee todas las filas de una consulta, de a PAGINA por pedido.
 * `armar` devuelve la consulta ya filtrada y ordenada (sin .range).
 */
export async function leerTodo(armar) {
  const filas = []
  for (let desde = 0; ; desde += PAGINA) {
    const { data, error } = await armar().range(desde, desde + PAGINA - 1)
    if (error) return { data: null, error }
    filas.push(...data)
    if (data.length < PAGINA) return { data: filas, error: null }
  }
}

/**
 * Lista persistida en Supabase (tabla workspace_items), con copia local
 * para mostrar los datos al instante y seguir funcionando sin conexión.
 *
 * kind:      'cliente' | 'tarea' | 'meta' | 'recordatorio' | 'nota' | 'favorito' | 'comprobante' | …
 * legacyKey: clave antigua de localStorage; si la cuenta aún no tiene datos
 *            en la nube, lo guardado ahí se sube una sola vez.
 * clienteId: (opcional) trae solo los registros de ese contribuyente (data->>'clienteId').
 *            Sin él se trae la colección entera del estudio.
 *
 * Devuelve [items, setItems, status]. status: 'loading' | 'saved' | 'saving' | 'local' | 'error'
 */
export function useCloudCollection(kind, legacyKey, { clienteId } = {}) {
  const filtro = clienteId == null || clienteId === '' ? null : String(clienteId)
  const [items, setItems] = useState([])
  const [status, setStatus] = useState('loading')
  const [ready, setReady] = useState(false)
  // sube cuando se restaura algo de este tipo desde la papelera: vuelve a leer la base
  const [recarga, setRecarga] = useState(0)

  useEffect(() => {
    const alRestaurar = (e) => { if (e.detail?.kinds?.includes(kind)) setRecarga((n) => n + 1) }
    window.addEventListener(EVENTO_RECARGA, alRestaurar)
    return () => window.removeEventListener(EVENTO_RECARGA, alRestaurar)
  }, [kind])

  const ctx = useRef({ userId: null, cacheKey: null, remote: new Map(), online: false })
  const timer = useRef(null)
  const latest = useRef(items)
  latest.current = items

  const sync = useCallback(async () => {
    const { userId, remote } = ctx.current
    if (!ctx.current.online || !userId) return
    let list = latest.current

    // permisos del funcionario: lo que no puede guardar se deshace acá (la base igual lo rechazaría)
    const user = kind === 'favorito' ? null : authService.getUser()
    const permite = (accion) => puede(user, kind === 'cliente' ? 'clientes' : accion)
    const denegadas = []

    const upserts = []
    const seen = new Set()
    const corregida = []
    for (const item of list) {
      const id = String(item.id)
      const json = JSON.stringify(item)
      const antes = remote.get(id)
      if (antes === json) { seen.add(id); corregida.push(item); continue }
      const accion = antes === undefined ? 'cargar' : 'editar'
      if (!permite(accion)) {
        denegadas.push(kind === 'cliente' ? 'clientes' : accion)
        if (antes !== undefined) { seen.add(id); corregida.push(JSON.parse(antes)) }
        continue
      }
      seen.add(id)
      corregida.push(item)
      upserts.push({ user_id: userId, kind, id, data: item, json })
    }
    let deletes = [...remote.keys()].filter((id) => !seen.has(id))
    if (deletes.length && !permite('borrar')) {
      denegadas.push(kind === 'cliente' ? 'clientes' : 'borrar')
      deletes.forEach((id) => corregida.push(JSON.parse(remote.get(id))))
      deletes = []
    }
    if (denegadas.length) {
      list = corregida
      latest.current = corregida
      setItems(corregida)
      avisarDenegado(denegadas)
    }
    if (!upserts.length && !deletes.length) {
      setStatus('saved')
      return
    }

    setStatus('saving')
    try {
      if (upserts.length) {
        const { error } = await supabase
          .from(TABLE)
          .upsert(upserts.map(({ json, ...row }) => row), { onConflict: 'user_id,kind,id' })
        if (error) throw error
        upserts.forEach((u) => remote.set(u.id, u.json))
      }
      if (deletes.length) {
        const { error } = await supabase.from(TABLE).delete().eq('user_id', userId).eq('kind', kind).in('id', deletes)
        if (error) throw error
        deletes.forEach((id) => remote.delete(id))
        // quedan en la papelera (trigger de la base): el aviso ofrece deshacer
        if (kind !== 'favorito') avisarBorrado(kind, deletes)
      }
      setStatus('saved')
    } catch (err) {
      console.error(`No se pudo guardar ${kind} en la base de datos:`, err)
      setStatus('error')
    }
  }, [kind])

  // carga inicial (y al cambiar de contribuyente)
  useEffect(() => {
    let cancelled = false
    // lo pendiente del contribuyente anterior se guarda antes de cambiar de contexto
    if (timer.current) {
      clearTimeout(timer.current)
      timer.current = null
      sync()
    }
    ctx.current = { userId: null, cacheKey: null, remote: new Map(), online: false }
    setReady(false)
    setStatus('loading')

    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      const sesionId = session?.user?.id || null
      // los datos son del estudio (titular); los favoritos, de cada usuario
      const userId = kind === 'favorito' ? sesionId : await espacioId(sesionId)
      if (cancelled) return
      const cuenta = userId || 'local'
      const cacheKey = filtro ? `${legacyKey}:${cuenta}:c${filtro}` : `${legacyKey}:${cuenta}`
      ctx.current = { userId, cacheKey, remote: new Map(), online: false }

      let cached
      if (filtro) {
        // la copia de antes (toda la colección del estudio) ocupa lugar y ya no se usa
        const vieja = readCache(`${legacyKey}:${cuenta}`)
        if (vieja) quitarCache(`${legacyKey}:${cuenta}`)
        cached = readCache(cacheKey) ?? (vieja || readCache(legacyKey) || []).filter((x) => String(x.clienteId) === filtro)
      } else {
        cached = readCache(cacheKey) ?? readCache(legacyKey) ?? []
      }
      setItems(cached)

      if (!userId) {
        setStatus('local')
        setReady(true)
        return
      }

      const { data, error } = await leerTodo(() => {
        let q = supabase.from(TABLE).select('id, data').eq('user_id', userId).eq('kind', kind)
        if (filtro) q = q.eq('data->>clienteId', filtro)
        return q.order('created_at', { ascending: true }).order('id', { ascending: true })
      })

      if (cancelled) return

      if (error) {
        console.error(`No se pudo leer ${kind} de la base de datos:`, error)
        setStatus('error')
        setReady(true)
        return
      }

      ctx.current.online = true
      data.forEach((row) => ctx.current.remote.set(row.id, JSON.stringify(row.data)))

      if (data.length || filtro) {
        // por contribuyente, la nube manda: una copia local vieja no se vuelve a subir
        setItems(data.map((row) => row.data))
        setStatus('saved')
      } else {
        // cuenta sin datos en la nube: subir lo que había en este equipo
        setStatus(cached.length ? 'saving' : 'saved')
      }
      setReady(true)
    })()

    return () => { cancelled = true }
  }, [kind, legacyKey, filtro, recarga]) // eslint-disable-line react-hooks/exhaustive-deps

  // guardar cada cambio (solo después de cargar, para no pisar datos)
  useEffect(() => {
    if (!ready) return
    const { cacheKey } = ctx.current
    if (cacheKey) writeCache(cacheKey, items)
    if (!ctx.current.online) return

    clearTimeout(timer.current)
    timer.current = setTimeout(() => { timer.current = null; sync() }, SAVE_DELAY)
  }, [items, ready, sync])

  // no perder el último cambio al salir de la hoja
  useEffect(() => () => {
    if (timer.current) {
      clearTimeout(timer.current)
      sync()
    }
  }, [sync])

  return [items, setItems, status]
}

export const SYNC_LABELS = {
  loading: 'Cargando…',
  saving: 'Guardando…',
  saved: 'Guardado en la nube',
  local: 'Guardado solo en este equipo',
  error: 'No se pudo guardar en la nube'
}
