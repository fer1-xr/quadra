import { supabase } from './supabaseClient'

/**
 * Usuarios del estudio.
 * Desde el plan Contador Independiente, el titular de la cuenta administra su estudio
 * y crea usuarios para sus funcionarios. Los funcionarios trabajan sobre los datos del
 * estudio, que quedan guardados a nombre del titular (ver migración estudio_usuarios).
 */

// id del dueño de los datos que ve el usuario: el titular de su estudio, o él mismo
let cacheEspacio = { userId: null, espacioId: null }

export async function espacioId(userId) {
  if (!userId) return null
  if (cacheEspacio.userId === userId && cacheEspacio.espacioId) return cacheEspacio.espacioId
  const { data, error } = await supabase.rpc('espacio_id')
  // sin la función (migración no aplicada) o sin conexión: trabaja sobre lo propio
  const id = !error && data ? data : userId
  cacheEspacio = { userId, espacioId: id }
  return id
}

export const olvidarEspacio = () => { cacheEspacio = { userId: null, espacioId: null } }

/** Datos del estudio si el usuario es funcionario de uno; null si es titular de su cuenta. */
export async function miEstudio() {
  const { data, error } = await supabase.rpc('mi_estudio')
  if (error) return null
  return data || null
}

export async function listarMiembros() {
  const { data, error } = await supabase
    .from('estudio_miembros')
    .select('*') // incluye avatar_url cuando la migración estudio_miembros_avatar está aplicada
    .order('created_at', { ascending: true })
  if (error) throw new Error(error.message || 'No se pudieron leer los usuarios del estudio')
  return data
}

// Llama a la función estudio-usuarios y devuelve su respuesta, o lanza su mensaje de error.
async function llamar(body) {
  const { data, error } = await supabase.functions.invoke('estudio-usuarios', { body })
  if (error) {
    let mensaje = error.message
    try {
      const j = await error.context?.json?.()
      if (j?.error) mensaje = j.error
    } catch { /* respuesta sin JSON */ }
    throw new Error(mensaje || 'No se pudo completar la operación')
  }
  if (data?.error) throw new Error(data.error)
  return data
}

/** Copia la foto del funcionario a su fila del estudio (no hace nada si es titular). */
export async function sincronizarMiFoto(url) {
  try { await supabase.rpc('sincronizar_mi_foto', { url: url || '' }) } catch { /* sin la migración */ }
}

export const crearMiembro = (m) => llamar({ accion: 'crear', ...m }).then((r) => r.miembro)
export const actualizarMiembro = (userId, cambios) => llamar({ accion: 'actualizar', user_id: userId, ...cambios }).then((r) => r.miembro)
export const cambiarContrasenaMiembro = (userId, password) => llamar({ accion: 'contrasena', user_id: userId, password })
export const eliminarMiembro = (userId) => llamar({ accion: 'eliminar', user_id: userId })

/** Contraseña inicial legible para entregar al funcionario. */
export function contrasenaSugerida() {
  const letras = 'abcdefghjkmnpqrstuvwxyz'
  const may = 'ABCDEFGHJKLMNPQRSTUVWXYZ'
  const nums = '23456789'
  const r = (s) => s[crypto.getRandomValues(new Uint32Array(1))[0] % s.length]
  return `${r(may)}${Array.from({ length: 5 }, () => r(letras)).join('')}-${Array.from({ length: 4 }, () => r(nums)).join('')}`
}
