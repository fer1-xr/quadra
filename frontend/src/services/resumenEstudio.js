import { useEffect, useState } from 'react'
import { supabase } from './supabaseClient'
import { espacioId } from './estudio'
import { leerTodo } from './useCloudCollection'

/**
 * Lo que se aprende de los demás contribuyentes del estudio (quién emite cada timbrado,
 * qué RUC ya se usaron), sin traer sus comprobantes completos: solo los campos necesarios.
 * No incluye al contribuyente `excluir` (sus datos completos ya están cargados).
 */
const CAMPOS = {
  comprobante: 'id, clienteId:data->>clienteId, tipo:data->>tipo, timbrado:data->>timbrado, personaRuc:data->>personaRuc, personaNombre:data->>personaNombre, fecha:data->>fecha',
  timbrado: 'id, clienteId:data->>clienteId, numero:data->>numero, inicio:data->>inicio'
}

const VACIO = { comprobantes: [], timbrados: [] }

export function useResumenEstudio(excluir, activo = true) {
  const [resumen, setResumen] = useState(VACIO)
  useEffect(() => {
    let vivo = true
    setResumen(VACIO)
    if (!activo) return () => { vivo = false }
    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      const userId = await espacioId(session?.user?.id || null)
      if (!userId || !vivo) return
      const leer = (kind) => leerTodo(() => {
        let q = supabase.from('workspace_items').select(CAMPOS[kind]).eq('user_id', userId).eq('kind', kind)
        if (excluir != null) q = q.neq('data->>clienteId', String(excluir))
        return q.order('created_at', { ascending: true }).order('id', { ascending: true })
      })
      const [c, t] = await Promise.all([leer('comprobante'), leer('timbrado')])
      if (!vivo) return
      if (c.error || t.error) console.error('No se pudo leer el resumen del estudio:', c.error || t.error)
      setResumen({ comprobantes: c.data || [], timbrados: t.data || [] })
    })().catch((e) => console.error('No se pudo leer el resumen del estudio:', e))
    return () => { vivo = false }
  }, [excluir, activo])
  return resumen
}
