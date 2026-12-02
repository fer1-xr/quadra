import { supabase } from './supabaseClient'
import { miEstudio, olvidarEspacio } from './estudio'

// Forma del usuario que se guarda en localStorage y recibe la app.
// estudio: datos del estudio si es funcionario de uno (plan, clientes asignados, etc.); null si es titular.
const toLocalUser = (u, estudio = null) => ({
  id: u.id,
  email: u.email,
  name: u.user_metadata?.name || u.email.split('@')[0],
  avatar_url: u.user_metadata?.avatar_url || null,
  plan: u.user_metadata?.plan || 'auxiliar',
  estudio_nombre: u.user_metadata?.estudio_nombre || '',
  created_at: u.created_at,
  estudio,
})

export const authService = {
  // Registro de nuevo usuario
  signup: async (email, password, name) => {
    try {
      // Registrar con Supabase Auth
      const { data: authData, error: authError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            name: name,
          },
        },
      })

      if (authError) {
        console.error('Supabase signup error:', authError)
        throw new Error(authError.message || 'Error al registrarse')
      }

      // Guardar información en localStorage
      if (authData.user) {
        localStorage.setItem('quaedra_token', authData.session?.access_token || '')
        localStorage.setItem('quaedra_user', JSON.stringify({
          id: authData.user.id,
          email: authData.user.email,
          name: name,
        }))
      }

      return authData
    } catch (error) {
      console.error('Signup error:', error)
      throw new Error(error.message || 'Error al registrarse')
    }
  },

  // Login
  login: async (email, password) => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      })

      if (error) {
        if (/banned/i.test(error.message || '')) {
          throw new Error('Tu usuario está suspendido. Consultá con el administrador de tu estudio.')
        }
        throw new Error(error.message)
      }

      // Guardar sesión
      if (data.session) {
        olvidarEspacio()
        localStorage.setItem('quaedra_token', data.session.access_token)
        localStorage.setItem('quaedra_user', JSON.stringify(toLocalUser(data.user, await miEstudio())))
      }

      return data
    } catch (error) {
      throw new Error(error.message || 'Error al iniciar sesión')
    }
  },

  // Solicitar recuperación de contraseña
  forgotPassword: async (email) => {
    try {
      const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      })

      if (error) {
        // Solo se muestran errores que no revelan si el email existe.
        if (/rate|too many|seconds/i.test(error.message || '')) {
          throw new Error('Hiciste varios pedidos seguidos. Esperá un minuto e intentá de nuevo.')
        }
        console.error('resetPasswordForEmail:', error)
        return null
      }

      return data
    } catch (error) {
      throw new Error(error.message || 'Error al enviar el email de recuperación')
    }
  },

  // Restablecer contraseña con token
  resetPassword: async (token, newPassword) => {
    try {
      const { data, error } = await supabase.auth.updateUser({
        password: newPassword,
      })

      if (error) {
        throw new Error(error.message)
      }

      // Si alguien más tenía la sesión abierta en otro dispositivo, queda afuera.
      await supabase.auth.signOut({ scope: 'others' }).catch(() => {})

      return data
    } catch (error) {
      throw new Error(error.message || 'Error al restablecer la contraseña')
    }
  },

  // Logout
  logout: async () => {
    try {
      await supabase.auth.signOut()
      olvidarEspacio()
      localStorage.removeItem('quaedra_token')
      localStorage.removeItem('quaedra_user')
    } catch (error) {
      console.error('Error al cerrar sesión:', error)
    }
  },

  // Obtener token
  getToken: () => {
    return localStorage.getItem('quaedra_token')
  },

  // Obtener usuario
  getUser: () => {
    const user = localStorage.getItem('quaedra_user')
    return user ? JSON.parse(user) : null
  },

  // Verificar si está autenticado
  isAuthenticated: () => {
    return !!localStorage.getItem('quaedra_token')
  },

  // Perfil: datos de la cuenta en Supabase (fecha de alta, nombre, foto, plan)
  getProfile: async () => {
    const { data, error } = await supabase.auth.getUser()
    if (error || !data?.user) throw new Error(error?.message || 'No se pudo leer la cuenta')
    return toLocalUser(data.user, await miEstudio())
  },

  // Actualiza nombre, foto o plan (user_metadata) y la copia local
  updateProfile: async (changes) => {
    const { data, error } = await supabase.auth.updateUser({ data: changes })
    if (error) throw new Error(error.message || 'No se pudieron guardar los cambios')
    const user = toLocalUser(data.user, authService.getUser()?.estudio || null)
    localStorage.setItem('quaedra_user', JSON.stringify(user))
    return user
  },

  // Sube la foto de perfil al bucket "avatars" (carpeta del usuario que sube) y devuelve su URL pública.
  // El titular del estudio sube las de sus funcionarios a su propia carpeta con prefijo "equipo".
  uploadAvatar: async (userId, blob, prefijo = 'avatar') => {
    const path = `${userId}/${prefijo}-${Date.now()}.jpg`
    const { error } = await supabase.storage
      .from('avatars')
      .upload(path, blob, { contentType: 'image/jpeg', upsert: true })
    if (error) throw new Error(error.message || 'No se pudo subir la foto')
    const { data } = supabase.storage.from('avatars').getPublicUrl(path)
    return data.publicUrl
  },

  // Obtener sesión actual
  getCurrentSession: async () => {
    try {
      const { data, error } = await supabase.auth.getSession()
      if (error) throw error
      return data.session
    } catch (error) {
      console.error('Error al obtener sesión:', error)
      return null
    }
  },
}
