import React, { useState } from 'react'
import PageHead from './PageHead'
import { Home, Car, CheckCircle2, Info, Landmark, Receipt, RotateCcw, ExternalLink, FileDown, FileSpreadsheet } from 'lucide-react'
import { MoneyInput, fmtGs } from './MathInputs'
import GuardarEnNube from './GuardarEnNube'
import { ventaDeBien } from '../services/ventaBienes'
import { pdfVenta, excelVenta } from './ventaBienesExport'
import '../styles/VentaActivoFijo.css'

const INICIAL = {
  tipoBien: 'inmueble',
  tipoContribuyente: 'no-contribuyente',
  esActivoEmpresa: 'si',
  estadoVehiculo: 'usado',
  usoCredito: false,
  monto: 0,
  ivaIncluido: true,
  metodoIva: 'sin-iva',
  costo: 0,
  gastos: 0,
  documentado: true,
  otrasVentas: 0,
}

/**
 * Calculadora de venta de inmuebles y vehículos: según el bien y quién vende,
 * dice si hay que facturar, qué parte va gravada y exenta, cuánto IVA lleva y
 * qué impuesto a la renta genera. Todo se recalcula en vivo.
 */
const VentaActivoFijo = ({ restaurar = null }) => {
  const [formData, setFormData] = useState(() => {
    if (!restaurar) return INICIAL
    const f = Object.fromEntries(Object.keys(INICIAL).map((k) => [k, restaurar[k] ?? INICIAL[k]]))
    return { ...f, esActivoEmpresa: f.esActivoEmpresa === 'si' ? 'si' : 'no' }
  })

  const set = (name) => (value) => setFormData((prev) => ({ ...prev, [name]: value }))

  // la playa de vehículos solo vende vehículos
  const elegirBien = (tipoBien) => setFormData((prev) => ({
    ...prev,
    tipoBien,
    tipoContribuyente: tipoBien === 'inmueble' && prev.tipoContribuyente === 'playa-vehiculos' ? 'no-contribuyente' : prev.tipoContribuyente,
  }))

  const monto = Number(formData.monto) || 0
  const r = ventaDeBien(formData)
  const { tasa, gravada, exenta, iva } = r
  const incluido = formData.ivaIncluido !== false
  const sinFactura = !r.debeFacturar
  const listo = monto > 0
  const empresa = formData.tipoContribuyente === 'ire-simple' || formData.tipoContribuyente === 'ire-general'
  const prestadorVehiculo = formData.tipoContribuyente === 'prestador-servicios' && formData.tipoBien === 'vehiculo'
  const renta = r.renta
  const conCosto = !renta.nota
  const esIrp = renta.tasa === 8

  const nuevaConsulta = () => setFormData(INICIAL)
  const nombreBien = formData.tipoBien === 'inmueble' ? 'inmueble' : `vehículo ${formData.estadoVehiculo}`
  const regimen = REGIMENES.find((r) => r.value === formData.tipoContribuyente)

  return (
    <div className="venta-activo-fijo-container">
      <PageHead
        title="Venta de Activo Fijo"
        lede="Respondé las preguntas y cargá el precio: la calculadora te dice si hay que facturar, cuánto IVA lleva y cuánto impuesto a la renta genera la venta."
      />

      <div className="afc">
        <section className="afc-preguntas" aria-label="Datos de la venta">
          <Pregunta n={1} titulo="¿Qué se vende?">
            <div className="afc-tiles">
              {BIENES.map(({ value, label, hint, Icon }) => (
                <button key={value} type="button" className={`afc-tile ${formData.tipoBien === value ? 'is-on' : ''}`} aria-pressed={formData.tipoBien === value} onClick={() => elegirBien(value)}>
                  <Icon size={22} strokeWidth={1.6} aria-hidden="true" />
                  <span className="afc-tile__label">{label}</span>
                  <small>{hint}</small>
                </button>
              ))}
            </div>
            {formData.tipoBien === 'vehiculo' && (
              <Opciones label="Estado del vehículo" value={formData.estadoVehiculo} onChange={set('estadoVehiculo')} opciones={[
                { value: 'usado', label: 'Usado' },
                { value: 'nuevo', label: '0 km' },
                { value: 'importado', label: 'Usado importado, primera venta' }
              ]} />
            )}
          </Pregunta>

          <Pregunta n={2} titulo="¿Quién vende?" ayuda="El régimen con el que el vendedor está inscripto en la DNIT.">
            <Opciones label="Régimen del vendedor" value={formData.tipoContribuyente} onChange={set('tipoContribuyente')}
              opciones={REGIMENES.filter((r) => r.value !== 'playa-vehiculos' || formData.tipoBien === 'vehiculo')} />
          </Pregunta>

          {empresa && (
            <Pregunta n={3} titulo="¿El bien es parte de la empresa?" ayuda="Si está en el activo. En una sociedad, todo lo que está a su nombre lo está.">
              <Opciones label="Condición del bien" value={formData.esActivoEmpresa} onChange={set('esActivoEmpresa')} opciones={[
                { value: 'si', label: 'Sí, es activo de la empresa' },
                { value: 'no', label: 'No, es del dueño' }
              ]} />
            </Pregunta>
          )}
          {prestadorVehiculo && (
            <Pregunta n={3} titulo="¿Usó el IVA de la compra como crédito?" ayuda="Aunque sea en parte: de eso depende que la venta lleve IVA.">
              <Opciones label="Uso del IVA crédito" value={formData.usoCredito ? 'si' : 'no'} onChange={(v) => set('usoCredito')(v === 'si')} opciones={[
                { value: 'si', label: 'Sí, lo usó' },
                { value: 'no', label: 'No lo usó' }
              ]} />
            </Pregunta>
          )}

          <Pregunta n={empresa || prestadorVehiculo ? 4 : 3} titulo="¿En cuánto se vende?">
            <label className="afc-monto">
              <span className="afc-monto__moneda" aria-hidden="true">₲</span>
              <MoneyInput id="af-monto" value={formData.monto} onChange={set('monto')} placeholder="0" aria-label="Precio de venta en guaraníes" />
            </label>
            {tasa > 0 && (
              <Opciones label="¿El precio incluye IVA?" value={incluido ? 'si' : 'no'} onChange={(v) => set('ivaIncluido')(v === 'si')} opciones={[
                { value: 'si', label: 'El precio ya incluye IVA' },
                { value: 'no', label: 'Hay que sumarle el IVA' }
              ]} />
            )}
            {r.proporcion === 0.3 && incluido && (
              <Opciones label="Cómo se toma el 30 %" value={formData.metodoIva} onChange={set('metodoIva')} opciones={[
                { value: 'sin-iva', label: '30 % del precio sin IVA (factura electrónica)' },
                { value: 'precio', label: '30 % del precio con IVA' }
              ]} />
            )}
          </Pregunta>

          {conCosto && (
            <Pregunta n={empresa || prestadorVehiculo ? 5 : 4} titulo={esIrp ? '¿Cuánto costó?' : '¿Qué valor tiene en los libros?'}
              ayuda={esIrp ? 'Con comprobantes o escritura inscripta. Sin ellos se usa el 30 % del precio.' : 'Costo menos depreciación fiscal acumulada.'}>
              <label className="afc-monto afc-monto--sub">
                <span className="afc-monto__moneda" aria-hidden="true">₲</span>
                <MoneyInput id="af-costo" value={formData.costo} onChange={set('costo')} placeholder={esIrp ? 'Precio de compra' : 'Valor fiscal neto'} aria-label={esIrp ? 'Precio de compra' : 'Valor fiscal neto'} />
              </label>
              <label className="afc-monto afc-monto--sub">
                <span className="afc-monto__moneda" aria-hidden="true">₲</span>
                <MoneyInput id="af-gastos" value={formData.gastos} onChange={set('gastos')} placeholder="Gastos de venta" aria-label="Gastos de venta" />
              </label>
              {esIrp && (
                <Opciones label="Respaldo del costo" value={formData.documentado ? 'si' : 'no'} onChange={(v) => set('documentado')(v === 'si')} opciones={[
                  { value: 'si', label: 'El costo está documentado' },
                  { value: 'no', label: 'Sin respaldo o ya deducido en el IRP' }
                ]} />
              )}
              {esIrp && formData.tipoBien === 'vehiculo' && (
                <label className="afc-monto afc-monto--sub">
                  <span className="afc-monto__moneda" aria-hidden="true">₲</span>
                  <MoneyInput id="af-otras" value={formData.otrasVentas} onChange={set('otrasVentas')} placeholder="Otros bienes muebles vendidos este año" aria-label="Otros bienes muebles vendidos este año" />
                </label>
              )}
            </Pregunta>
          )}
        </section>

        <aside className="afc-calc" aria-label="Resultado" aria-live="polite">
          <div className="afc-pantalla">
            <span className="afc-pantalla__rotulo">{sinFactura ? 'Precio de venta' : 'Total de la factura'}</span>
            <output className="afc-pantalla__total" htmlFor="af-monto">₲ {fmtGs(r.total)}</output>
            <span className="afc-pantalla__sub">Venta de {nombreBien} · {regimen?.label}</span>
          </div>

          <p className={`afc-veredicto ${sinFactura ? 'is-info' : 'is-ok'}`}>
            {sinFactura
              ? <><Info size={18} strokeWidth={1.8} aria-hidden="true" /> El vendedor no emite factura</>
              : <><CheckCircle2 size={18} strokeWidth={1.8} aria-hidden="true" /> Debe emitir factura</>}
          </p>
          <p className="afc-modo">{r.modo}</p>

          {!sinFactura && (
            <dl className="afc-filas">
              <div><dt>Base gravada <small>sin IVA</small></dt><dd>₲ {fmtGs(r.base)}</dd></div>
              <div><dt>Parte exenta</dt><dd>₲ {fmtGs(exenta)}</dd></div>
              <div className="is-iva"><dt>IVA {tasa ? `${tasa} %` : ''} <small>{tasa ? (incluido ? 'incluido en el precio' : 'se suma al precio') : 'exento'}</small></dt><dd>₲ {fmtGs(iva)}</dd></div>
            </dl>
          )}

          {!sinFactura && listo && (
            <div className="afc-factura">
              <span className="afc-factura__titulo"><Receipt size={15} strokeWidth={1.8} aria-hidden="true" /> Cómo completar la factura</span>
              <div className="afc-factura__cols">
                <div><small>Exentas</small><b>{fmtGs(exenta)}</b></div>
                <div><small>5 %</small><b>{tasa === 5 ? fmtGs(gravada) : '—'}</b></div>
                <div><small>10 %</small><b>{tasa === 10 ? fmtGs(gravada) : '—'}</b></div>
              </div>
              {tasa > 0 && <p>Liquidación del IVA ({tasa} %): <b>₲ {fmtGs(iva)}</b></p>}
            </div>
          )}

          {listo && (
            <div className="afc-factura">
              <span className="afc-factura__titulo"><Landmark size={15} strokeWidth={1.8} aria-hidden="true" /> {renta.impuesto}</span>
              {renta.nota ? <p>{renta.nota}</p> : renta.exonerada ? (
                <p>Exonerada: las ventas de bienes muebles del año no superan ₲ 20.000.000.</p>
              ) : (
                <dl className="afc-filas">
                  {renta.presunta != null && <div><dt>Renta presunta <small>30 % de ₲ {fmtGs(r.sinIva)}</small></dt><dd>₲ {fmtGs(renta.presunta)}</dd></div>}
                  {renta.real != null && (esIrp || renta.conCosto) && <div><dt>Renta real</dt><dd>₲ {fmtGs(renta.real)}</dd></div>}
                  <div className="is-iva"><dt>Impuesto <small>{renta.tasa} % de ₲ {fmtGs(renta.neta)}</small></dt><dd>₲ {fmtGs(renta.monto)}</dd></div>
                </dl>
              )}
              {!renta.nota && !esIrp && !renta.conCosto && <p>Cargá el valor en libros: sin él, todo el precio se toma como ganancia{renta.presunta != null ? ' y queda la presunta' : ''}.</p>}
              {renta.real != null && renta.real < 0 && (esIrp || renta.conCosto) && <p>La venta da pérdida: no genera impuesto.</p>}
            </div>
          )}
          {!listo && <p className="afc-hint">Cargá el precio de venta para ver los montos.</p>}

          {listo && (
            <div className="afc-descargas">
              <button type="button" className="btn btn-primary" onClick={() => pdfVenta(formData, r)}><FileDown size={15} strokeWidth={1.8} aria-hidden="true" /> Descargar PDF</button>
              <button type="button" className="btn btn-secondary" onClick={() => excelVenta(formData, r)}><FileSpreadsheet size={15} strokeWidth={1.8} aria-hidden="true" /> Excel</button>
            </div>
          )}

          <div className="afc-acciones">
            {listo && (
              <GuardarEnNube
                modulo="activofijo"
                titulo={`Venta de ${nombreBien} · ₲ ${fmtGs(monto)}`}
                resumen={{ Monto: monto, Factura: sinFactura ? 'No' : 'Sí', IVA: iva ? `₲ ${fmtGs(iva)}` : 'Exento', [renta.impuesto]: renta.nota ? 'En la liquidación anual' : `₲ ${fmtGs(renta.monto)}` }}
                datos={{ ...formData, modo: r.modo, gravada, exenta, iva, totalFactura: r.total, renta }}
              />
            )}
            <button type="button" className="btn btn-secondary" onClick={nuevaConsulta}><RotateCcw size={15} strokeWidth={1.8} aria-hidden="true" /> Nueva consulta</button>
          </div>
        </aside>
      </div>

      <details className="afc-normas">
        <summary>Normas y fuentes</summary>
        <ul>{r.normas.map((n) => <li key={n}>{n}</li>)}</ul>
        <p>{r.fuentes.map((x, i) => (
          <React.Fragment key={x.url}>{i > 0 && ' · '}<a href={x.url} target="_blank" rel="noopener noreferrer">{x.texto} <ExternalLink size={12} strokeWidth={1.8} aria-hidden="true" /></a></React.Fragment>
        ))}</p>
        <p className="afc-aviso">Información orientativa. Las consultas de la DNIT responden a un caso puntual: antes de la operación, confirmá el tuyo con un asesor tributario.</p>
      </details>
    </div>
  )
}

/* ── piezas de la calculadora ───────────────────────────────── */

const BIENES = [
  { value: 'inmueble', label: 'Inmueble', hint: 'casa, terreno, departamento', Icon: Home },
  { value: 'vehiculo', label: 'Vehículo', hint: 'auto, camioneta, moto', Icon: Car }
]

const REGIMENES = [
  { value: 'no-contribuyente', label: 'No contribuyente' },
  { value: 'prestador-servicios', label: 'Contribuyente de IVA o IRP (persona física)' },
  { value: 'ire-resimple', label: 'IRE Resimple' },
  { value: 'ire-simple', label: 'IRE Simple' },
  { value: 'ire-general', label: 'IRE General' },
  { value: 'playa-vehiculos', label: 'Playa de vehículos' }
]

function Pregunta({ n, titulo, ayuda, children }) {
  return (
    <fieldset className="afc-pregunta">
      <legend><span className="afc-pregunta__n" aria-hidden="true">{n}</span> {titulo}</legend>
      {ayuda && <p className="afc-pregunta__ayuda">{ayuda}</p>}
      {children}
    </fieldset>
  )
}

function Opciones({ label, value, onChange, opciones }) {
  return (
    <div className="afc-opciones" role="radiogroup" aria-label={label}>
      {opciones.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value}
          className={`afc-opcion ${value === o.value ? 'is-on' : ''}`} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export default VentaActivoFijo
