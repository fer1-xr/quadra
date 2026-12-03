// Regla única de contraseñas de Quadra: registro, restablecer, cambiar y funcionarios del estudio.
// La misma regla está en supabase/functions/estudio-usuarios/index.ts (validarContrasena)
// y debe configurarse igual en Supabase → Authentication → Policies → Password.

export const PASSWORD_MIN = 10

// Símbolos que acepta Supabase Auth (Policies → Password requirements)
const SIMBOLO = /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/

export const PASSWORD_RULES = [
  { label: `${PASSWORD_MIN}+ caracteres`, test: (p) => p.length >= PASSWORD_MIN },
  { label: 'Una minúscula', test: (p) => /[a-z]/.test(p) },
  { label: 'Una mayúscula', test: (p) => /[A-Z]/.test(p) },
  { label: 'Un número', test: (p) => /\d/.test(p) },
  { label: 'Un símbolo (- _ . @ # ! …)', test: (p) => SIMBOLO.test(p) },
]

export const STRENGTH_LABELS = ['Muy débil', 'Muy débil', 'Débil', 'Regular', 'Fuerte', 'Muy fuerte']

export const fortaleza = (p = '') => PASSWORD_RULES.filter((r) => r.test(p)).length

// Devuelve el mensaje de error, o null si la contraseña cumple.
export function validarContrasena(p = '', email = '') {
  if (!p) return 'La contraseña es requerida'
  if (/^\s|\s$/.test(p)) return 'La contraseña no puede empezar ni terminar con espacios'
  const faltan = PASSWORD_RULES.filter((r) => !r.test(p)).map((r) => r.label.toLowerCase())
  if (faltan.length) return `A la contraseña le falta: ${faltan.join(', ')}`
  const usuario = String(email).split('@')[0].toLowerCase()
  if (usuario.length >= 4 && p.toLowerCase().includes(usuario)) return 'La contraseña no puede contener tu email'
  return null
}
