/**
 * Permisos por acción de los usuarios del estudio.
 * El titular los elige para cada funcionario; la base de datos los hace cumplir (RLS,
 * migración estudio_permisos) y la app los usa para avisar antes de que falle un guardado.
 * Una clave ausente o permisos null = permitido (usuarios creados antes de esta opción).
 */

export const ACCIONES = [
  { id: 'cargar', titulo: 'Cargar', detalle: 'Agregar comprobantes, asientos, tareas, notas y demás registros nuevos.' },
  { id: 'editar', titulo: 'Modificar', detalle: 'Cambiar registros que ya están cargados.' },
  { id: 'borrar', titulo: 'Borrar', detalle: 'Eliminar registros y entradas del historial.' },
  { id: 'clientes', titulo: 'Gestionar clientes', detalle: 'Dar de alta, modificar y eliminar clientes del estudio.' }
]

const todos = (valor) => Object.fromEntries(ACCIONES.map((a) => [a.id, valor]))

export const PERFILES = [
  { id: 'completo', titulo: 'Acceso completo', permisos: todos(true) },
  { id: 'carga', titulo: 'Carga sin borrar', permisos: { cargar: true, editar: true, borrar: false, clientes: false } },
  { id: 'lectura', titulo: 'Sólo consulta', permisos: todos(false) }
]

/** Permisos completos (todas las claves) a partir de lo guardado. */
export const normalizar = (p) => Object.fromEntries(ACCIONES.map((a) => [a.id, p?.[a.id] !== false]))

/** Perfil que coincide con estos permisos, o 'personalizado'. */
export const perfilDe = (p) => {
  const n = normalizar(p)
  return PERFILES.find((f) => ACCIONES.every((a) => f.permisos[a.id] === n[a.id]))?.id || 'personalizado'
}

/** ¿El usuario puede hacer la acción? El titular (sin estudio) puede todo. */
export const puede = (user, accion) => user?.estudio?.permisos?.[accion] !== false

/** Resumen corto para la tabla del equipo. */
export function resumenPermisos(p) {
  const perfil = perfilDe(p)
  if (perfil !== 'personalizado') return PERFILES.find((f) => f.id === perfil).titulo
  const n = normalizar(p)
  return ACCIONES.filter((a) => n[a.id]).map((a) => a.titulo).join(', ') || 'Sólo consulta'
}

const VERBO = { cargar: 'cargar registros nuevos', editar: 'modificar registros', borrar: 'borrar registros', clientes: 'gestionar clientes' }

/** Aviso cuando la app descarta un cambio que el usuario no puede guardar. */
export const EVENTO_DENEGADO = 'quadra:permiso-denegado'
export function avisarDenegado(acciones) {
  const lista = [...new Set(acciones)].map((a) => VERBO[a] || a)
  const texto = lista.length > 1 ? `${lista.slice(0, -1).join(', ')} ni ${lista.at(-1)}` : lista[0]
  window.dispatchEvent(new CustomEvent(EVENTO_DENEGADO, { detail: { acciones, texto } }))
}
