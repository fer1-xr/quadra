import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import axios from 'axios'
import { X, Check, AlertTriangle, RefreshCw, Plus, Trash2, Lock, Coins } from 'lucide-react'
import { useContable } from './ContableContext'
import { AsientoPreview, fueraDe } from './ui'
import { Buscador } from './AsientosManuales'
import { gs, fechaCorta, n0 } from '../../services/contabilidad'
import { API_BASE_URL, authHeaders } from '../../services/api'
import {
  AUTO, CTA_CIERRE, propuestaCierre, fechaCierreDe, saldosMonedaExtranjera, calcularFila, lineasValuacion, esMonetaria
} from '../../services/asientosAutomaticos'

const MONEDAS_ME = ['USD', 'BRL', 'ARS', 'EUR']
const fmtME = (v) => Number(v || 0).toLocaleString('es-PY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
/** número escrito a la paraguaya (7.350,25) o con punto decimal (7350.25); «7.350» son miles */
const leerDecimal = (txt) => {
  const t = String(txt ?? '').trim().replace(/\s/g, '')
  if (!t) return ''
  const neg = t.startsWith('-')
  const s = t.replace(/^-/, '')
  let norm
  if (s.includes(',')) norm = s.replace(/\./g, '').replace(',', '.')
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) norm = s.replace(/\./g, '')
  else norm = s
  const v = Number(norm)
  return Number.isFinite(v) ? (neg ? -v : v) : ''
}

function Ventana({ titulo, icono, onCerrar, children, pie, ancho }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onCerrar() }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onCerrar])
  return createPortal(
    <div className="q-content am-overlay" role="presentation" onMouseDown={(e) => fueraDe(e, onCerrar)}>
      <div className="am-modal" style={ancho ? { width: `min(${ancho}px, 100%)` } : undefined} role="dialog" aria-modal="true" aria-labelledby="aa-titulo">
        <header className="am-modal__head">
          <h2 id="aa-titulo" className="am-modal__title aa-titulo">{icono}{titulo}</h2>
          <button type="button" className="q-ghost-icon" onClick={onCerrar} aria-label="Cerrar"><X size={18} strokeWidth={1.7} /></button>
        </header>
        <div className="am-modal__body aa-body">{children}</div>
        <footer className="am-modal__foot">{pie}</footer>
      </div>
    </div>,
    document.querySelector('.q-app') || document.body
  )
}

function Avisos({ lista, tono = 'warn' }) {
  if (!lista.length) return null
  return (
    <div className={`aa-avisos aa-avisos--${tono}`} role={tono === 'err' ? 'alert' : 'note'}>
      <AlertTriangle size={16} strokeWidth={2} aria-hidden="true" />
      <ul>{lista.map((t) => <li key={t}>{t}</li>)}</ul>
    </div>
  )
}

/* ── cierre y reapertura del ejercicio ──────────────────────── */

export function ModalCierre({ onCerrar }) {
  const { comprobantes, ejercicio, contribuyente, nombreCuenta } = useContable()
  const [fecha, setFecha] = useState(() => fechaCierreDe(ejercicio, contribuyente))
  const [aAcumulados, setAAcumulados] = useState(true)
  const [error, setError] = useState('')

  const fechaOk = /^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha.startsWith(String(ejercicio))
  const p = useMemo(
    () => (fechaOk ? propuestaCierre(comprobantes.items, ejercicio, { fechaCierre: fecha, aAcumulados }) : null),
    [comprobantes.items, ejercicio, fecha, aAcumulados, fechaOk]
  )

  const avisos = []
  if (p?.previos.length) avisos.push(`Ya hay ${p.previos.length} asiento(s) de cierre o reapertura de este ejercicio: se reemplazan por los nuevos.`)
  if (p?.aperturasManuales.length) avisos.push(`En ${ejercicio + 1} hay ${p.aperturasManuales.length} asiento(s) de apertura cargados a mano: revisalos para no duplicar saldos iniciales.`)
  if (p?.posteriores) avisos.push(`${p.posteriores} comprobante(s) tienen fecha posterior al ${fechaCorta(fecha)} y no entran en el cierre.`)

  const generar = () => {
    if (!fechaOk) { setError(`La fecha de cierre tiene que estar dentro del ejercicio ${ejercicio}.`); return }
    if (!p || p.vacio) { setError('No hay saldos para cerrar en este ejercicio.'); return }
    if (p.previos.length && !window.confirm('Se van a reemplazar los asientos de cierre y reapertura existentes. ¿Continuar?')) return
    p.previos.forEach((d) => comprobantes.eliminar(d.id))
    const t = Date.now()
    const creado = (i) => new Date(t + i).toISOString()
    const anio = fecha.slice(0, 4)
    if (p.refundicion.length) {
      comprobantes.guardar({
        tipo: 'asiento', clase: 'cierre', auto: AUTO.REFUNDICION, fecha, creadoEn: creado(0),
        concepto: `Refundición de cuentas de resultado · ejercicio ${anio}`, personaRuc: '', personaNombre: '', lineas: p.refundicion
      })
    }
    comprobantes.guardar({
      tipo: 'asiento', clase: 'cierre', auto: AUTO.CIERRE, fecha, creadoEn: creado(1),
      concepto: `Asiento de cierre del ejercicio ${anio}`, personaRuc: '', personaNombre: '', lineas: p.cierre
    })
    comprobantes.guardar({
      tipo: 'asiento', clase: 'apertura', auto: AUTO.REAPERTURA, fecha: p.fechaReapertura, creadoEn: creado(2),
      concepto: `Asiento de reapertura · ejercicio ${p.fechaReapertura.slice(0, 4)}`, personaRuc: '', personaNombre: '', lineas: p.reapertura
    })
    onCerrar(`Cierre generado al ${fechaCorta(fecha)} y reapertura al ${fechaCorta(p.fechaReapertura)} (se ve en el ejercicio ${p.fechaReapertura.slice(0, 4)}).`)
  }

  return (
    <Ventana
      titulo="Cierre y reapertura del ejercicio"
      icono={<Lock size={20} strokeWidth={1.8} aria-hidden="true" />}
      onCerrar={() => onCerrar()}
      pie={(
        <>
          <button type="button" className="q-btn q-btn--line" onClick={() => onCerrar()}><X size={15} strokeWidth={1.8} /> Cancelar</button>
          <button type="button" className="q-btn q-btn--primary" onClick={generar} disabled={!p || p.vacio}><Check size={15} strokeWidth={2} /> Generar asientos</button>
        </>
      )}
    >
      <p className="aa-lede">
        Quadra cancela las cuentas de resultado contra <strong>{CTA_CIERRE.RESULTADO} {nombreCuenta(CTA_CIERRE.RESULTADO)}</strong>, cierra
        activo, pasivo y patrimonio neto, y abre el ejercicio siguiente con los mismos saldos.
      </p>
      <div className="aa-campos">
        <div className="q-field">
          <label className="q-label" htmlFor="aa-fecha-cierre">Fecha de cierre</label>
          <input id="aa-fecha-cierre" className="q-input" type="date" value={fecha} min={`${ejercicio}-01-01`} max={`${ejercicio}-12-31`} onChange={(e) => { setFecha(e.target.value); setError('') }} />
        </div>
        <div className="q-field">
          <span className="q-label">Reapertura</span>
          <output className="aa-dato ct-mono">{p ? fechaCorta(p.fechaReapertura) : '—'}</output>
        </div>
        <div className="q-field">
          <span className="q-label">Resultado del ejercicio</span>
          <output className={`aa-dato ct-num ${p && p.resultado < 0 ? 'aa-neg' : ''}`}>
            {p ? `${p.resultado >= 0 ? 'Ganancia' : 'Pérdida'} ₲ ${gs(Math.abs(p.resultado))}` : '—'}
          </output>
        </div>
        <label className="aa-check">
          <input type="checkbox" checked={aAcumulados} onChange={(e) => setAAcumulados(e.target.checked)} />
          <span>En la reapertura, pasar el resultado a <strong>{CTA_CIERRE.ACUMULADOS} {nombreCuenta(CTA_CIERRE.ACUMULADOS)}</strong></span>
        </label>
      </div>

      <Avisos lista={avisos} />
      <Avisos lista={error ? [error] : []} tono="err" />

      {p && !p.vacio && (
        <div className="aa-previews">
          <AsientoPreview lineas={p.refundicion} titulo={`1 · Refundición de resultados · ${fechaCorta(p.fechaCierre)}`} />
          <AsientoPreview lineas={p.cierre} titulo={`2 · Cierre patrimonial · ${fechaCorta(p.fechaCierre)}`} />
          <AsientoPreview lineas={p.reapertura} titulo={`3 · Reapertura · ${fechaCorta(p.fechaReapertura)}`} />
        </div>
      )}
      {p?.vacio && <p className="am-vacio">No hay movimientos en el ejercicio {ejercicio} hasta el {fechaCorta(fecha)}.</p>}
    </Ventana>
  )
}

/* ── valuación de moneda extranjera ─────────────────────────── */

/** cotización DNIT de la fecha o, si ese día no hubo (feriado, fin de semana), la última anterior */
const traerCotizacion = async (fecha, moneda) => {
  const auth = await authHeaders()
  let f = fecha
  for (let i = 0; i < 8; i++) {
    try {
      const r = await axios.post(`${API_BASE_URL}/api/cotizacion`, { fecha: f, moneda }, { headers: { ...auth } })
      if (r.data?.success) return r.data.data
    } catch (err) {
      const d = err.response?.data
      if (err.response?.status !== 404) throw new Error(d?.message || 'No se pudo consultar la DNIT.')
      // todavía no publicada: saltar a la última fecha publicada
      if (d?.ultimaFecha && d.ultimaFecha < f) { f = d.ultimaFecha; continue }
    }
    const dt = new Date(`${f}T00:00:00Z`)
    dt.setUTCDate(dt.getUTCDate() - 1)
    f = dt.toISOString().slice(0, 10)
  }
  throw new Error(`La DNIT no tiene cotización de ${moneda} cerca del ${fechaCorta(fecha)}.`)
}

const ultimoDiaDe = (anio, mes) => new Date(Date.UTC(Number(anio), Number(mes), 0)).toISOString().slice(0, 10)

export function ModalValuacion({ onCerrar, mes }) {
  const { comprobantes, ejercicio, contribuyente, imputables, nombreCuenta } = useContable()
  const [fecha, setFecha] = useState(() => (mes ? ultimoDiaDe(ejercicio, mes) : fechaCierreDe(ejercicio, contribuyente)))
  const [cotiz, setCotiz] = useState({}) // moneda → { comprador, vendedor, fecha, estado, error }
  const [editadas, setEditadas] = useState({}) // clave → { saldoME?, cotizacion? }
  const [manuales, setManuales] = useState([])
  const [error, setError] = useState('')

  const fechaOk = /^\d{4}-\d{2}-\d{2}$/.test(fecha) && fecha.startsWith(String(ejercicio))
  const previas = useMemo(
    () => comprobantes.items.filter((d) => d.auto === AUTO.VALUACION && d.fecha === fecha),
    [comprobantes.items, fecha]
  )
  const automaticas = useMemo(() => {
    if (!fechaOk) return []
    const docs = comprobantes.items.filter((d) => !previas.some((x) => x.id === d.id))
    return saldosMonedaExtranjera(docs, fecha)
  }, [comprobantes.items, fecha, fechaOk, previas])

  const base = [...automaticas.map((f) => ({ ...f, clave: `${f.cuenta}|${f.moneda}` })), ...manuales]
  const monedas = [...new Set(base.map((f) => f.moneda).filter(Boolean))]

  const cargarCotizaciones = (lista = monedas, forzar = false) => {
    lista.filter((m) => forzar || !cotiz[m] || cotiz[m].fechaPedida !== fecha).forEach((m) => {
      setCotiz((c) => ({ ...c, [m]: { ...c[m], estado: 'cargando', fechaPedida: fecha } }))
      traerCotizacion(fecha, m)
        .then((d) => setCotiz((c) => ({ ...c, [m]: { comprador: d.comprador, vendedor: d.vendedor, fecha: d.fecha, estado: 'ok', fechaPedida: fecha } })))
        .catch((err) => setCotiz((c) => ({ ...c, [m]: { ...c[m], estado: 'err', error: err.message, fechaPedida: fecha } })))
    })
  }
  useEffect(() => { if (fechaOk) cargarCotizaciones() }, [fecha, monedas.join(',')]) // eslint-disable-line react-hooks/exhaustive-deps

  const filas = base.map((f) => {
    const ed = editadas[f.clave] || {}
    const saldoME = ed.saldoME !== undefined && ed.saldoME !== '' ? ed.saldoME : f.saldoME
    const c = cotiz[f.moneda]
    const tipo = saldoME >= 0 ? 'comprador' : 'vendedor'
    const manual = ed.cotizacion !== undefined && ed.cotizacion !== '' ? leerDecimal(ed.cotizacion) : ''
    const cotizacion = manual !== '' ? manual : (c?.[tipo] || 0)
    return { ...f, saldoME: Number(saldoME) || 0, tipo, cotizacion, ...calcularFila({ ...f, saldoME }, cotizacion) }
  })
  const validas = filas.filter((f) => f.cuenta && f.moneda && f.cotizacion > 0)
  const { lineas, ganancia, perdida } = lineasValuacion(validas)

  const editar = (clave, cambio) => { setEditadas((e) => ({ ...e, [clave]: { ...e[clave], ...cambio } })); setError('') }
  const setManual = (clave, cambio) => { setManuales((m) => m.map((x) => (x.clave === clave ? { ...x, ...cambio } : x))); setError('') }
  const opcionesCuenta = useMemo(() => imputables.filter((c) => /^[12]/.test(c.codigo)).map((c) => ({
    value: c.codigo, code: c.codigo, text: c.nombre, label: `${c.codigo} · ${c.nombre}`, search: `${c.codigo} ${c.nombre}`,
    extra: esMonetaria(c.codigo) ? '' : 'No monetaria'
  })), [imputables])

  const avisos = []
  if (previas.length) avisos.push(`Ya hay una valuación al ${fechaCorta(fecha)}: se reemplaza por la nueva.`)
  monedas.forEach((m) => {
    const c = cotiz[m]
    if (c?.estado === 'err') avisos.push(`${m}: ${c.error} Cargá la cotización a mano.`)
    else if (c?.estado === 'ok' && c.fecha !== fecha) avisos.push(`${m}: la DNIT no publicó el ${fechaCorta(fecha)}; se usa la del ${fechaCorta(c.fecha)}.`)
  })
  if (filas.some((f) => f.cuenta && f.moneda && !(f.cotizacion > 0))) avisos.push('Hay filas sin cotización: no entran en el asiento.')

  const generar = () => {
    if (!fechaOk) { setError(`La fecha tiene que estar dentro del ejercicio ${ejercicio}.`); return }
    if (!lineas.length) { setError('No hay diferencias de cambio para registrar a esta fecha.'); return }
    if (previas.length && !window.confirm(`Se reemplaza la valuación ya registrada al ${fechaCorta(fecha)}. ¿Continuar?`)) return
    previas.forEach((d) => comprobantes.eliminar(d.id))
    comprobantes.guardar({
      tipo: 'asiento', clase: 'ajuste', auto: AUTO.VALUACION, fecha,
      concepto: `Valuación de moneda extranjera al ${fechaCorta(fecha)}`, personaRuc: '', personaNombre: '',
      lineas,
      valuacion: validas.filter((f) => f.ajuste).map((f) => ({
        cuenta: f.cuenta, moneda: f.moneda, saldoME: f.saldoME, cotizacion: Number(f.cotizacion), libros: n0(f.libros), cierre: f.cierre, ajuste: f.ajuste
      }))
    })
    onCerrar(`Valuación al ${fechaCorta(fecha)} registrada: ganancia ₲ ${gs(ganancia)} · pérdida ₲ ${gs(perdida)}.`)
  }

  return (
    <Ventana
      titulo="Valuación de moneda extranjera"
      icono={<Coins size={20} strokeWidth={1.8} aria-hidden="true" />}
      onCerrar={() => onCerrar()}
      ancho={1080}
      pie={(
        <>
          <button type="button" className="q-btn q-btn--line" onClick={() => onCerrar()}><X size={15} strokeWidth={1.8} /> Cancelar</button>
          <button type="button" className="q-btn q-btn--primary" onClick={generar} disabled={!lineas.length}><Check size={15} strokeWidth={2} /> Generar asiento</button>
        </>
      )}
    >
      <p className="aa-lede">
        Saldos en moneda extranjera de las cuentas monetarias (caja, bancos, clientes, proveedores, préstamos), tomados de las facturas
        y recibos cargados en otra moneda. Los saldos deudores se valúan al tipo <strong>comprador</strong> y los acreedores al
        <strong> vendedor</strong> de la DNIT; la diferencia va a {CTA_CIERRE.DIF_CAMBIO_POSITIVA} o {CTA_CIERRE.DIF_CAMBIO_NEGATIVA}.
      </p>
      <div className="aa-campos">
        <div className="q-field">
          <label className="q-label" htmlFor="aa-fecha-val">Fecha de valuación</label>
          <input id="aa-fecha-val" className="q-input" type="date" value={fecha} min={`${ejercicio}-01-01`} max={`${ejercicio}-12-31`} onChange={(e) => { setFecha(e.target.value); setError('') }} />
        </div>
        {monedas.map((m) => (
          <div className="q-field" key={m}>
            <span className="q-label">{m} · DNIT</span>
            <output className="aa-dato ct-mono">
              {cotiz[m]?.estado === 'cargando' ? 'Consultando…'
                : cotiz[m]?.estado === 'ok' ? `C ${fmtME(cotiz[m].comprador)} · V ${fmtME(cotiz[m].vendedor)}` : '—'}
            </output>
          </div>
        ))}
        {monedas.length > 0 && (
          <button type="button" className="q-btn q-btn--line aa-recargar" onClick={() => cargarCotizaciones(monedas, true)}>
            <RefreshCw size={14} strokeWidth={1.8} /> Cotizaciones
          </button>
        )}
      </div>

      <Avisos lista={avisos} />
      <Avisos lista={error ? [error] : []} tono="err" />

      <div className="ct-tabla-wrap aa-tabla">
        <table className="q-table ct-tabla">
          <thead>
            <tr>
              <th>Cuenta</th><th>Moneda</th><th className="ct-der">Saldo M/E</th><th className="ct-der">Valor contable ₲</th>
              <th className="ct-der">Cotización</th><th className="ct-der">Valor al cierre ₲</th><th className="ct-der">Diferencia ₲</th><th><span className="sr-only">Quitar</span></th>
            </tr>
          </thead>
          <tbody>
            {filas.length === 0 && (
              <tr><td colSpan={8} className="am-vacio">No hay operaciones en moneda extranjera hasta el {fechaCorta(fecha)}. Podés agregar una cuenta a mano.</td></tr>
            )}
            {filas.map((f) => (
              <tr key={f.clave}>
                <td>
                  {f.manual ? (
                    <Buscador id={`aa-cta-${f.clave}`} items={opcionesCuenta} valor={f.cuenta} onElegir={(v) => setManual(f.clave, { cuenta: v })}
                      placeholder="Código o nombre" ariaLabel="Cuenta" />
                  ) : <><span className="ct-cod ct-mono">{f.cuenta}</span> {nombreCuenta(f.cuenta)}</>}
                </td>
                <td>
                  {f.manual ? (
                    <select className="q-input ct-select aa-mon" value={f.moneda} aria-label="Moneda" onChange={(e) => setManual(f.clave, { moneda: e.target.value })}>
                      {MONEDAS_ME.map((m) => <option key={m} value={m}>{m}</option>)}
                    </select>
                  ) : <span className="ct-mono">{f.moneda}</span>}
                </td>
                <td className="ct-der">
                  <input className="q-input q-input--num aa-num" inputMode="decimal" aria-label={`Saldo en ${f.moneda}`}
                    defaultValue={f.saldoME ? fmtME(f.saldoME) : ''} key={`${f.clave}-${fecha}`}
                    onBlur={(e) => { const v = leerDecimal(e.target.value); if (f.manual) setManual(f.clave, { saldoME: Number(v) || 0 }); else editar(f.clave, { saldoME: v }); if (v !== '') e.target.value = fmtME(v) }} />
                  <small className="aa-sub">{f.saldoME >= 0 ? 'deudor' : 'acreedor'}</small>
                </td>
                <td className="ct-der">
                  {f.manual ? (
                    <input className="q-input q-input--num aa-num" inputMode="numeric" aria-label="Valor contable en guaraníes"
                      defaultValue={f.libros ? gs(f.libros) : ''}
                      onBlur={(e) => { const v = Math.round(Number(leerDecimal(e.target.value)) || 0); setManual(f.clave, { libros: v }); e.target.value = v ? gs(v) : '' }} />
                  ) : <span className="ct-num">{gs(f.libros)}</span>}
                </td>
                <td className="ct-der">
                  <input className="q-input q-input--num aa-num aa-num--cot" inputMode="decimal" aria-label={`Cotización ${f.tipo} de ${f.moneda}`}
                    value={editadas[f.clave]?.cotizacion ?? (f.cotizacion ? fmtME(f.cotizacion) : '')}
                    onChange={(e) => editar(f.clave, { cotizacion: e.target.value })} />
                  <small className="aa-sub">{f.tipo}</small>
                </td>
                <td className="ct-num">{f.cotizacion > 0 ? gs(f.cierre) : '—'}</td>
                <td className={`ct-num ct-strong ${f.ajuste < 0 ? 'aa-neg' : f.ajuste > 0 ? 'aa-pos' : ''}`}>{f.cotizacion > 0 ? gs(f.ajuste) : '—'}</td>
                <td className="ct-acciones">
                  {f.manual && (
                    <button type="button" className="ct-icon ct-icon--del" onClick={() => setManuales((m) => m.filter((x) => x.clave !== f.clave))} aria-label="Quitar fila" title="Quitar fila">
                      <Trash2 size={14} strokeWidth={1.8} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button type="button" className="q-btn q-btn--line aa-agregar"
        onClick={() => setManuales((m) => [...m, { clave: `m-${Date.now()}`, manual: true, cuenta: '', moneda: 'USD', saldoME: 0, libros: 0 }])}>
        <Plus size={15} strokeWidth={2} /> Agregar cuenta a mano
      </button>

      {lineas.length > 0 && (
        <AsientoPreview lineas={lineas} titulo={`Asiento de valuación · ${fechaCorta(fecha)} · ganancia ₲ ${gs(ganancia)} · pérdida ₲ ${gs(perdida)}`} />
      )}
    </Ventana>
  )
}
