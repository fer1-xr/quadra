import { supabase } from './supabaseClient'
import { leerTodo } from './useCloudCollection'

/**
 * Papelera y versiones anteriores (tabla workspace_versiones, migración versiones_papelera).
 * La base guarda sola, con un trigger, la versión anterior de cada registro que se modifica
 * o se borra. La app solo lee y restaura: restaurar_versiones() corre con los permisos del
 * usuario, así que un funcionario solo recupera lo que podría volver a cargar.
 */

/** días que se muestran en la papelera (en la base se conserva 7 años) */
export const DIAS_PAPELERA = 90

/** useCloudCollection avisa los borrados con este evento: { kind, ids, cantidad } */
export const EVENTO_BORRADO = 'quadra:registros-borrados'
/** tras restaurar: las colecciones de ese tipo vuelven a leer la base. detail: { kinds } */
export const EVENTO_RECARGA = 'quadra:datos-restaurados'

export const avisarBorrado = (kind, ids) =>
  window.dispatchEvent(new CustomEvent(EVENTO_BORRADO, { detail: { kind, ids, cantidad: ids.length } }))

const avisarRecarga = (kinds) =>
  window.dispatchEvent(new CustomEvent(EVENTO_RECARGA, { detail: { kinds: [...new Set(kinds)] } }))

export const TIPOS_REGISTRO = {
  cliente: 'Cliente',
  comprobante: 'Comprobante',
  cuenta: 'Cuenta contable',
  persona: 'Cliente o proveedor',
  activo: 'Activo fijo',
  timbrado: 'Timbrado',
  formulario: 'Datos de formulario',
  dependiente: 'Dependiente',
  rubrica: 'Rúbrica',
  conciliacion: 'Conciliación bancaria',
  tarea: 'Tarea',
  meta: 'Meta',
  recordatorio: 'Recordatorio',
  nota: 'Nota',
  auditoria: 'Registro de auditoría'
}

const desde = () => new Date(Date.now() - DIAS_PAPELERA * 86400000).toISOString()

/** Registros borrados en los últimos 90 días que todavía no se restauraron, el más reciente primero. */
export async function listarPapelera() {
  const { data, error } = await leerTodo(() => supabase
    .from('workspace_versiones')
    .select('vid, kind, id, data, autor, creado')
    .eq('operacion', 'DELETE')
    .is('restaurado', null)
    .neq('kind', 'favorito')
    .gte('creado', desde())
    .order('creado', { ascending: false })
    .order('vid', { ascending: false }))
  if (error) throw new Error(error.message || 'No se pudo leer la papelera')
  return data
}

/** Versiones anteriores (modificaciones) de los últimos 90 días, la más reciente primero. */
export async function listarModificaciones() {
  const { data, error } = await supabase
    .from('workspace_versiones')
    .select('vid, kind, id, data, autor, creado')
    .eq('operacion', 'UPDATE')
    .neq('kind', 'favorito')
    .gte('creado', desde())
    .order('creado', { ascending: false })
    .limit(500)
  if (error) throw new Error(error.message || 'No se pudieron leer las versiones anteriores')
  return data
}

/**
 * Vuelve a poner en su lugar las versiones elegidas (borradas o anteriores).
 * Devuelve cuántas se restauraron; las que el usuario no puede escribir hacen fallar el pedido.
 */
export async function restaurar(versiones) {
  if (!versiones.length) return 0
  const { data, error } = await supabase.rpc('restaurar_versiones', { vids: versiones.map((v) => v.vid) })
  if (error) {
    const sinPermiso = error.code === '42501' || /row-level security/i.test(error.message || '')
    throw new Error(sinPermiso
      ? 'Tu usuario no tiene permiso para volver a cargar estos registros.'
      : (error.message || 'No se pudo restaurar'))
  }
  avisarRecarga(versiones.map((v) => v.kind))
  return data ?? versiones.length
}

/** Deshacer un borrado recién hecho: busca esas bajas en la papelera y las restaura. */
export async function deshacerBorrado(kind, ids) {
  const { data, error } = await supabase
    .from('workspace_versiones')
    .select('vid, kind, id')
    .eq('operacion', 'DELETE')
    .eq('kind', kind)
    .in('id', ids)
    .is('restaurado', null)
    .order('vid', { ascending: false })
  if (error) throw new Error(error.message || 'No se pudo deshacer')
  // si un mismo registro se borró más de una vez, vuelve su última versión
  const ultima = new Map()
  data.forEach((v) => { if (!ultima.has(v.id)) ultima.set(v.id, v) })
  return restaurar([...ultima.values()])
}
