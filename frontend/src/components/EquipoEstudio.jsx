import React, { useEffect, useMemo, useState } from 'react'
import { UserPlus, Pencil, KeyRound, Trash2, X, Check, Copy, RefreshCw, PauseCircle, PlayCircle, Building2 } from 'lucide-react'
import PageHead, { Figures } from './PageHead'
import { useCloudCollection } from '../services/useCloudCollection'
import { authService } from '../services/authService'
import { planDe, usuariosDisponibles } from '../services/planes'
import {
  listarMiembros, crearMiembro, actualizarMiembro, cambiarContrasenaMiembro, eliminarMiembro, contrasenaSugerida
} from '../services/estudio'
import '../styles/EquipoEstudio.css'

const VACIO = { nombre: '', email: '', cargo: '', password: '', todos: true, clientes: [], contable: true }

const accesoTexto = (m, totalClientes) => {
  if (!Array.isArray(m.clientes)) return 'Todos los clientes'
  const n = m.clientes.length
  if (!n) return 'Ningún cliente'
  return `${n} de ${totalClientes} ${totalClientes === 1 ? 'cliente' : 'clientes'}`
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
    setForm({ modo: 'nuevo', ...VACIO, password: contrasenaSugerida() })
  }

  const abrirEditar = (m) => {
    setAviso(null)
    setForm({
      modo: 'editar',
      userId: m.user_id,
      nombre: m.nombre,
      email: m.email,
      cargo: m.cargo || '',
      password: '',
      todos: !Array.isArray(m.clientes),
      clientes: Array.isArray(m.clientes) ? m.clientes : [],
      contable: m.contable
    })
  }

  const cambiar = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }))
  const alternarCliente = (id) => setForm((f) => ({
    ...f,
    clientes: f.clientes.includes(id) ? f.clientes.filter((x) => x !== id) : [...f.clientes, id]
  }))

  const guardar = async (e) => {
    e.preventDefault()
    setGuardando(true)
    setAviso(null)
    const datos = {
      nombre: form.nombre.trim(),
      cargo: form.cargo.trim(),
      clientes: form.todos ? null : form.clientes,
      contable: form.contable
    }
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
  const formValido = form && form.nombre.trim() && (form.modo === 'editar' || (form.email.trim() && form.password.length >= 8)) && (form.todos || form.clientes.length)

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
        <form className="q-panel q-equipo__form" onSubmit={guardar}>
          <h2 className="q-card__title">{form.modo === 'nuevo' ? 'Nuevo usuario' : `Editar a ${form.nombre || 'usuario'}`}</h2>

          <div className="q-equipo__grid">
            <label className="q-field">
              <span className="q-label">Nombre y apellido *</span>
              <input className="q-input" value={form.nombre} maxLength={60} autoFocus onChange={(e) => cambiar('nombre', e.target.value)} />
            </label>
            <label className="q-field">
              <span className="q-label">Cargo</span>
              <input className="q-input" value={form.cargo} maxLength={40} placeholder="Ej: Auxiliar contable" onChange={(e) => cambiar('cargo', e.target.value)} />
            </label>
            <label className="q-field">
              <span className="q-label">Email (con este entra a Quadra) *</span>
              <input className="q-input" type="email" value={form.email} disabled={form.modo === 'editar'} autoComplete="off"
                onChange={(e) => cambiar('email', e.target.value)} />
            </label>
            {form.modo === 'nuevo' && (
              <label className="q-field">
                <span className="q-label">Contraseña inicial * <small>(mínimo 8)</small></span>
                <div className="q-equipo__fila">
                  <input className="q-input q-mono" value={form.password} autoComplete="new-password" onChange={(e) => cambiar('password', e.target.value)} />
                  <button type="button" className="q-btn q-btn--line" title="Generar otra" aria-label="Generar otra contraseña" onClick={() => cambiar('password', contrasenaSugerida())}>
                    <RefreshCw size={14} />
                  </button>
                </div>
              </label>
            )}
          </div>

          <fieldset className="q-equipo__acceso">
            <legend className="q-label">Clientes que puede ver</legend>
            <label className="q-equipo__opcion">
              <input type="radio" name="acceso" checked={form.todos} onChange={() => cambiar('todos', true)} />
              <span><strong>Todos los clientes</strong><small>También puede agregar clientes nuevos.</small></span>
            </label>
            <label className="q-equipo__opcion">
              <input type="radio" name="acceso" checked={!form.todos} onChange={() => cambiar('todos', false)} />
              <span><strong>Sólo los clientes que le asigne</strong><small>No ve los demás ni puede agregar clientes.</small></span>
            </label>
            {!form.todos && (
              <div className="q-equipo__clientes">
                {clientesOrdenados.length === 0 && <p className="q-card__sub">Todavía no cargaste clientes.</p>}
                {clientesOrdenados.map((c) => (
                  <label key={c.id} className="q-equipo__cliente">
                    <input type="checkbox" checked={form.clientes.includes(String(c.id))} onChange={() => alternarCliente(String(c.id))} />
                    <span>{c.razonSocial || 'Sin nombre'}</span>
                    {c.ruc && <small className="q-mono">{c.ruc}</small>}
                  </label>
                ))}
              </div>
            )}
          </fieldset>

          {plan.contable && (
            <label className="q-equipo__opcion">
              <input type="checkbox" checked={form.contable} onChange={(e) => cambiar('contable', e.target.checked)} />
              <span><strong>Acceso al sistema contable</strong><small>Libros, comprobantes, asientos, informes y formularios.</small></span>
            </label>
          )}

          <div className="q-equipo__fila q-equipo__acciones">
            <button type="button" className="q-btn q-btn--line" onClick={() => setForm(null)} disabled={guardando}>Cancelar</button>
            <button type="submit" className="q-btn q-btn--primary" disabled={guardando || !formValido}>
              {guardando ? 'Guardando…' : form.modo === 'nuevo' ? 'Crear usuario' : 'Guardar cambios'}
            </button>
          </div>
        </form>
      ) : (
        <div className="q-equipo__fila">
          <button type="button" className="q-btn q-btn--primary" onClick={abrirNuevo} disabled={disponibles <= 0}>
            <UserPlus size={16} /> Nuevo usuario
          </button>
          {disponibles <= 0 && (
            <span className="q-equipo__tope">
              Llegaste a {plan.maxUsuarios} usuarios, el máximo del plan {plan.nombre}.{' '}
              <button type="button" className="q-equipo__link" onClick={onVerPlanes}>Ver planes</button>
            </span>
          )}
        </div>
      )}

      <section className="q-panel q-equipo__lista">
        <h2 className="q-card__title">Equipo</h2>
        {cargando ? (
          <p className="q-card__sub">Cargando usuarios…</p>
        ) : miembros.length === 0 ? (
          <p className="q-card__sub">Todavía no creaste usuarios. Cada funcionario entra con su propio email y contraseña.</p>
        ) : (
          <div className="q-equipo__tabla-wrap">
            <table className="q-table q-equipo__tabla">
              <thead>
                <tr><th>Usuario</th><th>Clientes</th><th>Contable</th><th>Estado</th><th aria-label="Acciones" /></tr>
              </thead>
              <tbody>
                {miembros.map((m) => (
                  <tr key={m.user_id} className={m.activo ? '' : 'is-off'}>
                    <td>
                      <strong>{m.nombre}</strong>
                      <small>{m.email}{m.cargo ? ` · ${m.cargo}` : ''}</small>
                    </td>
                    <td>{accesoTexto(m, clientes.length)}</td>
                    <td>{plan.contable && m.contable ? 'Sí' : 'No'}</td>
                    <td><span className={`q-tag ${m.activo ? 'is-ok' : 'is-off'}`}>{m.activo ? 'Activo' : 'Suspendido'}</span></td>
                    <td>
                      <div className="q-equipo__btns">
                        <button type="button" title="Editar" aria-label={`Editar a ${m.nombre}`} onClick={() => abrirEditar(m)}><Pencil size={15} /></button>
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
            <p>La contraseña anterior deja de funcionar al guardar.</p>
            <div className="q-equipo__fila q-equipo__acciones">
              <button type="button" className="q-btn q-btn--line" onClick={() => setClaveDe(null)} disabled={guardando}>Cancelar</button>
              <button type="button" className="q-btn q-btn--primary" onClick={guardarClave} disabled={guardando || claveDe.password.length < 8}>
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
