import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { X, FileDown, FileSpreadsheet, AlertTriangle } from 'lucide-react'
import { useContable } from './ContableContext'
import { analizarRuc, gs, MESES } from '../../services/contabilidad'
import {
  formularioDe, estructuraDe, calcularFormulario, nombreDeclarante,
  avisosFormulario, casillasCargables, periodoDe, RESUMEN
} from '../../services/formularios'
import { MontoInput, fueraDe } from './ui'
import { SYNC_LABELS } from '../../services/useCloudCollection'
import { pdfFormulario, excelFormulario } from './formularioOficial'
import '../../styles/AsientosManuales.css'
import '../../styles/Reportes.css'
import { nombreReporte } from '../../services/nombreArchivo'

const ID_PERIODO = (clienteId, numero, periodo) => `f${numero}-${clienteId}-${periodo}`
const SIN_DATOS = {}

/**
 * Descarga de un formulario de la DNIT (120, 515, 516, 500, 501 o 502): se elige
 * el período, se completan las casillas que Quadra no puede deducir, se ve el
 * resultado y se baja en PDF o Excel con el formato oficial.
 */
export default function DescargaFormulario({ id, onCerrar }) {
  const f = formularioDe(id)
  const e = estructuraDe(id)
  const { comprobantes, formularios, contribuyente, plan, ejercicio: ejCliente } = useContable()
  const mensual = f.periodo === 'mensual'
  const [anio, setAnio] = useState(ejCliente)
  const [mes, setMes] = useState(() => {
    // por defecto, el mes anterior: el que se declara este mes
    const d = new Date()
    d.setMonth(d.getMonth() - 1)
    return String(d.getMonth() + 1).padStart(2, '0')
  })
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [otras, setOtras] = useState(false)
  const panel = useRef(null)
  const cerrarRef = useRef(onCerrar)

  useEffect(() => { panel.current?.querySelector('select')?.focus() }, [])
  useEffect(() => {
    const tecla = (ev) => { if (ev.key === 'Escape') cerrarRef.current() }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, [])

  const cargando = comprobantes.status === 'loading' || formularios.status === 'loading'
  const periodo = periodoDe(id, anio, mes)
  const casillas = useMemo(() => casillasCargables(id), [id])

  // lo cargado a mano, por formulario y período
  const guardado = useMemo(() => {
    const out = {}
    formularios.items.forEach((r) => { (out[r.formulario] ||= {})[r.periodo] = r.casillas || {} })
    return out
  }, [formularios.items])

  // lo que se está escribiendo; se guarda al salir del campo
  const idReg = ID_PERIODO(contribuyente.clienteId, f.numero, periodo)
  const registro = formularios.items.find((r) => r.id === idReg)
  const [borrador, setBorrador] = useState(SIN_DATOS)
  useEffect(() => { setBorrador(registro?.casillas || SIN_DATOS) }, [idReg, formularios.status === 'loading']) // eslint-disable-line react-hooks/exhaustive-deps
  const guardar = () => {
    const limpio = Object.fromEntries(Object.entries(borrador).filter(([, v]) => v !== '' && v != null))
    if (JSON.stringify(limpio) === JSON.stringify(registro?.casillas || SIN_DATOS)) return
    formularios.guardar({ ...registro, id: idReg, formulario: f.numero, periodo, casillas: limpio })
  }
  // se cierra después de que lo escrito llegue a la colección
  const cerrar = () => { guardar(); setTimeout(onCerrar, 50) }
  cerrarRef.current = cerrar

  const datos = useMemo(() => ({
    docs: comprobantes.items,
    ejercicio: anio,
    mes,
    conIva: (contribuyente.impuestos || []).includes('iva'),
    impuestos: contribuyente.impuestos || [],
    ruc: analizarRuc(contribuyente.ruc).base || String(contribuyente.ruc || '').split('-')[0],
    manual: { ...guardado[f.numero], [periodo]: borrador },
    manual120: guardado['120'],
    plan
  }), [plan, comprobantes.items, anio, mes, contribuyente, guardado, f.numero, periodo, borrador])
  const valores = useMemo(() => (cargando ? {} : calcularFormulario(id, datos)), [cargando, id, datos])
  const avisos = useMemo(() => (cargando ? [] : avisosFormulario(id, valores, datos)), [cargando, id, valores, datos])
  const anios = Array.from({ length: 6 }, (_, i) => ejCliente + 1 - i)

  const descargar = async (formato) => {
    setError('')
    setOcupado(true)
    try {
      guardar()
      const partes = String(contribuyente.ruc || '').split('-')
      const { base, dv } = analizarRuc(contribuyente.ruc)
      const nombrePeriodo = mensual ? `${mes}-${anio}` : String(anio)
      const cab = {
        numero: f.numero,
        ruc: base || partes[0],
        dv: dv ?? partes[1] ?? '',
        ...nombreDeclarante(contribuyente.razonSocial),
        mes,
        anio: String(anio),
        archivo: nombreReporte('Formulario', `${f.numero} ${f.nombre}`, contribuyente, nombrePeriodo)
      }
      if (formato === 'pdf') pdfFormulario(e, valores, cab)
      else await excelFormulario(e, valores, cab)
    } catch (err) {
      setError('No se pudo generar el archivo. Probá de nuevo.')
      console.error(err)
    } finally {
      setOcupado(false)
    }
  }

  const campo = ({ casilla, rotulo }) => (
    <label key={casilla} className="fm-campo" title={rotulo}>
      <span className="fm-campo__txt"><b>{casilla}</b> {rotulo}</span>
      <MontoInput value={borrador[casilla] ?? ''} placeholder={valores[casilla] ? gs(valores[casilla]) : '0'}
        onChange={(v) => setBorrador((x) => ({ ...x, [casilla]: v }))} onBlur={guardar} />
    </label>
  )
  const extras = casillas.filter((c) => !c.principal)
  const usadas = extras.filter((c) => borrador[c.casilla] !== undefined && borrador[c.casilla] !== '').length

  return createPortal(
    <div className="q-content am-overlay" role="presentation" onMouseDown={(ev) => fueraDe(ev, () => cerrar())}>
      <div className="am-modal fm-modal" role="dialog" aria-modal="true" aria-labelledby="fm-titulo" ref={panel}>
        <header className="am-modal__head">
          <h2 id="fm-titulo" className="am-modal__title">Formulario {f.numero} · {f.nombre}</h2>
          <button type="button" className="q-ghost-icon" onClick={cerrar} aria-label="Cerrar"><X size={18} strokeWidth={1.7} /></button>
        </header>
        <div className="fm-modal__body">
          {mensual && (
            <label className="rp-campo"><span className="q-label">Mes</span>
              <select className="q-input ct-select" value={mes} onChange={(ev) => setMes(ev.target.value)}>
                {MESES.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}
              </select>
            </label>
          )}
          <label className="rp-campo"><span className="q-label">{mensual ? 'Año' : 'Ejercicio fiscal'}</span>
            <select className="q-input ct-select" value={anio} onChange={(ev) => setAnio(Number(ev.target.value))}>
              {anios.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
        </div>
        {!cargando && (
          <div className="fm-cuerpo">
            <section aria-label="Datos que completás vos">
              <h3 className="fm-sub">Datos que completás vos</h3>
              <p className="ct-hint">Vacío usa lo que calcula Quadra. Lo que escribas lo reemplaza y queda guardado para este período.</p>
              <div className="fm-campos">{casillas.filter((c) => c.principal).map(campo)}</div>
              {extras.length > 0 && (
                <button type="button" className="ct-link fm-mas" aria-expanded={otras} onClick={() => setOtras(!otras)}>
                  {otras ? 'Ocultar las otras casillas' : `Otras ${extras.length} casillas${usadas ? ` (${usadas} cargada${usadas === 1 ? '' : 's'})` : ''}`}
                </button>
              )}
              {otras && <div className="fm-campos fm-campos--otras">{extras.map(campo)}</div>}
            </section>
            <section aria-label="Resultado">
              <h3 className="fm-sub">Resultado</h3>
              <dl className="fm-res">
                {RESUMEN[id].map(([t, c]) => (
                  <div key={c}><dt>{t} <small>({c})</small></dt><dd>{gs(valores[c] || 0)}</dd></div>
                ))}
              </dl>
            </section>
            {avisos.length > 0 && (
              <ul className="fm-avisos" aria-label="Para revisar">
                {avisos.map((t) => <li key={t}><AlertTriangle size={14} strokeWidth={1.8} aria-hidden="true" /> <span>{t}</span></li>)}
              </ul>
            )}
            {(formularios.status === 'error' || formularios.status === 'local') && <p className="ct-hint is-warn">{SYNC_LABELS[formularios.status]}.</p>}
          </div>
        )}
        {error && <p className="ct-hint is-warn fm-modal__error" role="alert">{error}</p>}
        <footer className="fm-modal__foot">
          <button type="button" className="q-btn q-btn--line" disabled={cargando || ocupado} onClick={() => descargar('excel')}>
            <FileSpreadsheet size={16} strokeWidth={1.8} /> Excel
          </button>
          <button type="button" className="q-btn q-btn--primary" disabled={cargando || ocupado} onClick={() => descargar('pdf')}>
            <FileDown size={16} strokeWidth={1.8} /> {cargando ? 'Cargando datos…' : 'PDF'}
          </button>
        </footer>
      </div>
    </div>,
    document.querySelector('.q-app') || document.body
  )
}
