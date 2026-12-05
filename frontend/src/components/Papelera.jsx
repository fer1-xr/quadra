import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Search, Trash2, History, RotateCcw, ShieldCheck } from 'lucide-react'
import PageHead from './PageHead'
import { supabase } from '../services/supabaseClient'
import { useCloudCollection } from '../services/useCloudCollection'
import { useContribuyente } from '../services/historialService'
import { listarMiembros } from '../services/estudio'
import { resumenDe } from './contable/ContableContext'
import {
  listarPapelera, listarModificaciones, restaurar,
  TIPOS_REGISTRO, DIAS_PAPELERA, EVENTO_RECARGA
} from '../services/papelera'
import '../styles/Historial.css'
import '../styles/Papelera.css'

const fFechaHora = (iso) => new Date(iso).toLocaleString('es-PY', {
  day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
})

const diasRestantes = (iso) => Math.max(0, DIAS_PAPELERA - Math.floor((Date.now() - new Date(iso)) / 86400000))

/** descripción corta de cualquier registro, para reconocerlo sin abrirlo */
function describir(kind, d) {
  if (!d) return ''
  const contable = resumenDe(kind, d)
  if (contable) return kind === 'comprobante' && d.fecha ? `${contable} · ${d.fecha}` : contable
  if (kind === 'cliente') return [d.razonSocial, d.ruc && `RUC ${d.ruc}`].filter(Boolean).join(' · ')
  if (kind === 'auditoria') return [d.accion, d.ref].filter(Boolean).join(' · ')
  if (kind === 'conciliacion') return [d.titulo || d.banco || d.cuenta, d.periodo].filter(Boolean).join(' · ')
  const texto = d.titulo || d.nombre || d.descripcion || d.concepto || d.texto || ''
  return [texto, d.fecha].filter(Boolean).join(' · ')
}

/**
 * Papelera: lo borrado en los últimos 90 días, y las versiones anteriores de lo modificado.
 * Todo lo lista la base (trigger sobre workspace_items); restaurar respeta los permisos.
 */
function Papelera() {
  const contribuyente = useContribuyente()
  const [clientes] = useCloudCollection('cliente', 'quadra_clientes')
  const [pestana, setPestana] = useState('borrados')
  const [alcance, setAlcance] = useState(contribuyente ? 'cliente' : 'todo')
  const [busqueda, setBusqueda] = useState('')
  const [borrados, setBorrados] = useState([])
  const [versiones, setVersiones] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [elegidos, setElegidos] = useState(() => new Set())
  const [trabajando, setTrabajando] = useState(false)
  const [nombres, setNombres] = useState({})

  const cargar = useCallback(async () => {
    setCargando(true)
    setError('')
    try {
      const [b, v] = await Promise.all([listarPapelera(), listarModificaciones()])
      setBorrados(b)
      setVersiones(v)
    } catch (err) {
      setError(err.message)
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  // también se actualiza si se deshace un borrado desde el aviso
  useEffect(() => {
    const alRestaurar = () => cargar()
    window.addEventListener(EVENTO_RECARGA, alRestaurar)
    return () => window.removeEventListener(EVENTO_RECARGA, alRestaurar)
  }, [cargar])

  // quién borró o modificó: vos, o el nombre del funcionario del estudio
  useEffect(() => {
    let vivo = true
    ;(async () => {
      const { data } = await supabase.auth.getSession()
      const yo = data?.session?.user?.id
      const mapa = yo ? { [yo]: 'vos' } : {}
      try {
        const miembros = await listarMiembros()
        miembros.forEach((m) => {
          if (m.user_id && m.user_id !== yo) mapa[m.user_id] = m.nombre || m.email
          if (m.owner_id && m.owner_id !== yo && !mapa[m.owner_id]) mapa[m.owner_id] = 'el titular del estudio'
        })
      } catch { /* sin estudio: solo «vos» */ }
      if (vivo) setNombres(mapa)
    })()
    return () => { vivo = false }
  }, [])

  const nombreCliente = useMemo(() => {
    const m = new Map(clientes.map((c) => [String(c.id), c.razonSocial || c.nombre || '']))
    return (id) => m.get(String(id)) || ''
  }, [clientes])

  const lista = pestana === 'borrados' ? borrados : versiones
  const visibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase()
    return lista.filter((v) => {
      if (alcance === 'cliente' && contribuyente) {
        const propio = v.kind === 'cliente'
          ? String(v.id) === String(contribuyente.clienteId)
          : String(v.data?.clienteId ?? '') === String(contribuyente.clienteId)
        if (!propio) return false
      }
      if (!q) return true
      const texto = `${TIPOS_REGISTRO[v.kind] || v.kind} ${describir(v.kind, v.data)} ${nombreCliente(v.data?.clienteId)}`.toLowerCase()
      return texto.includes(q)
    })
  }, [lista, busqueda, alcance, contribuyente, nombreCliente])

  useEffect(() => { setElegidos(new Set()) }, [pestana, alcance, busqueda])

  const alternar = (vid) => setElegidos((prev) => {
    const s = new Set(prev)
    if (s.has(vid)) s.delete(vid); else s.add(vid)
    return s
  })

  const hacerRestaurar = async (items) => {
    if (!items.length) return
    if (pestana === 'versiones') {
      // dos versiones del mismo registro: la segunda pisaría a la primera
      const claves = new Set(items.map((v) => `${v.kind}:${v.id}`))
      if (claves.size < items.length) {
        setError('Elegiste más de una versión del mismo registro. Elegí solo una por registro.')
        return
      }
    }
    setTrabajando(true)
    setError('')
    setMensaje('')
    try {
      const n = await restaurar(items)
      setMensaje(pestana === 'borrados'
        ? (n === 1 ? 'Se restauró 1 registro. Ya está de nuevo en su hoja.' : `Se restauraron ${n} registros. Ya están de nuevo en sus hojas.`)
        : (n === 1 ? 'El registro volvió a esa versión. La versión que tenía quedó guardada en esta lista.' : `${n} registros volvieron a la versión elegida.`))
      setElegidos(new Set())
    } catch (err) {
      setError(err.message)
    } finally {
      setTrabajando(false)
    }
  }

  const seleccion = visibles.filter((v) => elegidos.has(v.vid))
  const todosElegidos = visibles.length > 0 && seleccion.length === visibles.length

  return (
    <div className="q-sheet q-sheet--wide q-hist q-trash">
      <PageHead
        title="Papelera"
        lede={`Lo que se borra queda acá ${DIAS_PAPELERA} días y se puede restaurar. Cada cambio guarda también la versión anterior del registro.`}
        equation={[{ v: 'Borrado' }, { op: '=' }, { v: 'Recuperable' }]}
        caption={`${DIAS_PAPELERA} días en pantalla`}
      />

      <p className="q-trash__note">
        <ShieldCheck size={15} strokeWidth={1.8} aria-hidden="true" />
        La base guarda una copia de todo lo borrado o modificado durante 7 años, aunque ya no aparezca en esta lista. Si necesitás algo más viejo, escribinos.
      </p>

      <div className="q-hist__bar">
        <div className="q-hist__chips" role="tablist" aria-label="Qué mostrar">
          <button type="button" role="tab" aria-selected={pestana === 'borrados'} className={`q-hist__chip ${pestana === 'borrados' ? 'is-active' : ''}`} onClick={() => setPestana('borrados')}>
            <Trash2 size={14} strokeWidth={1.8} aria-hidden="true" /> Eliminados <span>{borrados.length}</span>
          </button>
          <button type="button" role="tab" aria-selected={pestana === 'versiones'} className={`q-hist__chip ${pestana === 'versiones' ? 'is-active' : ''}`} onClick={() => setPestana('versiones')}>
            <History size={14} strokeWidth={1.8} aria-hidden="true" /> Versiones anteriores <span>{versiones.length}</span>
          </button>
          {contribuyente && (
            <span className="q-trash__scope">
              <button type="button" className={`q-hist__chip ${alcance === 'cliente' ? 'is-active' : ''}`} aria-pressed={alcance === 'cliente'} onClick={() => setAlcance('cliente')}>
                {contribuyente.razonSocial}
              </button>
              <button type="button" className={`q-hist__chip ${alcance === 'todo' ? 'is-active' : ''}`} aria-pressed={alcance === 'todo'} onClick={() => setAlcance('todo')}>
                Todo el estudio
              </button>
            </span>
          )}
        </div>
        <label className="q-hist__search">
          <Search size={15} strokeWidth={1.8} aria-hidden="true" />
          <input type="search" placeholder="Buscar" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} aria-label="Buscar en la papelera" />
        </label>
      </div>

      {error && <div className="q-alert" role="alert">{error}</div>}
      {mensaje && <div className="q-alert is-ok" role="status">{mensaje}</div>}

      {cargando ? (
        <p className="q-hist__empty">Cargando…</p>
      ) : visibles.length === 0 ? (
        <div className="q-hist__empty">
          {pestana === 'borrados' ? <Trash2 size={24} strokeWidth={1.5} /> : <History size={24} strokeWidth={1.5} />}
          <p>
            {lista.length
              ? 'Nada coincide con el filtro.'
              : pestana === 'borrados'
                ? `No se borró nada en los últimos ${DIAS_PAPELERA} días.`
                : `No hay modificaciones en los últimos ${DIAS_PAPELERA} días.`}
          </p>
        </div>
      ) : (
        <>
          <div className="q-trash__actions">
            <label className="q-trash__all">
              <input type="checkbox" checked={todosElegidos} onChange={() => setElegidos(todosElegidos ? new Set() : new Set(visibles.map((v) => v.vid)))} />
              {seleccion.length ? `${seleccion.length} elegidos` : 'Elegir todos'}
            </label>
            <button type="button" className="q-btn q-btn--primary" disabled={!seleccion.length || trabajando} onClick={() => hacerRestaurar(seleccion)}>
              <RotateCcw size={15} strokeWidth={1.8} aria-hidden="true" />
              {trabajando ? 'Restaurando…' : pestana === 'borrados' ? 'Restaurar elegidos' : 'Volver a esas versiones'}
            </button>
          </div>

          <ul className="q-trash__list">
            {visibles.map((v) => {
              const autor = nombres[v.autor]
              const cliente = v.kind !== 'cliente' && nombreCliente(v.data?.clienteId)
              return (
                <li key={v.vid} className={`q-trash__item ${elegidos.has(v.vid) ? 'is-picked' : ''}`}>
                  <input type="checkbox" checked={elegidos.has(v.vid)} onChange={() => alternar(v.vid)} aria-label={`Elegir ${describir(v.kind, v.data) || TIPOS_REGISTRO[v.kind]}`} />
                  <div className="q-trash__body">
                    <span className="q-hist__mod">{TIPOS_REGISTRO[v.kind] || v.kind}</span>
                    <span className="q-trash__title">{describir(v.kind, v.data) || 'Sin descripción'}</span>
                    <span className="q-hist__dates">
                      {cliente && <span>{cliente}</span>}
                      <span>{pestana === 'borrados' ? 'Eliminado' : 'Versión del'} {fFechaHora(v.creado)}{autor ? ` · por ${autor}` : ''}</span>
                      {pestana === 'borrados' && <span>quedan {diasRestantes(v.creado)} días</span>}
                    </span>
                  </div>
                  <button type="button" className="q-hist__act" disabled={trabajando} onClick={() => hacerRestaurar([v])}>
                    <RotateCcw size={14} strokeWidth={1.8} aria-hidden="true" />
                    {pestana === 'borrados' ? 'Restaurar' : 'Volver a esta'}
                  </button>
                </li>
              )
            })}
          </ul>
        </>
      )}
    </div>
  )
}

export default Papelera
