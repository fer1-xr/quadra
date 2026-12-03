import React, { useId } from 'react'
import { ChevronLeft, ChevronRight, UserRound, Clock, Pencil, FileDown, FileSpreadsheet, FileText, Printer } from 'lucide-react'
import { MESES, analizarRuc, gs } from '../../services/contabilidad'
import { useContable } from './ContableContext'
import { SYNC_LABELS } from '../../services/useCloudCollection'

/** importe en guaraníes con separador de miles */
export const MontoInput = React.forwardRef(function MontoInput({ id, value, onChange, placeholder = '0', ...rest }, ref) {
  return (
    <input
      ref={ref}
      id={id}
      className="q-input q-input--num ct-monto"
      type="text"
      inputMode="numeric"
      value={value ? Number(value).toLocaleString('es-PY') : ''}
      placeholder={placeholder}
      onChange={(e) => {
        const d = e.target.value.replace(/\D/g, '')
        onChange(d ? Number(d) : '')
      }}
      {...rest}
    />
  )
})

/** selector de cuentas imputables, agrupadas por rubro */
export function CuentaSelect({ id, value, onChange, filtro, ...rest }) {
  const { plan } = useContable()
  const grupos = []
  plan.forEach((c) => {
    if (c.codigo.split('.').length === 3) grupos.push({ grupo: c, cuentas: [] })
    else if (c.imputable && grupos.length && c.codigo.startsWith(`${grupos[grupos.length - 1].grupo.codigo}.`)) {
      if (!filtro || filtro(c)) grupos[grupos.length - 1].cuentas.push(c)
    }
  })
  return (
    <select id={id} className="q-input ct-select" value={value || ''} onChange={(e) => onChange(e.target.value)} {...rest}>
      <option value="">Elegí una cuenta…</option>
      {grupos.filter((g) => g.cuentas.length).map((g) => (
        <optgroup key={g.grupo.codigo} label={`${g.grupo.codigo} ${g.grupo.nombre}`}>
          {g.cuentas.map((c) => <option key={c.codigo} value={c.codigo}>{c.codigo} · {c.nombre}</option>)}
        </optgroup>
      ))}
    </select>
  )
}

export const esDisponibilidad = (c) => c.codigo.startsWith('1.1.01.')

/** RUC + razón social, con sugerencias del catastro de personas */
export function PersonaFields({ ruc, nombre, onChange, rotulo = 'RUC', errores = {} }) {
  const { personas } = useContable()
  const listId = useId()
  const r = analizarRuc(ruc)
  const conocida = personas.items.find((p) => p.ruc === ruc)
  return (
    <>
      <div className="q-field">
        <label className="q-label" htmlFor={`${listId}-ruc`}>{rotulo}</label>
        <input
          id={`${listId}-ruc`}
          className={`q-input q-input--num ${errores.ruc ? 'is-invalid' : ''}`}
          list={listId}
          value={ruc}
          placeholder="80012345-6"
          aria-invalid={!!errores.ruc}
          onChange={(e) => {
            const v = e.target.value.trim()
            const p = personas.items.find((x) => x.ruc === v)
            onChange({ personaRuc: v, personaNombre: p ? p.nombre : nombre })
          }}
        />
        <datalist id={listId}>
          {personas.items.map((p) => <option key={p.id} value={p.ruc}>{p.nombre}</option>)}
        </datalist>
        {ruc && r.formato && !r.valido && <small className="ct-hint is-warn">El dígito verificador debería ser {r.esperado}.</small>}
        {ruc && !conocida && r.formato && <small className="ct-hint">RUC nuevo: se agregará a Personas al guardar.</small>}
      </div>
      <div className="q-field ct-span-2">
        <label className="q-label" htmlFor={`${listId}-nom`}>Nombre o razón social</label>
        <input
          id={`${listId}-nom`}
          className={`q-input ${errores.nombre ? 'is-invalid' : ''}`}
          value={nombre}
          aria-invalid={!!errores.nombre}
          onChange={(e) => onChange({ personaRuc: ruc, personaNombre: e.target.value })}
        />
      </div>
    </>
  )
}

/** mes del ejercicio ('' = todo el ejercicio) */
export function PeriodoSelect({ value, onChange, ejercicio }) {
  return (
    <label className="ct-periodo">
      <span className="q-label">Período</span>
      <select className="q-input ct-select" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Todo el ejercicio {ejercicio}</option>
        {MESES.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m} {ejercicio}</option>)}
      </select>
    </label>
  )
}

/**
 * Período compacto: ‹ año · mes › en un solo control.
 * '' = todo el ejercicio; las flechas recorren los meses (desde "todo" saltan a enero o diciembre).
 */
export function MesStepper({ ejercicio, mes, onChange, todos = 'Todo el año' }) {
  const i = mes ? Number(mes) : 0
  const ir = (d) => onChange(String(Math.min(12, Math.max(1, (i || (d > 0 ? 0 : 13)) + d))).padStart(2, '0'))
  return (
    <div className="ct-mes" role="group" aria-label="Período">
      <button type="button" className="ct-mes__nav" onClick={() => ir(-1)} disabled={i === 1} aria-label="Mes anterior" title="Mes anterior">
        <ChevronLeft size={15} strokeWidth={2} />
      </button>
      <span className="ct-mes__anio">{ejercicio}</span>
      <select className="ct-mes__sel" value={mes} onChange={(e) => onChange(e.target.value)} aria-label={`Mes del ejercicio ${ejercicio}`}>
        <option value="">{todos}</option>
        {MESES.map((m, k) => <option key={m} value={String(k + 1).padStart(2, '0')}>{m}</option>)}
      </select>
      <button type="button" className="ct-mes__nav" onClick={() => ir(1)} disabled={i === 12} aria-label="Mes siguiente" title="Mes siguiente">
        <ChevronRight size={15} strokeWidth={2} />
      </button>
    </div>
  )
}

/** estado de guardado dentro de la barra: solo el punto cuando está todo en la nube */
const SYNC_CORTO = { loading: 'Cargando…', saving: 'Guardando…', local: 'Solo local', error: 'Sin guardar' }

export function SyncEstado({ status }) {
  if (!status) return null
  const texto = SYNC_LABELS[status]
  const corto = SYNC_CORTO[status]
  return (
    <p className={`q-sync is-${status} ct-sync ${corto ? '' : 'is-quieto'}`} role="status" aria-live="polite" title={texto}>
      {corto ? <><span aria-hidden="true">{corto}</span><span className="sr-only">{texto}</span></> : <span className="sr-only">{texto}</span>}
    </p>
  )
}

/** clic en el fondo de una ventana: la cierra, salvo que el clic sea en la barra de desplazamiento */
export const fueraDe = (e, cerrar) => {
  if (e.target === e.currentTarget && e.clientX < e.currentTarget.clientWidth) cerrar()
}

export const enPeriodo = (fecha, ejercicio, mes) =>
  String(fecha || '').startsWith(mes ? `${ejercicio}-${mes}` : String(ejercicio))

/** errores de validación, uno por línea */
export function Errores({ lista }) {
  if (!lista.length) return null
  return (
    <div className="q-alert ct-errores" role="alert">
      <ul>{lista.map((e) => <li key={e}>{e}</li>)}</ul>
    </div>
  )
}

/** vista previa del asiento que se va a generar */
export function AsientoPreview({ lineas, titulo = 'Asiento que se registrará' }) {
  const { nombreCuenta } = useContable()
  const td = lineas.reduce((s, l) => s + l.debe, 0)
  const th = lineas.reduce((s, l) => s + l.haber, 0)
  if (!lineas.length) return null
  return (
    <figure className="ct-preview">
      <figcaption className="q-label">{titulo}</figcaption>
      <table className="q-table ct-tabla ct-tabla--mini">
        <thead><tr><th>Cuenta</th><th className="ct-der">Debe</th><th className="ct-der">Haber</th></tr></thead>
        <tbody>
          {lineas.map((l, i) => (
            <tr key={i}>
              <td className={l.haber ? 'ct-haber' : ''}><span className="ct-cod">{l.cuenta}</span> {nombreCuenta(l.cuenta)}</td>
              <td className="ct-num">{l.debe ? gs(l.debe) : ''}</td>
              <td className="ct-num">{l.haber ? gs(l.haber) : ''}</td>
            </tr>
          ))}
          <tr className="ct-total">
            <td>{td === th ? 'Cuadra' : `Diferencia ${gs(td - th)}`}</td>
            <td className="ct-num">{gs(td)}</td>
            <td className="ct-num">{gs(th)}</td>
          </tr>
        </tbody>
      </table>
    </figure>
  )
}

/** descarga una hoja de cálculo a partir de filas (arrays) */
export const exportarExcel = (nombre, hoja, filas) => exportarHojas(nombre, [{ hoja, filas }])

/** descarga un libro con varias hojas: [{ hoja, filas }] */
export const exportarHojas = (nombre, hojas) => import('./estiloExcel')
  .then((m) => m.excelHojas(nombre, hojas))
  .catch((e) => {
    console.error('No se pudo armar el Excel:', e)
    window.alert('No se pudo generar el Excel. Probá de nuevo.')
  })

/**
 * Botonera común de los informes: siempre en el mismo orden y con el mismo peso
 * (PDF principal, luego Excel, Word e Imprimir). Solo se muestran los que reciben acción.
 */
export function AccionesInforme({ onPdf, onExcel, onWord, onImprimir, disabled = false, pdfLabel = 'Descargar PDF', children }) {
  return (
    <div className="inf-acciones">
      {children}
      {onPdf && <button type="button" className="q-btn q-btn--primary" onClick={onPdf} disabled={disabled}><FileDown size={16} strokeWidth={1.8} /> {pdfLabel}</button>}
      {onExcel && <button type="button" className="q-btn q-btn--line" onClick={onExcel} disabled={disabled}><FileSpreadsheet size={16} strokeWidth={1.8} /> Excel</button>}
      {onWord && <button type="button" className="q-btn q-btn--line" onClick={onWord} disabled={disabled}><FileText size={16} strokeWidth={1.8} /> Word</button>}
      {onImprimir && <button type="button" className="q-btn q-btn--line" onClick={onImprimir} disabled={disabled}><Printer size={16} strokeWidth={1.8} /> Imprimir</button>}
    </div>
  )
}

export function Vacio({ titulo, children, accion }) {
  return (
    <div className="ct-empty">
      <p className="ct-empty__title">{titulo}</p>
      {children && <p>{children}</p>}
      {accion}
    </div>
  )
}

/* ── quién cargó el registro ────────────────────────────────── */

const fechaHoraLarga = (iso) => (iso ? new Date(iso).toLocaleString('es-PY', { dateStyle: 'long', timeStyle: 'short' }) : '')

/** nombre y email de quien hizo el cambio; acepta el email solo o { nombre, email } */
const persona = (quien, nombre) => {
  if (!quien && !nombre) return null
  const email = typeof quien === 'object' ? quien?.email || '' : String(quien || '')
  const n = nombre || (typeof quien === 'object' ? quien?.nombre : '') || (email.includes('@') ? email.split('@')[0] : email)
  return { nombre: n, email: email.includes('@') && email !== n ? email : '' }
}

/** pestaña «Registro»: usuario que cargó el comprobante, cuándo, y la última modificación */
export function InfoCarga({ doc }) {
  const { usuario, usuarioNombre } = useContable()
  const nuevo = !doc?.id
  const autor = nuevo ? persona(usuario, usuarioNombre) : persona(doc.creadoPor, doc.creadoPorNombre)
  const modEn = doc?.modificadoEn || doc?.editadoEn
  const editor = persona(doc?.modificadoPor, doc?.modificadoPorNombre)
  return (
    <dl className="ct-carga">
      <div>
        <dt><UserRound size={14} strokeWidth={1.9} aria-hidden="true" /> Cargado por</dt>
        <dd>
          {autor ? autor.nombre : 'Sin registro (cargado antes de esta versión)'}
          {autor?.email && <small>{autor.email}</small>}
          {nuevo && <small>Quedará registrado al guardar</small>}
        </dd>
      </div>
      <div>
        <dt><Clock size={14} strokeWidth={1.9} aria-hidden="true" /> Fecha y hora de carga</dt>
        <dd>{doc?.creadoEn ? fechaHoraLarga(doc.creadoEn) : 'Se registra al guardar'}</dd>
      </div>
      <div>
        <dt><Pencil size={14} strokeWidth={1.9} aria-hidden="true" /> Última modificación</dt>
        <dd>{modEn ? <>{fechaHoraLarga(modEn)}{editor && <small>por {editor.nombre}{editor.email ? ` · ${editor.email}` : ''}</small>}</> : 'Sin modificaciones'}</dd>
      </div>
    </dl>
  )
}
