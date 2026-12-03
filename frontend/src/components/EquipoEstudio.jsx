import React, { useEffect, useMemo, useRef, useState } from 'react'
import { UserPlus, Pencil, KeyRound, Trash2, X, Check, Copy, RefreshCw, PauseCircle, PlayCircle, Building2, Users, ListChecks, Search, Camera } from 'lucide-react'
import PageHead, { Figures } from './PageHead'
import { useCloudCollection } from '../services/useCloudCollection'
import { authService } from '../services/authService'
import { planDe, usuariosDisponibles } from '../services/planes'
import {
  listarMiembros, crearMiembro, actualizarMiembro, cambiarContrasenaMiembro, eliminarMiembro, contrasenaSugerida
} from '../services/estudio'
import { validarContrasena } from '../services/passwordPolicy'
import { errorFoto, prepararFoto } from '../services/fotoPerfil'
import { ACCIONES, PERFILES, normalizar, perfilDe, resumenPermisos } from '../services/permisos'
import '../styles/EquipoEstudio.css'

const VACIO = { nombre: '', email: '', cargo: '', password: '', todos: true, clientes: [], contable: true, avatar: null, permisos: normalizar(null) }

// Foto del funcionario, o sus iniciales si no tiene
function Avatar({ nombre, url, chica }) {
  return (
    <span className={`q-equipo__inicial ${chica ? 'is-chica' : ''}`} aria-hidden="true">
      {url ? <img src={url} alt="" /> : iniciales(nombre)}
    </span>
  )
}

const iniciales = (nombre) => {
  const partes = String(nombre || '').trim().split(/\s+/).filter(Boolean)
  if (!partes.length) return '·'
  return (partes[0][0] + (partes.length > 1 ? partes.at(-1)[0] : '')).toUpperCase()
}

// sin tildes ni mayúsculas, y el RUC sin guion, para buscar
const normal = (t) => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

/**
 * Elige los clientes que atiende un funcionario: búsqueda por razón social o RUC,
 * marcar/desmarcar lo filtrado y contador de elegidos.
 */
function SelectorClientes({ clientes, elegidos, onCambiar }) {
  const [busqueda, setBusqueda] = useState('')
  const [soloElegidos, setSoloElegidos] = useState(false)
  const set = useMemo(() => new Set(elegidos), [elegidos])

  const q = normal(busqueda).replace(/-/g, '')
  const visibles = clientes.filter((c) => {
    if (soloElegidos && !set.has(String(c.id))) return false
    if (!q) return true
    return normal(c.razonSocial).includes(q) || normal(c.ruc).replace(/-/g, '').includes(q)
  })
  const todosVisiblesElegidos = visibles.length > 0 && visibles.every((c) => set.has(String(c.id)))

  const alternar = (id) => onCambiar(set.has(id) ? elegidos.filter((x) => x !== id) : [...elegidos, id])
  const marcarVisibles = () => {
    const ids = visibles.map((c) => String(c.id))
    onCambiar(todosVisiblesElegidos
      ? elegidos.filter((x) => !ids.includes(x))
      : [...new Set([...elegidos, ...ids])])
  }

  if (!clientes.length) {
    return <p className="q-equipo__nota">Todavía no cargaste clientes. Cargalos en Gestión de Clientes y después asignáselos.</p>
  }

  return (
    <div className="q-equipo__selector">
      <div className="q-equipo__selector-barra">
        <label className="q-equipo__buscar">
          <Search size={15} aria-hidden="true" />
          <input type="search" value={busqueda} placeholder="Razón social o RUC"
            aria-label="Buscar cliente" onChange={(e) => setBusqueda(e.target.value)} />
        </label>
        <span className="q-equipo__contador" aria-live="polite">
          <strong className="q-mono">{elegidos.length}</strong> de <span className="q-mono">{clientes.length}</span> asignados
        </span>
      </div>

      <div className="q-equipo__selector-acciones">
        <button type="button" onClick={marcarVisibles} disabled={!visibles.length}>
          {todosVisiblesElegidos ? 'Quitar' : 'Asignar'} {q || soloElegidos ? `los ${visibles.length} filtrados` : 'todos'}
        </button>
        <button type="button" className={soloElegidos ? 'is-on' : ''} aria-pressed={soloElegidos} onClick={() => setSoloElegidos((v) => !v)}>
          Ver sólo asignados
        </button>
        {elegidos.length > 0 && <button type="button" onClick={() => onCambiar([])}>Limpiar</button>}
      </div>

      <ul className="q-equipo__opciones" aria-label="Clientes del estudio">
        {visibles.map((c) => {
          const id = String(c.id)
          const on = set.has(id)
          return (
            <li key={id}>
              <label className={`q-equipo__cliente ${on ? 'is-on' : ''}`}>
                <input type="checkbox" checked={on} onChange={() => alternar(id)} />
                <span className="q-equipo__check" aria-hidden="true"><Check size={12} strokeWidth={2.6} /></span>
                <span className="q-equipo__cliente-nombre">{c.razonSocial || 'Sin nombre'}</span>
                {c.ruc && <span className="q-equipo__cliente-ruc q-mono">{c.ruc}</span>}
              </label>
            </li>
          )
        })}
        {!visibles.length && (
          <li className="q-equipo__sin-resultados">
            {soloElegidos && !q ? 'Todavía no asignaste clientes.' : <>Ningún cliente coincide con «{busqueda}».</>}
          </li>
        )}
      </ul>
    </div>
  )
}

// Clientes de un funcionario para la tabla del equipo: nombres, no sólo cantidad
function ClientesDe({ miembro, clientes }) {
  if (!Array.isArray(miembro.clientes)) return <span className="q-equipo__todos">Toda la cartera</span>
  const nombres = miembro.clientes
    .map((id) => clientes.find((c) => String(c.id) === id)?.razonSocial)
    .filter(Boolean)
  if (!nombres.length) return <span className="q-equipo__ninguno">Sin clientes asignados</span>
  return (
    <ul className="q-equipo__chips is-tabla" title={nombres.join('\n')}>
      {nombres.slice(0, 2).map((n) => <li key={n}>{n}</li>)}
      {nombres.length > 2 && <li className="is-mas">+{nombres.length - 2}</li>}
    </ul>
  )
}

/**
 * Usuarios del estudio: el titular de un plan con equipo crea los usuarios de sus
 * funcionarios, les asigna clientes y el acceso al sistema contable, y los suspende o elimina.
 */
function EquipoEstudio({ user, onUserUpdate, onVerPlanes }) {
  const plan = planDe(user)
  const [clientes] = useCloudCollection('cliente', 'quadra_clientes')
  const [miembros, setMiembros] = useState([])
  const [cargando, setCargando] = useState(true)
  const [aviso, setAviso] = useState(null) // { tipo, texto }
  const [form, setForm] = useState(null) // null | { modo: 'nuevo' | 'editar', userId?, ...VACIO }
  const [guardando, setGuardando] = useState(false)
  const [credenciales, setCredenciales] = useState(null) // { email, password, nombre } tras crear o cambiar clave
  const [claveDe, setClaveDe] = useState(null) // { miembro, password }
  const [borrarA, setBorrarA] = useState(null)
  const [nombreEstudio, setNombreEstudio] = useState(user?.estudio_nombre || '')
  const [editandoEstudio, setEditandoEstudio] = useState(false)
  const [subiendoFoto, setSubiendoFoto] = useState(false)
  const [errorDeFoto, setErrorDeFoto] = useState(null)
  const inputFoto = useRef(null)

  const activos = miembros.filter((m) => m.activo).length
  const disponibles = usuariosDisponibles(user, activos)

  const clientesOrdenados = useMemo(
    () => [...clientes].sort((a, b) => String(a.razonSocial || '').localeCompare(String(b.razonSocial || ''), 'es')),
    [clientes]
  )

  const cargar = async () => {
    setCargando(true)
    try {
      setMiembros(await listarMiembros())
    } catch (err) {
      setAviso({ tipo: 'err', texto: err.message })
    } finally {
      setCargando(false)
    }
  }

  useEffect(() => { if (plan.equipo) cargar() }, [plan.equipo])

  if (!plan.equipo) {
    return (
      <div className="q-equipo">
        <PageHead title="Usuarios del estudio" lede="Sumá a tu equipo para trabajar sobre los mismos clientes." />
        <section className="q-panel q-equipo__upsell">
          <span className="q-card__icon"><Building2 size={20} strokeWidth={1.6} /></span>
          <h2 className="q-card__title">Tu plan es para un solo usuario</h2>
          <p className="q-card__sub">
            El plan {plan.nombre} lo usa una sola persona. Desde Contador Independiente sos administrador de tu estudio:
            creás los usuarios de tus funcionarios, elegís qué clientes ve cada uno y si entran al sistema contable.
          </p>
          <button type="button" className="q-btn q-btn--primary" onClick={onVerPlanes}>Ver planes</button>
        </section>
      </div>
    )
  }

  const abrirNuevo = () => {
    setAviso(null)
    setErrorDeFoto(null)
    setForm({ modo: 'nuevo', ...VACIO, password: contrasenaSugerida() })
  }

  const abrirEditar = (m) => {
    setAviso(null)
    setErrorDeFoto(null)
    setForm({
      modo: 'editar',
      userId: m.user_id,
      avatar: m.avatar_url || null,
      avatarOriginal: m.avatar_url || null,
      nombre: m.nombre,
      email: m.email,
      cargo: m.cargo || '',
      password: '',
      todos: !Array.isArray(m.clientes),
      clientes: Array.isArray(m.clientes) ? m.clientes : [],
      contable: m.contable,
      permisos: normalizar(m.permisos)
    })
  }

  const cambiar = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }))

  // La foto se sube a la carpeta del titular; se asigna al funcionario al guardar
  const elegirFoto = async (e) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    const malo = errorFoto(file)
    if (malo) { setErrorDeFoto(malo); return }
    setErrorDeFoto(null)
    setSubiendoFoto(true)
    try {
      const url = await authService.uploadAvatar(user.id, await prepararFoto(file), 'equipo')
      cambiar('avatar', url)
    } catch (err) {
      setErrorDeFoto(`No se pudo subir la foto: ${err.message}`)
    } finally {
      setSubiendoFoto(false)
    }
  }

  const guardar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    setAviso(null)
    const datos = {
      nombre: form.nombre.trim(),
      cargo: form.cargo.trim(),
      clientes: form.todos ? null : form.clientes,
      contable: form.contable,
      permisos: form.permisos
    }
    if (form.modo === 'nuevo' ? form.avatar : form.avatar !== form.avatarOriginal) datos.avatar_url = form.avatar
    try {
      if (form.modo === 'nuevo') {
        const m = await crearMiembro({ ...datos, email: form.email.trim(), password: form.password })
        setMiembros((prev) => [...prev, m])
        setCredenciales({ nombre: m.nombre, email: m.email, password: form.password })
        setAviso({ tipo: 'ok', texto: `Usuario de ${m.nombre} creado.` })
      } else {
        const m = await actualizarMiembro(form.userId, datos)
        setMiembros((prev) => prev.map((x) => (x.user_id === m.user_id ? m : x)))
        setAviso({ tipo: 'ok', texto: `Cambios de ${m.nombre} guardados.` })
      }
      setForm(null)
    } catch (err) {
      setAviso({ tipo: 'err', texto: err.message })
    } finally {
      setGuardando(false)
    }
  }

  const alternarActivo = async (m) => {
    setAviso(null)
    try {
      const nuevo = await actualizarMiembro(m.user_id, { activo: !m.activo })
      setMiembros((prev) => prev.map((x) => (x.user_id === nuevo.user_id ? nuevo : x)))
      setAviso({ tipo: 'ok', texto: nuevo.activo ? `${m.nombre} puede volver a entrar.` : `${m.nombre} quedó suspendido: no puede iniciar sesión.` })
    } catch (err) {
      setAviso({ tipo: 'err', texto: err.message })
    }
  }

  const guardarClave = async () => {
    setGuardando(true)
    try {
      await cambiarContrasenaMiembro(claveDe.miembro.user_id, claveDe.password)
      setCredenciales({ nombre: claveDe.miembro.nombre, email: claveDe.miembro.email, password: claveDe.password })
      setAviso({ tipo: 'ok', texto: `Contraseña de ${claveDe.miembro.nombre} cambiada.` })
      setClaveDe(null)
    } catch (err) {
      setAviso({ tipo: 'err', texto: err.message })
    } finally {
      setGuardando(false)
    }
  }

  const confirmarBorrado = async () => {
    setGuardando(true)
    try {
      await eliminarMiembro(borrarA.user_id)
      setMiembros((prev) => prev.filter((x) => x.user_id !== borrarA.user_id))
      setAviso({ tipo: 'ok', texto: `Usuario de ${borrarA.nombre} eliminado. Lo que cargó queda en el estudio.` })
      setBorrarA(null)
    } catch (err) {
      setAviso({ tipo: 'err', texto: err.message })
    } finally {
      setGuardando(false)
    }
  }

  const guardarNombreEstudio = async (e) => {
    e.preventDefault()
    try {
      const p = await authService.updateProfile({ estudio_nombre: nombreEstudio.trim() })
      onUserUpdate?.(p)
      setEditandoEstudio(false)
    } catch (err) {
      setAviso({ tipo: 'err', texto: err.message })
    }
  }

  const copiar = (texto) => navigator.clipboard?.writeText(texto).catch(() => {})
  const nombreDelEstudio = user?.estudio_nombre || user?.name || 'Tu estudio'
  const formValido = form && form.nombre.trim() && (form.modo === 'editar' || (form.email.trim() && !validarContrasena(form.password, form.email))) && (form.todos || form.clientes.length)

  return (
    <div className="q-equipo">
      <PageHead
        title="Usuarios del estudio"
        lede="Creá los usuarios de tus funcionarios. Trabajan sobre los clientes del estudio y cada cambio queda registrado con su nombre."
      />

      <Figures items={[
        { label: 'Administrador', value: user?.name || user?.email },
        { label: 'Usuarios activos', value: plan.maxUsuarios == null ? activos : <>{activos}<small> / {plan.maxUsuarios}</small></>, tone: disponibles <= 0 ? 'err' : undefined },
        { label: 'Clientes del estudio', value: clientes.length }
      ]} />

      <section className="q-panel q-equipo__estudio">
        {editandoEstudio ? (
          <form className="q-equipo__estudio-form" onSubmit={guardarNombreEstudio}>
            <label className="q-label" htmlFor="estudio-nombre">Nombre del estudio</label>
            <div className="q-equipo__fila">
              <input id="estudio-nombre" className="q-input" value={nombreEstudio} maxLength={60} autoFocus
                placeholder={user?.name || 'Estudio contable'} onChange={(e) => setNombreEstudio(e.target.value)} />
              <button type="submit" className="q-btn q-btn--primary"><Check size={16} /> Guardar</button>
              <button type="button" className="q-btn q-btn--line" onClick={() => setEditandoEstudio(false)}>Cancelar</button>
            </div>
          </form>
        ) : (
          <div className="q-equipo__estudio-ver">
            <div>
              <span className="q-label">Estudio</span>
              <strong>{nombreDelEstudio}</strong>
              <small>Plan {plan.nombre} · así lo ven tus funcionarios</small>
            </div>
            <button type="button" className="q-btn q-btn--line" onClick={() => { setNombreEstudio(user?.estudio_nombre || ''); setEditandoEstudio(true) }}>
              <Pencil size={14} /> Cambiar nombre
            </button>
          </div>
        )}
      </section>

      {aviso && (
        <p className={`q-equipo__aviso is-${aviso.tipo}`} role={aviso.tipo === 'err' ? 'alert' : 'status'}>
          {aviso.texto}
          <button type="button" onClick={() => setAviso(null)} aria-label="Cerrar aviso"><X size={14} /></button>
        </p>
      )}

      {credenciales && (
        <section className="q-panel q-equipo__cred" aria-live="polite">
          <div>
            <h2 className="q-card__title">Datos de acceso de {credenciales.nombre}</h2>
            <p className="q-card__sub">Entregáselos en persona o por un canal privado. Quadra no vuelve a mostrar esta contraseña; puede cambiarla desde Mi Cuenta.</p>
          </div>
          <dl className="q-equipo__cred-datos">
            <div><dt>Email</dt><dd className="q-mono">{credenciales.email}</dd></div>
            <div><dt>Contraseña</dt><dd className="q-mono">{credenciales.password}</dd></div>
          </dl>
          <div className="q-equipo__fila">
            <button type="button" className="q-btn q-btn--line" onClick={() => copiar(`Quadra\nUsuario: ${credenciales.email}\nContraseña: ${credenciales.password}\n${window.location.origin}`)}>
              <Copy size={14} /> Copiar datos
            </button>
            <button type="button" className="q-btn q-btn--line" onClick={() => setCredenciales(null)}>Listo</button>
          </div>
        </section>
      )}

      {form ? (
        <form className="q-panel q-equipo__form" onSubmit={guardar} aria-labelledby="form-usuario-titulo">
          <header className="q-equipo__form-head">
            <div>
              <h2 id="form-usuario-titulo" className="q-card__title">
                {form.modo === 'nuevo' ? 'Nuevo usuario del estudio' : `Editar a ${form.nombre || 'usuario'}`}
              </h2>
              <p className="q-card__sub">
                {form.modo === 'nuevo'
                  ? 'Completá sus datos, elegí qué clientes atiende y entregale la contraseña inicial.'
                  : 'Los cambios de clientes y permisos rigen desde su próximo ingreso.'}
              </p>
            </div>
            <button type="button" className="q-equipo__cerrar" onClick={() => setForm(null)} aria-label="Cerrar sin guardar" disabled={guardando}>
              <X size={16} />
            </button>
          </header>

          <div className="q-equipo__form-cuerpo">
            <div className="q-equipo__secciones">
              <section className="q-equipo__seccion" aria-labelledby="sec-datos">
                <h3 id="sec-datos">Datos de acceso</h3>
                <div className="q-equipo__grid">
                  <label className="q-field">
                    <span className="q-label">Nombre y apellido</span>
                    <input className="q-input" value={form.nombre} maxLength={60} autoFocus required
                      placeholder="Ej: María Benítez" onChange={(e) => cambiar('nombre', e.target.value)} />
                  </label>
                  <label className="q-field">
                    <span className="q-label">Cargo <small>opcional</small></span>
                    <input className="q-input" value={form.cargo} maxLength={40} placeholder="Ej: Auxiliar contable" onChange={(e) => cambiar('cargo', e.target.value)} />
                  </label>
                  <label className="q-field">
                    <span className="q-label">Email</span>
                    <input className="q-input" type="email" value={form.email} disabled={form.modo === 'editar'} autoComplete="off" required
                      placeholder="nombre@estudio.com.py" onChange={(e) => cambiar('email', e.target.value)} />
                    <small className="q-equipo__ayuda">{form.modo === 'editar' ? 'El email no se puede cambiar.' : 'Con este email inicia sesión.'}</small>
                  </label>
                  {form.modo === 'nuevo' && (
                    <label className="q-field">
                      <span className="q-label">Contraseña inicial</span>
                      <span className="q-equipo__clave">
                        <input className="q-input q-mono" value={form.password} autoComplete="new-password" spellCheck={false}
                          onChange={(e) => cambiar('password', e.target.value)} />
                        <button type="button" title="Generar otra" aria-label="Generar otra contraseña" onClick={() => cambiar('password', contrasenaSugerida())}>
                          <RefreshCw size={15} />
                        </button>
                      </span>
                      <small className={`q-equipo__ayuda ${validarContrasena(form.password, form.email) ? 'is-err' : ''}`}>
                        {validarContrasena(form.password, form.email) || 'Puede cambiarla después desde Mi Cuenta.'}
                      </small>
                    </label>
                  )}
                </div>
              </section>

              <section className="q-equipo__seccion" aria-labelledby="sec-clientes">
                <h3 id="sec-clientes">Clientes que atiende</h3>
                <div className="q-equipo__segmento" role="radiogroup" aria-labelledby="sec-clientes">
                  <label className={form.todos ? 'is-on' : ''}>
                    <input type="radio" name="acceso" checked={form.todos} onChange={() => cambiar('todos', true)} />
                    <Users size={15} /> Toda la cartera
                  </label>
                  <label className={!form.todos ? 'is-on' : ''}>
                    <input type="radio" name="acceso" checked={!form.todos} onChange={() => cambiar('todos', false)} />
                    <ListChecks size={15} /> Clientes asignados
                  </label>
                </div>
                {form.todos ? (
                  <p className="q-equipo__nota">
                    Ve los <strong className="q-mono">{clientes.length}</strong> clientes del estudio y los que se sumen. También puede agregar clientes nuevos.
                  </p>
                ) : (
                  <SelectorClientes clientes={clientesOrdenados} elegidos={form.clientes} onCambiar={(ids) => cambiar('clientes', ids)} />
                )}
              </section>

              <section className="q-equipo__seccion" aria-labelledby="sec-permisos">
                <h3 id="sec-permisos">Permisos</h3>
                {plan.contable && (
                  <label className="q-equipo__switch">
                    <span>
                      <strong>Sistema contable</strong>
                      <small>Libros, comprobantes, asientos, informes y formularios de sus clientes.</small>
                    </span>
                    <input type="checkbox" role="switch" checked={form.contable} onChange={(e) => cambiar('contable', e.target.checked)} />
                    <i aria-hidden="true" />
                  </label>
                )}

                <div className="q-equipo__permisos-head">
                  <span className="q-label" id="perfil-permisos">Qué puede hacer con los datos</span>
                  <div className="q-equipo__segmento is-chico" role="radiogroup" aria-labelledby="perfil-permisos">
                    {PERFILES.map((p) => {
                      const on = perfilDe(form.permisos) === p.id
                      return (
                        <label key={p.id} className={on ? 'is-on' : ''}>
                          <input type="radio" name="perfil-permisos" checked={on} onChange={() => cambiar('permisos', { ...p.permisos })} />
                          {p.titulo}
                        </label>
                      )
                    })}
                    {perfilDe(form.permisos) === 'personalizado' && (
                      <label className="is-on"><input type="radio" name="perfil-permisos" checked readOnly />Personalizado</label>
                    )}
                  </div>
                </div>
                {ACCIONES.map((a) => (
                  <label key={a.id} className="q-equipo__switch is-acceso">
                    <span>
                      <strong>{a.titulo}</strong>
                      <small>{a.detalle}</small>
                    </span>
                    <input type="checkbox" role="switch" checked={form.permisos[a.id]}
                      onChange={(e) => cambiar('permisos', { ...form.permisos, [a.id]: e.target.checked })} />
                    <i aria-hidden="true" />
                  </label>
                ))}
                <p className="q-equipo__nota">
                  Siempre puede consultar e imprimir los datos de sus clientes. Lo que no tenga permitido no se guarda y Quadra le avisa.
                </p>
              </section>
            </div>

            <aside className="q-equipo__resumen" aria-label="Resumen del usuario">
              <div className="q-equipo__ficha">
                <button type="button" className={`q-equipo__foto ${subiendoFoto ? 'is-cargando' : ''}`}
                  onClick={() => inputFoto.current?.click()} disabled={subiendoFoto || guardando}
                  aria-label={form.avatar ? 'Cambiar foto de perfil' : 'Subir foto de perfil'} title="Foto de perfil">
                  <Avatar nombre={form.nombre} url={form.avatar} />
                  <span className="q-equipo__foto-cam" aria-hidden="true"><Camera size={12} strokeWidth={2.2} /></span>
                </button>
                <div>
                  <strong>{form.nombre.trim() || 'Nombre del funcionario'}</strong>
                  <small>{[form.cargo.trim(), form.email.trim()].filter(Boolean).join(' · ') || 'Cargo · email'}</small>
                </div>
              </div>
              <input ref={inputFoto} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={elegirFoto} />
              <div className="q-equipo__foto-acciones">
                <button type="button" className="q-equipo__link" onClick={() => inputFoto.current?.click()} disabled={subiendoFoto || guardando}>
                  {subiendoFoto ? 'Subiendo foto…' : form.avatar ? 'Cambiar foto' : 'Subir foto de perfil'}
                </button>
                {form.avatar && !subiendoFoto && (
                  <button type="button" className="q-equipo__link is-quitar" onClick={() => cambiar('avatar', null)} disabled={guardando}>Quitar</button>
                )}
                {errorDeFoto
                  ? <small className="q-equipo__ayuda is-err" role="alert">{errorDeFoto}</small>
                  : !form.avatar && <small className="q-equipo__ayuda">Opcional · JPG, PNG o WebP hasta 5 MB.</small>}
              </div>
              <dl className="q-equipo__resumen-datos">
                <div>
                  <dt>Clientes</dt>
                  <dd className="q-mono">{form.todos ? `Todos · ${clientes.length}` : `${form.clientes.length} / ${clientes.length}`}</dd>
                </div>
                {plan.contable && (
                  <div>
                    <dt>Sistema contable</dt>
                    <dd>{form.contable ? 'Habilitado' : 'Sin acceso'}</dd>
                  </div>
                )}
                <div>
                  <dt>Permisos</dt>
                  <dd>{resumenPermisos(form.permisos)}</dd>
                </div>
                {form.modo === 'nuevo' && (
                  <div>
                    <dt>Usuarios del plan</dt>
                    <dd className="q-mono">{plan.maxUsuarios == null ? `${activos + 1}` : `${activos + 1} / ${plan.maxUsuarios}`}</dd>
                  </div>
                )}
              </dl>
              {!form.todos && form.clientes.length > 0 && (
                <ul className="q-equipo__chips" aria-label="Clientes asignados">
                  {clientesOrdenados.filter((c) => form.clientes.includes(String(c.id))).slice(0, 6).map((c) => (
                    <li key={c.id}>{c.razonSocial || 'Sin nombre'}</li>
                  ))}
                  {form.clientes.length > 6 && <li className="is-mas">+{form.clientes.length - 6}</li>}
                </ul>
              )}
              {!form.todos && form.clientes.length === 0 && (
                <p className="q-equipo__falta">Asigná al menos un cliente.</p>
              )}
              <div className="q-equipo__resumen-acciones">
                <button type="submit" className="q-btn q-btn--primary" disabled={guardando || subiendoFoto || !formValido}>
                  {form.modo === 'nuevo' ? <UserPlus size={16} /> : <Check size={16} />}
                  {guardando ? 'Guardando…' : form.modo === 'nuevo' ? 'Crear usuario' : 'Guardar cambios'}
                </button>
                <button type="button" className="q-btn q-btn--line" onClick={() => setForm(null)} disabled={guardando}>Cancelar</button>
              </div>
            </aside>
          </div>
        </form>
      ) : null}

      <section className="q-panel q-equipo__lista" aria-labelledby="equipo-titulo">
        <header className="q-equipo__lista-head">
          <div>
            <h2 id="equipo-titulo" className="q-card__title">Equipo</h2>
            <p className="q-card__sub">
              {plan.maxUsuarios == null
                ? `${activos} ${activos === 1 ? 'usuario activo' : 'usuarios activos'}, sin tope en tu plan.`
                : disponibles > 0
                  ? `Podés sumar ${disponibles} ${disponibles === 1 ? 'usuario más' : 'usuarios más'} con el plan ${plan.nombre}.`
                  : `Llegaste a ${plan.maxUsuarios} usuarios, el máximo del plan ${plan.nombre}.`}
              {disponibles <= 0 && <> <button type="button" className="q-equipo__link" onClick={onVerPlanes}>Ver planes</button></>}
            </p>
          </div>
          {!form && (
            <button type="button" className="q-btn q-btn--primary" onClick={abrirNuevo} disabled={disponibles <= 0}>
              <UserPlus size={16} /> Nuevo usuario
            </button>
          )}
        </header>

        {cargando ? (
          <p className="q-card__sub">Cargando usuarios…</p>
        ) : miembros.length === 0 ? (
          <div className="q-equipo__vacio">
            <span className="q-equipo__inicial is-vacio" aria-hidden="true"><UserPlus size={18} /></span>
            <p>
              <strong>Todavía no hay usuarios en tu estudio.</strong>
              Cada funcionario entra con su propio email y contraseña, y ve sólo los clientes que le asignes.
            </p>
          </div>
        ) : (
          <div className="q-equipo__tabla-wrap">
            <table className="q-table q-equipo__tabla">
              <thead>
                <tr><th>Usuario</th><th>Clientes</th>{plan.contable && <th>Contable</th>}<th>Permisos</th><th>Estado</th><th><span className="q-sr">Acciones</span></th></tr>
              </thead>
              <tbody>
                {miembros.map((m) => (
                  <tr key={m.user_id} className={m.activo ? '' : 'is-off'}>
                    <td>
                      <div className="q-equipo__persona">
                        <Avatar nombre={m.nombre} url={m.avatar_url} chica />
                        <div>
                          <strong>{m.nombre}</strong>
                          <small>{m.cargo ? `${m.cargo} · ` : ''}{m.email}</small>
                        </div>
                      </div>
                    </td>
                    <td><ClientesDe miembro={m} clientes={clientes} /></td>
                    {plan.contable && <td>{m.contable ? 'Habilitado' : <span className="q-equipo__ninguno">Sin acceso</span>}</td>}
                    <td className="q-equipo__permisos-celda">{resumenPermisos(m.permisos)}</td>
                    <td><span className={`q-tag ${m.activo ? 'is-ok' : 'is-off'}`}>{m.activo ? 'Activo' : 'Suspendido'}</span></td>
                    <td>
                      <div className="q-equipo__btns">
                        <button type="button" title="Editar datos, clientes y permisos" aria-label={`Editar a ${m.nombre}`} onClick={() => abrirEditar(m)}><Pencil size={15} /></button>
                        <button type="button" title="Cambiar contraseña" aria-label={`Cambiar contraseña de ${m.nombre}`} onClick={() => setClaveDe({ miembro: m, password: contrasenaSugerida() })}><KeyRound size={15} /></button>
                        <button type="button" title={m.activo ? 'Suspender' : 'Reactivar'} aria-label={`${m.activo ? 'Suspender' : 'Reactivar'} a ${m.nombre}`} onClick={() => alternarActivo(m)}>
                          {m.activo ? <PauseCircle size={15} /> : <PlayCircle size={15} />}
                        </button>
                        <button type="button" className="is-danger" title="Eliminar" aria-label={`Eliminar a ${m.nombre}`} onClick={() => setBorrarA(m)}><Trash2 size={15} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {claveDe && (
        <div className="q-equipo__veil" onClick={() => !guardando && setClaveDe(null)}>
          <div className="q-equipo__modal" role="dialog" aria-modal="true" aria-labelledby="clave-titulo" onClick={(e) => e.stopPropagation()}>
            <h3 id="clave-titulo">Nueva contraseña para {claveDe.miembro.nombre}</h3>
            <div className="q-equipo__fila">
              <input className="q-input q-mono" value={claveDe.password} onChange={(e) => setClaveDe((c) => ({ ...c, password: e.target.value }))} />
              <button type="button" className="q-btn q-btn--line" aria-label="Generar otra contraseña" onClick={() => setClaveDe((c) => ({ ...c, password: contrasenaSugerida() }))}><RefreshCw size={14} /></button>
            </div>
            {validarContrasena(claveDe.password, claveDe.miembro.email)
              ? <p className="q-equipo__ayuda is-err">{validarContrasena(claveDe.password, claveDe.miembro.email)}</p>
              : <p>La contraseña anterior deja de funcionar al guardar.</p>}
            <div className="q-equipo__fila q-equipo__acciones">
              <button type="button" className="q-btn q-btn--line" onClick={() => setClaveDe(null)} disabled={guardando}>Cancelar</button>
              <button type="button" className="q-btn q-btn--primary" onClick={guardarClave} disabled={guardando || !!validarContrasena(claveDe.password, claveDe.miembro.email)}>
                {guardando ? 'Guardando…' : 'Cambiar contraseña'}
              </button>
            </div>
          </div>
        </div>
      )}

      {borrarA && (
        <div className="q-equipo__veil" onClick={() => !guardando && setBorrarA(null)}>
          <div className="q-equipo__modal" role="dialog" aria-modal="true" aria-labelledby="borrar-titulo" onClick={(e) => e.stopPropagation()}>
            <h3 id="borrar-titulo">¿Eliminar el usuario de {borrarA.nombre}?</h3>
            <p>
              {borrarA.email} ya no va a poder entrar y su cuenta se borra para siempre. Los clientes, comprobantes e
              historial que cargó quedan en el estudio. Si sólo querés cortarle el acceso por un tiempo, suspendelo.
            </p>
            <div className="q-equipo__fila q-equipo__acciones">
              <button type="button" className="q-btn q-btn--line" onClick={() => setBorrarA(null)} disabled={guardando}>Cancelar</button>
              <button type="button" className="q-btn q-equipo__peligro" onClick={confirmarBorrado} disabled={guardando}>
                {guardando ? 'Eliminando…' : 'Eliminar usuario'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default EquipoEstudio
