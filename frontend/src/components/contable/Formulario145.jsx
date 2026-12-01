import React, { useMemo, useState } from 'react'
import PageHead from '../PageHead'
import { useContable } from './ContableContext'
import { RangoFechas, enRango, rangoEjercicio } from './Reporte'
import { TIPOS, TIPOS_FISCALES, fechaCorta, gs, totalesDe } from '../../services/contabilidad'
import {
  MOTIVOS_INCLUSION, MOTIVOS_EXCLUSION, datos145, esRectificativa, incompleta, descargarPlanilla145
} from '../../services/formulario145'

/** una rectificativa: sus datos del 145 se guardan en el propio comprobante */
function FilaRectificativa({ d, onGuardar }) {
  const f = datos145(d)
  const [descripcion, setDescripcion] = useState(f.descripcion || '')
  const [casilla, setCasilla] = useState(f.casilla || '')
  const motivos = f.inclusion === 'Exclusión' ? MOTIVOS_EXCLUSION : MOTIVOS_INCLUSION
  const falta = incompleta(d)

  return (
    <tr className={falta ? 'is-warn' : ''}>
      <td>{fechaCorta(d.fecha)}</td>
      <td>{TIPOS[d.tipo].corto}</td>
      <td className="ct-mono">{d.numero}</td>
      <td>{d.personaNombre}</td>
      <td className="ct-num">{gs(totalesDe(d).total)}</td>
      <td>
        <select className="q-input ct-select" aria-label={`Inclusión o exclusión de ${d.numero}`} value={f.inclusion}
          onChange={(e) => onGuardar(d, { inclusion: e.target.value, motivo: '' })}>
          <option value="">Elegí…</option>
          <option value="Inclusión">Inclusión</option>
          <option value="Exclusión">Exclusión</option>
        </select>
      </td>
      <td>
        <select className="q-input ct-select" aria-label={`Motivo de ${d.numero}`} value={f.motivo} disabled={!f.inclusion}
          onChange={(e) => onGuardar(d, { motivo: e.target.value })}>
          <option value="">Elegí…</option>
          {motivos.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </td>
      <td>
        <input className="q-input" aria-label={`Descripción de ${d.numero}`} value={descripcion}
          placeholder={d.asociado ? `Rectifica la factura ${d.asociado}` : 'Justificá el motivo'}
          onChange={(e) => setDescripcion(e.target.value)}
          onBlur={() => { if (descripcion !== (f.descripcion || '')) onGuardar(d, { descripcion }) }} />
      </td>
      <td>
        <input className="q-input q-input--num" aria-label={`Casilla rectificada de ${d.numero}`} value={casilla} placeholder="ej. 105"
          onChange={(e) => setCasilla(e.target.value)}
          onBlur={() => { if (casilla !== (f.casilla || '')) onGuardar(d, { casilla }) }} />
      </td>
    </tr>
  )
}

function Tabla({ titulo, docs, onGuardar }) {
  return (
    <section className="q-card ct-card ct-panel" aria-label={titulo}>
      <h2 className="q-head__title">{titulo} <small>{docs.length} {docs.length === 1 ? 'rectificativa' : 'rectificativas'}</small></h2>
      {docs.length === 0 ? (
        <p className="am-vacio">Sin rectificativas de {titulo.toLowerCase()} en el período. Marcá un comprobante como «Rectificativa» en su carga.</p>
      ) : (
        <div className="ct-tabla-wrap">
          <table className="ct-tabla">
            <thead>
              <tr>
                <th>Fecha</th><th>Tipo</th><th>Número</th><th>Nombre</th><th className="ct-num">Monto</th>
                <th>Inclusión / Exclusión</th><th>Motivo</th><th>Descripción</th><th>Casilla</th>
              </tr>
            </thead>
            <tbody>
              {docs.map((d) => <FilaRectificativa key={d.id} d={d} onGuardar={onGuardar} />)}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default function Formulario145() {
  const { comprobantes, contribuyente, ejercicio } = useContable()
  const [r, setR] = useState(() => rangoEjercicio(ejercicio))
  const [descargando, setDescargando] = useState(false)

  const docs = useMemo(() => comprobantes.items
    .filter((d) => TIPOS_FISCALES.includes(d.tipo) && !d.anulado && esRectificativa(d) && enRango(d.fecha, r.desde, r.hasta))
    .sort((a, b) => (a.fecha || '').localeCompare(b.fecha || '') || (a.numero || '').localeCompare(b.numero || '')),
  [comprobantes.items, r.desde, r.hasta])

  const compras = docs.filter((d) => TIPOS[d.tipo].lado === 'compra')
  const ventas = docs.filter((d) => TIPOS[d.tipo].lado === 'venta')
  const pendientes = docs.filter(incompleta).length

  const guardar = (d, cambio) => comprobantes.guardar({ ...d, f145: { ...datos145(d), ...cambio } })

  const descargar = async () => {
    setDescargando(true)
    try {
      await descargarPlanilla145({
        docs,
        contribuyente,
        periodo: `${r.desde} a ${r.hasta}`
      })
    } finally {
      setDescargando(false)
    }
  }

  return (
    <>
      <PageHead
        title="Formulario 145 · Planilla rectificativa"
        lede="Las facturas, notas de crédito y notas de débito marcadas como «Rectificativa» sustentan la declaración jurada rectificativa. Completá para cada una si incluye o excluye, el motivo, la descripción y la casilla que rectifica. Después descargá la planilla en Excel."
        caption={`${r.desde} a ${r.hasta}`}
      />

      <section className="q-card ct-card ct-panel" aria-label="Filtros y descarga">
        <RangoFechas desde={r.desde} hasta={r.hasta} onChange={setR} ejercicio={ejercicio} />
        <div className="ct-barra">
          <span>{docs.length} {docs.length === 1 ? 'rectificativa' : 'rectificativas'} en el período</span>
          {pendientes > 0 && <span className="is-warn">{pendientes} sin completar</span>}
          <button type="button" className="q-btn q-btn--primary" onClick={descargar} disabled={descargando}>
            {descargando ? 'Generando…' : 'Descargar planilla Excel'}
          </button>
        </div>
      </section>

      <Tabla titulo="Compras" docs={compras} onGuardar={guardar} />
      <Tabla titulo="Ventas" docs={ventas} onGuardar={guardar} />
    </>
  )
}
