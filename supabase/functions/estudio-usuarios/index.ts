// Quadra · usuarios del estudio
// El titular de un plan con equipo (Contador Independiente o superior) crea,
// modifica, suspende y elimina los usuarios de sus funcionarios.
// Corre con la service role: es lo único que puede crear cuentas en Supabase Auth.
//
// POST { accion: 'crear' | 'actualizar' | 'contrasena' | 'eliminar', ... }
import { createClient } from 'npm:@supabase/supabase-js@2'

// Usuarios adicionales al titular por plan (null = sin tope). Igual que frontend/src/services/planes.js
const MAX_USUARIOS: Record<string, number | null> = {
  independiente: 2,
  profesional: 5,
  estudio: null,
  senior: null,
}

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
const falla = (error: string, status = 400) => json({ error }, status)

const BAN_INDEFINIDO = '876000h' // 100 años

// Símbolos que acepta Supabase Auth (Policies → Password requirements)
const SIMBOLO = /[!@#$%^&*()_+\-=[\]{};'\\:"|<>?,./`~]/

// Misma regla que frontend/src/services/passwordPolicy.js
const validarContrasena = (p: string, email = ''): string | null => {
  if (/^\s|\s$/.test(p)) return 'La contraseña no puede empezar ni terminar con espacios.'
  const faltan: string[] = []
  if (p.length < 10) faltan.push('10+ caracteres')
  if (!/[a-z]/.test(p)) faltan.push('una minúscula')
  if (!/[A-Z]/.test(p)) faltan.push('una mayúscula')
  if (!/\d/.test(p)) faltan.push('un número')
  if (!SIMBOLO.test(p)) faltan.push('un símbolo')
  if (faltan.length) return `A la contraseña le falta: ${faltan.join(', ')}.`
  const usuario = email.split('@')[0].toLowerCase()
  if (usuario.length >= 4 && p.toLowerCase().includes(usuario)) return 'La contraseña no puede contener el email.'
  return null
}

// Permisos por acción. Igual que frontend/src/services/permisos.js; null = todo permitido
const ACCIONES = ['cargar', 'editar', 'borrar', 'clientes']
const limpiarPermisos = (v: unknown): Record<string, boolean> | null => {
  if (v == null) return null
  if (typeof v !== 'object' || Array.isArray(v)) throw new Error('permisos debe ser un objeto o null')
  const p = Object.fromEntries(ACCIONES.map((a) => [a, (v as Record<string, unknown>)[a] !== false]))
  return Object.values(p).every(Boolean) ? null : p
}

const limpiarClientes = (v: unknown): string[] | null => {
  if (v == null) return null
  if (!Array.isArray(v)) throw new Error('clientes debe ser una lista o null')
  return [...new Set(v.map((x) => String(x)).filter(Boolean))]
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return falla('Método no permitido', 405)

  const url = Deno.env.get('SUPABASE_URL')!
  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { autoRefreshToken: false, persistSession: false },
  })

  // quién llama
  const token = (req.headers.get('Authorization') || '').replace(/^Bearer\s+/i, '')
  const { data: quien, error: errQuien } = await admin.auth.getUser(token)
  if (errQuien || !quien?.user) return falla('Sesión no válida', 401)
  const titular = quien.user

  const { data: esMiembro } = await admin
    .from('estudio_miembros').select('owner_id').eq('user_id', titular.id).maybeSingle()
  if (esMiembro) return falla('Sólo el administrador del estudio puede gestionar usuarios.', 403)

  const plan = String(titular.user_metadata?.plan || 'auxiliar')
  if (!(plan in MAX_USUARIOS)) {
    return falla('Tu plan no incluye usuarios para funcionarios. Subí a Contador Independiente o superior.', 403)
  }
  const tope = MAX_USUARIOS[plan]

  let body: Record<string, unknown>
  try { body = await req.json() } catch { return falla('Pedido inválido') }
  const accion = String(body.accion || '')

  const contarActivos = async () => {
    const { count } = await admin.from('estudio_miembros')
      .select('user_id', { count: 'exact', head: true })
      .eq('owner_id', titular.id).eq('activo', true)
    return count || 0
  }

  // foto del funcionario: sólo URLs públicas de la carpeta del titular en el bucket avatars (o null para quitarla)
  const carpetaFotos = `${url}/storage/v1/object/public/avatars/${titular.id}/`
  const limpiarFoto = (v: unknown): string | null => {
    if (v == null || v === '') return null
    const s = String(v)
    if (!s.startsWith(carpetaFotos) || s.includes('..')) throw new Error('Foto de perfil inválida.')
    return s
  }

  // miembro del estudio de quien llama
  const miembroDe = async (id: unknown) => {
    if (!id) return null
    const { data } = await admin.from('estudio_miembros').select('*')
      .eq('user_id', String(id)).eq('owner_id', titular.id).maybeSingle()
    return data
  }

  try {
    if (accion === 'crear') {
      const email = String(body.email || '').trim().toLowerCase()
      const password = String(body.password || '')
      const nombre = String(body.nombre || '').trim()
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return falla('Email inválido.')
      const errorClave = validarContrasena(password, email)
      if (errorClave) return falla(errorClave)
      if (!nombre) return falla('Falta el nombre del funcionario.')
      let foto: string | null
      try { foto = limpiarFoto(body.avatar_url) } catch (e) { return falla((e as Error).message) }
      if (tope != null && (await contarActivos()) >= tope) {
        return falla(`Tu plan permite hasta ${tope} usuarios además del tuyo. Subí de plan para agregar más.`, 409)
      }

      const { data: creado, error } = await admin.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { name: nombre, estudio_owner: titular.id, ...(foto ? { avatar_url: foto } : {}) },
      })
      if (error || !creado?.user) {
        const ya = /already|registered|exists/i.test(error?.message || '')
        return falla(ya ? 'Ya existe una cuenta de Quadra con ese email.' : (error?.message || 'No se pudo crear el usuario.'), ya ? 409 : 400)
      }

      const fila = {
        user_id: creado.user.id,
        owner_id: titular.id,
        nombre,
        email,
        cargo: String(body.cargo || '').trim() || null,
        clientes: limpiarClientes(body.clientes),
        contable: body.contable !== false,
        permisos: limpiarPermisos(body.permisos),
        activo: true,
        ...(foto ? { avatar_url: foto } : {}),
      }
      const { data, error: errFila } = await admin.from('estudio_miembros').insert(fila).select().single()
      if (errFila) {
        await admin.auth.admin.deleteUser(creado.user.id) // no dejar cuentas sueltas
        throw errFila
      }
      return json({ miembro: data })
    }

    const miembro = await miembroDe(body.user_id)
    if (!miembro) return falla('Ese usuario no pertenece a tu estudio.', 404)

    if (accion === 'actualizar') {
      const cambios: Record<string, unknown> = {}
      if ('nombre' in body) {
        const n = String(body.nombre || '').trim()
        if (!n) return falla('El nombre no puede quedar vacío.')
        cambios.nombre = n
      }
      if ('cargo' in body) cambios.cargo = String(body.cargo || '').trim() || null
      if ('clientes' in body) cambios.clientes = limpiarClientes(body.clientes)
      if ('contable' in body) cambios.contable = body.contable !== false
      if ('permisos' in body) cambios.permisos = limpiarPermisos(body.permisos)
      if ('avatar_url' in body) {
        try { cambios.avatar_url = limpiarFoto(body.avatar_url) } catch (e) { return falla((e as Error).message) }
      }
      if ('activo' in body) {
        const activo = body.activo !== false
        if (activo && !miembro.activo && tope != null && (await contarActivos()) >= tope) {
          return falla(`Tu plan permite hasta ${tope} usuarios activos además del tuyo.`, 409)
        }
        cambios.activo = activo
        // suspendido = no puede iniciar sesión
        const { error } = await admin.auth.admin.updateUserById(miembro.user_id, {
          ban_duration: activo ? 'none' : BAN_INDEFINIDO,
        })
        if (error) throw error
      }
      // nombre y foto también en la cuenta del funcionario (los ve en la barra lateral y Mi Cuenta)
      const meta: Record<string, unknown> = {}
      if (cambios.nombre) meta.name = cambios.nombre
      if ('avatar_url' in cambios) meta.avatar_url = cambios.avatar_url
      if (Object.keys(meta).length) {
        await admin.auth.admin.updateUserById(miembro.user_id, { user_metadata: meta })
      }
      const { data, error } = await admin.from('estudio_miembros').update(cambios)
        .eq('user_id', miembro.user_id).select().single()
      if (error) throw error
      return json({ miembro: data })
    }

    if (accion === 'contrasena') {
      const password = String(body.password || '')
      const errorClave = validarContrasena(password, String(miembro.email || ''))
      if (errorClave) return falla(errorClave)
      const { error } = await admin.auth.admin.updateUserById(miembro.user_id, { password })
      if (error) throw error
      return json({ ok: true })
    }

    if (accion === 'eliminar') {
      // lo que cargó en el estudio queda (está a nombre del titular); se borra la cuenta y sus favoritos
      const { error } = await admin.auth.admin.deleteUser(miembro.user_id)
      if (error) throw error
      return json({ ok: true })
    }

    return falla('Acción desconocida.')
  } catch (err) {
    console.error(accion, err)
    return falla((err as Error)?.message || 'Error inesperado', 500)
  }
})
