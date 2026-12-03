import React, { useEffect, useMemo, useState } from 'react'
import { UserRound } from 'lucide-react'
import PageHead, { Figures } from '../PageHead'
import { useContable } from './ContableContext'
import { Vacio, AccionesInforme, MontoInput } from './ui'
import { calcularFormulario } from '../../services/formularios'
import { liquidacionIre, CASILLAS_LIQUIDACION } from '../../services/liquidacionIre'
import { nombreReporte } from '../../services/nombreArchivo'
import { gs } from '../../services/contabilidad'
import { ejerciciosRG49, filasRG49, sumasYSaldos, periodoDe } from '../../services/balances'
import { filasAnexo3, filasAnexo4, filasAnexo6, COLUMNAS_ANEXO4, COLUMNAS_ANEXO6 } from '../../services/anexosRG49'
import { useCloudCollection } from '../../services/useCloudCollection'
import { excelSumasSaldos, excelAnexos, excelBalanceCompleto } from './balancesExcel'
import { pdfSumasSaldos, pdfAnexos12, pdfBalanceCompleto } from './balancesPdf'
import { bloquesAnexo5, descargarWordAnexo5, descargarPdfAnexo5 } from './anexo5'
import '../../styles/Informes.css'
import '../../styles/Balances.css'

/* ── datos comunes ──────────────────────────────────────────── */

/** saldos RG 49/14 de los ejercicios pedidos (el primero es el que se presenta) */
function useBalances(anios) {
  const ctx = useContable()
  const { comprobantes, plan } = ctx
  const clave = anios.join(',')
  const datos = useMemo(() => ejerciciosRG49(comprobantes.items, plan, anios), [comprobantes.items, plan, clave])
  return { ...ctx, ...datos }
}

const CAMPOS_FIRMA = [
  ['representante', 'representanteLegal', 'Representante legal', 'Nombres y apellidos'],
  ['contador', 'contadorNombre', 'Contador/a', 'Nombres y apellidos'],
  ['contadorRuc', 'contadorRuc', 'RUC del contador/a', 'p. ej. 3188991-3'],
  ['auditor', 'auditorNombre', 'Auditor/a', 'Si corresponde'],
  ['auditorRuc', 'auditorRuc', 'RUC del auditor/a', ''],
  ['tipoSociedad', 'tipoSociedad', 'Tipo de sociedad', 'p. ej. JURIDICO (SOCIEDAD ANONIMA)'],
  ['actividad', 'actividadEconomica', 'Actividad económica', ''],
  ['domicilio', 'domicilioFiscal', 'Domicilio fiscal', '']
]

/**
 * Datos de identificación que piden los anexos y no salen de los libros
 * (representante legal, contador, auditor…). Se guardan en la ficha del cliente.
 */
function useFirmantes(contribuyente) {
  const [clientes, setClientes, status] = useCloudCollection('cliente', 'quadra_clientes')
  const id = String(contribuyente.clienteId)
  const cliente = clientes.find((c) => String(c.id) === id)
  const firmantes = Object.fromEntries(CAMPOS_FIRMA.map(([k, campo]) => [k, cliente?.[campo] || '']))
  if (!firmantes.actividad) firmantes.actividad = contribuyente.actividadLabel || ''
  const guardar = (f) => setClientes((xs) => xs.map((c) => (String(c.id) === id
    ? { ...c, ...Object.fromEntries(CAMPOS_FIRMA.map(([k, campo]) => [campo, String(f[k] || '').trim()])) }
    : c)))
  return { firmantes, guardar, status, listo: !!cliente }
}

/** encabezado de los anexos: lo que falta se completa una vez y queda en la ficha del cliente */
function DatosFirma({ contribuyente, firmantes, guardar, listo, empresa = false, campos = ['representante', 'contador', 'contadorRuc', 'auditor', 'auditorRuc', ...(empresa ? ['tipoSociedad', 'actividad', 'domicilio'] : [])] }) {
  const [abierto, setAbierto] = useState(false)
  const [form, setForm] = useState(null)
  const faltan = campos.filter((k) => !['auditor', 'auditorRuc'].includes(k) && !firmantes[k])
  const resumen = [firmantes.representante && `Representante: ${firmantes.representante}`, firmantes.contador && `Contador/a: ${firmantes.contador}`].filter(Boolean).join(' · ')
  const abrir = () => { setForm({ ...firmantes }); setAbierto(true) }
  return (
    <section className="q-card ct-card bal-firma" aria-label="Datos del encabezado">
      <div className="bal-firma__fila">
        <UserRound size={17} strokeWidth={1.7} aria-hidden="true" />
        <p className="bal-firma__texto">
          <span className="bal-firma__quien"><strong>{contribuyente.razonSocial}</strong> · RUC {contribuyente.ruc}</span>
          <span>{resumen || 'Sin representante legal ni contador en la ficha del cliente.'}</span>
          {empresa && (
            <span className="bal-firma__empresa">
              {[firmantes.tipoSociedad, firmantes.actividad && `Actividad: ${firmantes.actividad}`, firmantes.domicilio && `Domicilio fiscal: ${firmantes.domicilio}`].filter(Boolean).join(' · ') || 'Sin tipo de sociedad, actividad ni domicilio en la ficha del cliente.'}
            </span>
          )}
        </p>
        {!abierto && listo && (
          <button type="button" className={`q-btn ${faltan.length ? 'q-btn--primary' : 'q-btn--line'}`} onClick={abrir}>
            {faltan.length ? 'Completar datos' : 'Editar datos'}
          </button>
        )}
      </div>
      {abierto && form && (
        <form className="bal-firma__form" onSubmit={(e) => { e.preventDefault(); guardar(form); setAbierto(false) }}>
          {CAMPOS_FIRMA.filter(([k]) => campos.includes(k)).map(([k, , label, ph]) => (
            <label key={k} className="bal-firma__campo">
              <span className="q-label">{label}</span>
              <input className="q-input" value={form[k]} placeholder={ph} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} />
            </label>
          ))}
          <div className="bal-firma__acciones">
            <button type="button" className="q-btn q-btn--ghost" onClick={() => setAbierto(false)}>Cancelar</button>
            <button type="submit" className="q-btn q-btn--primary">Guardar en la ficha del cliente</button>
          </div>
        </form>
      )}
    </section>
  )
}

const neg = (v) => (Math.round(v) < 0 ? 'is-neg' : '')

/** mientras la hoja está abierta, Imprimir sale en A4 horizontal */
function useImpresionHorizontal(activa = true) {
  useEffect(() => {
    if (!activa) return undefined
    const st = document.createElement('style')
    st.textContent = '@page { size: A4 landscape; margin: 10mm; }'
    document.head.appendChild(st)
    return () => st.remove()
  }, [activa])
}

/* ── balance de sumas y saldos ──────────────────────────────── */

export function BalanceSumasSaldos() {
  const { ejercicio, contribuyente } = useContable()
  const anios = useMemo(() => [ejercicio], [ejercicio])
  const L = useBalances(anios)
  const F = useFirmantes(contribuyente)
  useImpresionHorizontal()
  const ej = L.ejercicios[0]
  const ss = useMemo(() => sumasYSaldos(L.mapa, ej), [L.mapa, ej])
  const p = periodoDe(ej.anio, L.contribuyente)
  const cuadra = Math.round(ss.total.debe) === Math.round(ss.total.haber) && Math.round(ss.total.activo) === Math.round(ss.total.pasivo)
  const COLS = ['debe', 'haber', 'sDebe', 'sHaber', 'activo', 'pasivo', 'perdidas', 'ganancias']

  return (
    <div className="q-sheet q-sheet--wide ct-sheet bal-liso bal-horizontal">
      <PageHead
        title="Balance Impositivo"
        lede={`Balance de sumas y saldos del ${p.desde} al ${p.hasta}: lo que suma el Debe y el Haber de cada cuenta en el Diario, su saldo y el pase al inventario (activo y pasivo) o a resultados (pérdidas y ganancias). El PDF y el Excel salen en hoja horizontal.`}
        equation={[{ v: 'Debe' }, { op: '=' }, { v: 'Haber' }]}
        caption="sumas iguales"
        status={L.comprobantes.status} />
      <DatosFirma contribuyente={contribuyente} {...F} empresa />
      {ej.vacio ? (
        <Vacio titulo="Todavía no hay movimientos">Cargá comprobantes o asientos del ejercicio {ej.anio} y el balance se arma solo.</Vacio>
      ) : (
        <>
          <Figures items={[
            { label: 'Sumas del Debe', value: gs(ss.total.debe) },
            { label: 'Sumas del Haber', value: gs(ss.total.haber) },
            { label: ss.resultado >= 0 ? 'Ganancia del ejercicio' : 'Pérdida del ejercicio', value: gs(Math.abs(ss.resultado)), tone: ss.resultado >= 0 ? 'ok' : 'err' },
            { label: 'Control', value: cuadra ? 'Cuadra' : 'No cuadra', tone: cuadra ? 'ok' : 'err' }
          ]} />
          <div className="ct-toolbar">
            <p className="ct-hint">Hoja A4 horizontal · {ss.filas.length} cuentas</p>
            <div className="ct-toolbar__end">
              <AccionesInforme
                onPdf={() => pdfSumasSaldos({ ss, contribuyente: L.contribuyente, anio: ej.anio, firmantes: F.firmantes })}
                onExcel={() => excelSumasSaldos({ ss, contribuyente: L.contribuyente, anio: ej.anio, firmantes: F.firmantes })}
                onImprimir={() => window.print()} />
            </div>
          </div>
          <div className="q-card ct-card">
            <div className="ct-tabla-wrap">
              <table className="q-table ct-tabla bal-ss">
                <thead>
                  <tr><th rowSpan={2}>Código</th><th rowSpan={2}>Descripción</th><th colSpan={2} className="ct-centro">Sumas</th><th colSpan={2} className="ct-centro">Saldos</th><th colSpan={2} className="ct-centro">Inventario</th><th colSpan={2} className="ct-centro">Resultados</th></tr>
                  <tr><th className="ct-der">Debe</th><th className="ct-der">Haber</th><th className="ct-der">Debe</th><th className="ct-der">Haber</th><th className="ct-der">Activo</th><th className="ct-der">Pasivo</th><th className="ct-der">Pérdidas</th><th className="ct-der">Ganancias</th></tr>
                </thead>
                <tbody>
                  {ss.filas.map((f) => (
                    <tr key={`${f.codigo}${f.resultado ? '-r' : ''}`} className={f.resultado ? 'bal-ss__res' : ''}>
                      <td className="ct-mono ct-cod">{f.codigo}</td>
                      <td>{f.nombre}</td>
                      {COLS.map((k) => <td key={k} className={`ct-num ${neg(f[k])}`}>{gs(f[k])}</td>)}
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr className="ct-total"><td colSpan={2}>Totales</td>{COLS.map((k) => <td key={k} className="ct-num">{gs(ss.total[k])}</td>)}</tr></tfoot>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  )
}

/* ── Anexos 1 y 2 de la RG 49/14 ────────────────────────────── */

function TablaAnexo({ filas, anios, titulo }) {
  return (
    <div className="q-card ct-card">
      <h3 className="inf-card__titulo">{titulo}</h3>
      <div className="ct-tabla-wrap">
        <table className="q-table ct-tabla bal-anexo">
          <thead><tr><th>Código</th><th>Rubro</th>{anios.map((a) => <th key={a} className="ct-der">{a}</th>)}</tr></thead>
          <tbody>
            {filas.map((f, i) => {
              if (f.tipo === 'blanco') return <tr key={`b${i}`} className="bal-anexo__blanco" aria-hidden="true"><td colSpan={2 + anios.length} /></tr>
              if (f.tipo === 'texto') return <tr key={`t${i}`} className="bal-anexo__texto"><td /><td colSpan={1 + anios.length}>{f.texto}</td></tr>
              return (
                <tr key={f.codigo} className={f.negrita ? 'is-negrita' : ''}>
                  <td className="ct-mono ct-cod">{f.codigo}</td>
                  <td style={{ paddingLeft: `${10 + (f.nivel - 1) * 14}px` }}>{f.nombre}</td>
                  {f.valores.map((v, k) => <td key={k} className={`ct-num ${neg(v)}`}>{gs(v)}</td>)}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/* ── liquidación del IRE integrada al balance ───────────────── */

// mismos id que la pantalla del Formulario 500: lo que se corrige acá vale para la declaración
const ID_F500 = (cliente, anio) => `f500-${cliente}-${anio}`
const ID_LIQ = (cliente, anio) => `fliq-${cliente}-${anio}`
const SIN_CASILLAS = {}
const SIN_SOCIOS = []

/**
 * Liquidación del IRE del ejercicio con el Formulario 500 de Quadra. Las casillas que se
 * corrigen acá se guardan en el F500 de ese año; los socios, en un registro aparte.
 */
function useLiquidacion(L, ej, activa) {
  const { formularios, comprobantes, plan, contribuyente } = L
  const periodo = String(ej.anio)
  const idF500 = ID_F500(contribuyente.clienteId, periodo)
  const idLiq = ID_LIQ(contribuyente.clienteId, periodo)
  const regF500 = formularios.items.find((r) => r.id === idF500)
  const regLiq = formularios.items.find((r) => r.id === idLiq)
  const [casillas, setCasillas] = useState(SIN_CASILLAS)
  const [socios, setSocios] = useState(SIN_SOCIOS)
  const cargando = formularios.status === 'loading' || comprobantes.status === 'loading'
  useEffect(() => { setCasillas(regF500?.casillas || SIN_CASILLAS) }, [idF500, cargando]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSocios(regLiq?.socios || SIN_SOCIOS) }, [idLiq, cargando]) // eslint-disable-line react-hooks/exhaustive-deps

  const manual = useMemo(() => {
    const out = {}
    formularios.items.forEach((r) => { if (r.formulario === '500') out[r.periodo] = r.casillas || {} })
    out[periodo] = casillas
    return out
  }, [formularios.items, periodo, casillas])
  const f500 = useMemo(() => (activa && !cargando
    ? calcularFormulario('ct-form-500', { docs: comprobantes.items, ejercicio: ej.anio, impuestos: contribuyente.impuestos || [], manual, plan })
    : null), [activa, cargando, comprobantes.items, ej.anio, contribuyente.impuestos, manual, plan])
  const liq = useMemo(() => (f500 ? liquidacionIre({ f500, ej, socios }) : null), [f500, ej, socios])

  const guardarCasillas = () => {
    const limpio = Object.fromEntries(Object.entries(casillas).filter(([, v]) => v !== '' && v != null))
    if (JSON.stringify(limpio) === JSON.stringify(regF500?.casillas || SIN_CASILLAS)) return
    formularios.guardar({ ...regF500, id: idF500, formulario: '500', periodo, casillas: limpio })
  }
  const guardarSocios = (lista = socios) => {
    const limpio = lista.filter((s) => String(s.nombre || '').trim() || Number(s.porcentaje))
    if (JSON.stringify(limpio) === JSON.stringify(regLiq?.socios || SIN_SOCIOS)) return
    formularios.guardar({ ...regLiq, id: idLiq, formulario: 'liq', periodo, casillas: {}, socios: limpio })
  }
  return { liq, f500, casillas, setCasillas, socios, setSocios, guardarCasillas, guardarSocios }
}

const CLASE_LIQ = { subtotal: 'is-negrita bal-fila--sub', total: 'ct-total', info: 'bal-fila--info' }
const pctTexto = (p) => `${(p * 100).toLocaleString('es-PY', { maximumFractionDigits: 2 })} %`

function LiquidacionIre({ Q, anio, contribuyente }) {
  const { liq, f500, casillas, setCasillas, socios, setSocios, guardarCasillas, guardarSocios } = Q
  if (!liq) return <div className="q-card ct-card"><p className="ct-hint">Calculando la liquidación…</p></div>
  const general = (contribuyente.impuestos || []).includes('ire_general')
  const cambiarSocio = (i, campo, valor) => setSocios((xs) => xs.map((s, k) => (k === i ? { ...s, [campo]: valor } : s)))
  const quitarSocio = (i) => { const lista = socios.filter((_, k) => k !== i); setSocios(lista); guardarSocios(lista) }
  const sumaPct = socios.reduce((s, x) => s + (Number(x.porcentaje) || 0), 0)
  const filas = (titulo, lista, ref = (f) => f.ref) => (
    <>
      <tr className="bal-fila--grupo"><td colSpan={3}>{titulo}</td></tr>
      {lista.map((f) => (
        <tr key={f.id} className={CLASE_LIQ[f.tipo] || ''}>
          <td className="ct-mono bal-liq__ref">{ref(f)}</td>
          <td>{f.texto}</td>
          <td className={`ct-num ${neg(f.valor)}`}>{gs(f.valor)}</td>
        </tr>
      ))}
    </>
  )
  return (
    <section className="q-card ct-card bal-liq" aria-label="Liquidación del IRE">
      <h3 className="inf-card__titulo">Liquidación del IRE y destino del resultado · {anio}</h3>
      <p className="ct-hint">
        Sale del Formulario 500 que arma Quadra con los libros del ejercicio. Lo que corrijas acá queda guardado en el Formulario 500 de {anio}.
        {!general && ' El cliente no tiene IRE General en su ficha: revisá si corresponde esta liquidación.'}
      </p>
      <div className="bal-liq__campos">
        {CASILLAS_LIQUIDACION.map(({ casilla, rotulo, ayuda }) => (
          <label key={casilla} className="bal-firma__campo" title={ayuda}>
            <span className="q-label">{rotulo} <span className="bal-liq__cas">c. {casilla}</span></span>
            <MontoInput
              value={casillas[casilla] ?? ''}
              placeholder={casilla === 111 || casilla === 74 ? gs(f500?.[casilla] || 0) : '0'}
              onChange={(v) => setCasillas((c) => ({ ...c, [casilla]: v }))}
              onBlur={guardarCasillas} />
          </label>
        ))}
      </div>
      <div className="bal-liq__socios">
        <span className="q-label">Socios o accionistas (reparto del resultado)</span>
        {socios.map((s, i) => (
          <div key={i} className="bal-liq__socio">
            <input className="q-input" value={s.nombre || ''} placeholder={`Socio ${i + 1}`} aria-label={`Nombre del socio ${i + 1}`}
              onChange={(e) => cambiarSocio(i, 'nombre', e.target.value)} onBlur={() => guardarSocios()} />
            <input className="q-input q-input--num bal-liq__pct" inputMode="decimal" value={s.porcentaje ?? ''} placeholder="%" aria-label={`Porcentaje del socio ${i + 1}`}
              onChange={(e) => cambiarSocio(i, 'porcentaje', e.target.value.replace(',', '.').replace(/[^\d.]/g, ''))} onBlur={() => guardarSocios()} />
            <span className="bal-liq__signo">%</span>
            <button type="button" className="q-btn q-btn--line" onClick={() => quitarSocio(i)} aria-label={`Quitar socio ${i + 1}`}>Quitar</button>
          </div>
        ))}
        <div className="bal-liq__socio">
          <button type="button" className="q-btn q-btn--line" onClick={() => setSocios((xs) => [...xs, { nombre: '', porcentaje: xs.length ? '' : 100 }])}>Agregar socio</button>
          {socios.length > 0 && <span className={`ct-hint ${Math.abs(sumaPct - 100) < 0.001 ? '' : 'is-warn'}`}>Suman {sumaPct.toLocaleString('es-PY')} %</span>}
        </div>
      </div>
      <div className="ct-tabla-wrap">
        <table className="q-table ct-tabla bal-anexo">
          <thead><tr><th>Ref.</th><th>Concepto</th><th className="ct-der">Importe {anio}</th></tr></thead>
          <tbody>
            {filas(`Liquidación del Impuesto a la Renta Empresarial · ejercicio ${anio}`, liq.liquidacion)}
            {filas('Destino del resultado', liq.destino)}
            {liq.distribucion.length > 0 && filas('Distribución entre socios o accionistas', liq.distribucion, (f) => pctTexto(f.pct))}
          </tbody>
        </table>
      </div>
      {liq.avisos.map((a) => <p key={a} className="bal-aviso" role="note">{a}</p>)}
    </section>
  )
}

const ANIOS_MAX = 12

/**
 * Balance General (Anexo 1) y Estado de Resultados (Anexo 2) de la RG 49/14,
 * comparativo con el ejercicio anterior o a 5 años o más (`multi` abre directo en 5).
 */
export function BalanceRG49({ multi = false }) {
  const { ejercicio, contribuyente } = useContable()
  const [cantidad, setCantidad] = useState(multi ? 5 : 2)
  const anios = useMemo(() => Array.from({ length: cantidad }, (_, i) => ejercicio - i), [cantidad, ejercicio])
  const varios = cantidad > 2
  const L = useBalances(anios)
  const F = useFirmantes(contribuyente)
  useImpresionHorizontal(cantidad > 3)
  const balance = useMemo(() => filasRG49(L.mapa, L.ejercicios, 'balance'), [L.mapa, L.ejercicios])
  const resultados = useMemo(() => filasRG49(L.mapa, L.ejercicios, 'resultados'), [L.mapa, L.ejercicios])
  const act = L.ejercicios[0]
  const dif = Math.round((act.tot.get('01') || 0) - (act.tot.get('02') || 0) - (act.tot.get('03') || 0))
  const conDatos = L.ejercicios.filter((e) => !e.vacio).map((e) => e.anio)
  const [integrar, setIntegrar] = useState(() => localStorage.getItem('quadra_bal_liquidacion') === '1')
  const alternarIntegrar = (v) => { setIntegrar(v); localStorage.setItem('quadra_bal_liquidacion', v ? '1' : '0') }
  const Q = useLiquidacion(L, act, integrar)
  const nombre = nombreReporte('Balance', `RG 49-14 Anexos 1 y 2${integrar ? ' con liquidación IRE' : ''}`, contribuyente, varios ? `${anios[anios.length - 1]} a ${anios[0]}` : String(ejercicio))
  const datos = { nombre, mapa: L.mapa, ejercicios: L.ejercicios, filasBalance: balance, filasResultados: resultados, contribuyente, firmantes: F.firmantes, liquidacion: integrar ? Q.liq : null }

  return (
    <div className="q-sheet q-sheet--wide ct-sheet bal-liso">
      <PageHead
        title="Balance Anexos 1 y 2"
        lede={varios
          ? `Anexo Nº 1 (Balance General) y Anexo Nº 2 (Estado de Resultados) de la RG 49/14, de los ejercicios ${anios[anios.length - 1]} a ${anios[0]}, cada uno armado con los comprobantes y asientos de ese año.`
          : `Anexo Nº 1 (Balance General) y Anexo Nº 2 (Estado de Resultados) de la RG 49/14 del ejercicio ${ejercicio}, comparados con ${ejercicio - 1}. Cada cuenta de tu plan va debajo del rubro que le corresponde.`}
        equation={[{ v: 'A' }, { op: '=' }, { v: 'P' }, { op: '+' }, { v: 'PN' }]}
        caption="ecuación patrimonial"
        status={L.comprobantes.status} />

      <DatosFirma contribuyente={contribuyente} {...F} />

      {act.vacio && !(varios && conDatos.length) ? (
        <Vacio titulo="Todavía no hay saldos">Cargá comprobantes o asientos del ejercicio {ejercicio} y los anexos se arman solos.</Vacio>
      ) : (
        <>
          <Figures items={[
            { label: `Activo ${ejercicio}`, value: gs(act.tot.get('01')) },
            { label: `Pasivo ${ejercicio}`, value: gs(act.tot.get('02')) },
            { label: `Patrimonio neto ${ejercicio}`, value: gs(act.tot.get('03')) },
            { label: 'A = P + PN', value: dif ? `Dif. ${gs(dif)}` : 'Cuadra', tone: dif ? 'err' : 'ok' }
          ]} />
          <div className="ct-toolbar">
            <label className="ct-periodo">
              <span className="q-label">Comparativo</span>
              <select className="q-input ct-select" value={cantidad} onChange={(e) => setCantidad(Number(e.target.value))}>
                <option value={2}>2 ejercicios ({ejercicio - 1} y {ejercicio})</option>
                {Array.from({ length: ANIOS_MAX - 4 }, (_, i) => i + 5).map((n) => <option key={n} value={n}>{n} años ({ejercicio - n + 1} a {ejercicio})</option>)}
              </select>
            </label>
            {!varios && !act.cerrado && <p className="bal-aviso" role="note">Falta el cierre para el ejercicio ({ejercicio}).</p>}
            {varios && <p className="ct-hint">Con datos: {conDatos.length ? conDatos.slice().reverse().join(', ') : 'ningún ejercicio'}.</p>}
            <label className="bal-check">
              <input type="checkbox" checked={integrar} onChange={(e) => alternarIntegrar(e.target.checked)} />
              <span>Integrar cálculo de liquidación</span>
            </label>
            <div className="ct-toolbar__end">
              <AccionesInforme disabled={integrar && !Q.liq} onPdf={() => pdfAnexos12(datos)} onExcel={() => excelAnexos(datos)} onImprimir={() => window.print()} />
            </div>
          </div>
          <TablaAnexo titulo="Anexo Nº 1 · Balance General" filas={balance} anios={anios} />
          <TablaAnexo titulo="Anexo Nº 2 · Estado de Resultados" filas={resultados} anios={anios} />
          {integrar && <LiquidacionIre Q={Q} anio={ejercicio} contribuyente={contribuyente} />}
        </>
      )}
    </div>
  )
}

/* ── Balance RG 49/14 completo (Anexos 1 a 6) ───────────────── */

const ANEXOS = [
  { n: 1, titulo: 'Balance General' },
  { n: 2, titulo: 'Estado de Resultados' },
  { n: 3, titulo: 'Flujo de Efectivo' },
  { n: 4, titulo: 'Cambios del Patrimonio Neto' },
  { n: 5, titulo: 'Notas' },
  { n: 6, titulo: 'Revalúo y Depreciación' }
]

const CLASE_FILA = { grupo: 'bal-fila--grupo', subtotal: 'is-negrita bal-fila--sub', saldo: 'is-negrita bal-fila--grupo', total: 'ct-total' }

function TablaFilas({ titulo, cabecera, filas, celdas, supra }) {
  return (
    <div className="q-card ct-card">
      <h3 className="inf-card__titulo">{titulo}</h3>
      <div className="ct-tabla-wrap">
        <table className="q-table ct-tabla bal-anexo">
          <thead>
            {supra && <tr>{supra.map((g, i) => <th key={i} colSpan={g.span} className="ct-centro">{g.t}</th>)}</tr>}
            <tr>{cabecera.map((c, i) => <th key={i} className={c.der ? 'ct-der' : ''}>{c.t}</th>)}</tr>
          </thead>
          <tbody>
            {filas.map((f, i) => (f.tipo === 'grupo'
              ? <tr key={i} className="bal-fila--grupo"><td colSpan={cabecera.length}>{f.texto}</td></tr>
              : <tr key={i} className={CLASE_FILA[f.tipo] || ''}>{celdas(f)}</tr>))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

const tdMonto = (v, k) => <td key={k} className={`ct-num ${neg(v)}`}>{Math.round(v || 0) ? gs(v) : '—'}</td>

export function BalanceRG49Completo() {
  const { ejercicio, contribuyente, comprobantes, plan, activos } = useContable()
  const anios = useMemo(() => [ejercicio, ejercicio - 1], [ejercicio])
  const L = useBalances(anios)
  const F = useFirmantes(contribuyente)
  const [ver, setVer] = useState(1)
  useImpresionHorizontal(ver === 6)
  const balance = useMemo(() => filasRG49(L.mapa, L.ejercicios, 'balance'), [L.mapa, L.ejercicios])
  const resultados = useMemo(() => filasRG49(L.mapa, L.ejercicios, 'resultados'), [L.mapa, L.ejercicios])
  const anexo3 = useMemo(() => filasAnexo3(comprobantes.items, plan, ejercicio), [comprobantes.items, plan, ejercicio])
  const anexo4 = useMemo(() => filasAnexo4(L.mapa, L.ejercicios), [L.mapa, L.ejercicios])
  const firmasClave = JSON.stringify(F.firmantes)
  const anexo5 = useMemo(() => bloquesAnexo5({ mapa: L.mapa, ejercicios: L.ejercicios, contribuyente, firmantes: F.firmantes }),
      [L.mapa, L.ejercicios, contribuyente, firmasClave]) // eslint-disable-line react-hooks/exhaustive-deps
  const anexo6 = useMemo(() => filasAnexo6(activos?.items || [], ejercicio), [activos?.items, ejercicio])
  const act = L.ejercicios[0]
  const dif = Math.round((act.tot.get('01') || 0) - (act.tot.get('02') || 0) - (act.tot.get('03') || 0))
  const datos = {
    nombre: nombreReporte('Balance', 'RG 49-14 Completo Anexos 1 a 6', contribuyente, String(ejercicio)),
    mapa: L.mapa, ejercicios: L.ejercicios, filasBalance: balance, filasResultados: resultados,
    anexo3, anexo4, anexo5, anexo6, contribuyente, firmantes: F.firmantes
  }

  return (
    <div className="q-sheet q-sheet--wide ct-sheet bal-liso">
      <PageHead
        title="Balance RG 49/14 completo"
        lede={`Los seis anexos de la RG 49/14 del ejercicio ${ejercicio}, comparados con ${ejercicio - 1}: Balance General, Estado de Resultados, Flujo de Efectivo, Cambios del Patrimonio Neto, Notas y Cuadro de Revalúo. Un PDF y un Excel con todo, en el formato del modelo.`}
        equation={[{ v: 'A' }, { op: '=' }, { v: 'P' }, { op: '+' }, { v: 'PN' }]}
        caption="ecuación patrimonial"
        status={L.comprobantes.status} />

      <DatosFirma contribuyente={contribuyente} {...F} campos={CAMPOS_FIRMA.map(([k]) => k)} />

      {act.vacio ? (
        <Vacio titulo="Todavía no hay saldos">Cargá comprobantes o asientos del ejercicio {ejercicio} y los anexos se arman solos.</Vacio>
      ) : (
        <>
          <Figures items={[
            { label: `Activo ${ejercicio}`, value: gs(act.tot.get('01')) },
            { label: `Patrimonio neto ${ejercicio}`, value: gs(act.tot.get('03')) },
            { label: 'Resultado del ejercicio', value: gs(act.tot.get('20')), tone: (act.tot.get('20') || 0) < 0 ? 'err' : 'ok' },
            { label: 'A = P + PN', value: dif ? `Dif. ${gs(dif)}` : 'Cuadra', tone: dif ? 'err' : 'ok' }
          ]} />
          <div className="ct-toolbar">
            {!act.cerrado && <p className="bal-aviso" role="note">Falta el cierre para el ejercicio ({ejercicio}).</p>}
            <div className="ct-toolbar__end">
              <AccionesInforme
                pdfLabel="PDF · Anexos 1 a 6"
                onPdf={() => pdfBalanceCompleto(datos)}
                onExcel={() => excelBalanceCompleto(datos)}
                onWord={() => descargarWordAnexo5(anexo5)}
                onImprimir={() => window.print()} />
            </div>
          </div>
          <nav className="bal-tabs" aria-label="Anexos">
            {ANEXOS.map((a) => (
              <button key={a.n} type="button" className={`bal-tab ${ver === a.n ? 'is-activo' : ''}`} aria-pressed={ver === a.n} onClick={() => setVer(a.n)}>
                <span className="bal-tab__n">Anexo {a.n}</span>
                <span className="bal-tab__t">{a.titulo}</span>
              </button>
            ))}
          </nav>
          {ver === 1 && <TablaAnexo titulo="Anexo Nº 1 · Balance General" filas={balance} anios={anios} />}
          {ver === 2 && <TablaAnexo titulo="Anexo Nº 2 · Estado de Resultados" filas={resultados} anios={anios} />}
          {ver === 3 && (
            <TablaFilas titulo="Anexo Nº 3 · Estado de Flujo de Efectivo" filas={anexo3.filas}
              cabecera={[{ t: 'Concepto' }, ...anios.map((a) => ({ t: a, der: true }))]}
              celdas={(f) => [<td key="t" className={f.tipo === 'linea' ? 'bal-sangria' : ''}>{f.texto}</td>, ...f.valores.map(tdMonto)]} />
          )}
          {ver === 4 && (
            <TablaFilas titulo="Anexo Nº 4 · Estado de Cambios del Patrimonio Neto" filas={anexo4.filas}
              supra={[{ t: '', span: 1 }, { t: 'Capital', span: 1 }, { t: 'Reservas', span: 3 }, { t: 'Resultados', span: 2 }, { t: 'Patrimonio neto', span: 1 }]}
              cabecera={[{ t: 'Cuentas' }, ...COLUMNAS_ANEXO4.map((c) => ({ t: c.t, der: true }))]}
              celdas={(f) => [<td key="t" className={f.tipo === 'linea' ? 'bal-sangria' : ''}>{f.texto}</td>, ...COLUMNAS_ANEXO4.map((c) => tdMonto(f.valores[c.id], c.id))]} />
          )}
          {ver === 5 && (
            <div className="q-card ct-card bal-doc__marco">
              <VistaBloques bloques={anexo5.bloques} />
            </div>
          )}
          {ver === 6 && (anexo6.hay ? (
            <TablaFilas titulo={`Anexo Nº 6 · Cuadro de Revalúo y Depreciación · ${ejercicio}`} filas={[...anexo6.filas, { ...anexo6.total, tipo: 'total' }]}
              cabecera={COLUMNAS_ANEXO6.map((c) => ({ t: c.t, der: c.monto || c.der }))}
              celdas={(f) => COLUMNAS_ANEXO6.map((c) => (c.monto ? tdMonto(f[c.k], c.k) : <td key={c.k} className={c.der ? 'ct-num' : ''}>{f[c.k]}</td>))} />
          ) : (
            <Vacio titulo="Sin bienes del activo fijo">Cargá los bienes en Catastros › Bienes del activo fijo y el cuadro de revalúo se arma solo. El anexo sale igual, con la grilla vacía.</Vacio>
          ))}
          {ver === 3 && !anexo3.hay && <p className="ct-hint">Sin movimientos de caja o bancos en {ejercicio - 1} y {ejercicio}.</p>}
        </>
      )}
    </div>
  )
}

/* ── Anexo 5: notas a los estados contables ─────────────────── */

function VistaBloques({ bloques }) {
  return (
    <article className="bal-doc">
      {bloques.map((x, i) => {
        switch (x.t) {
          case 'h1': return <h2 key={i} className="bal-doc__h1">{x.text}</h2>
          case 'h2': return <h3 key={i} className="bal-doc__h2">{x.text}</h3>
          case 'h3': return <h4 key={i} className="bal-doc__h3">{x.text}</h4>
          case 'p': return <p key={i} className={`bal-doc__p is-${x.align || 'left'} ${x.bold ? 'is-negrita' : ''}`} style={x.size ? { fontSize: `${x.size + 3}px` } : undefined}>{x.text}</p>
          case 'espacio': return <div key={i} className="bal-doc__esp" />
          case 'salto': return <hr key={i} className="bal-doc__salto" />
          case 'kv': return (
            <table key={i} className="bal-doc__tabla bal-doc__kv"><tbody>
              {x.filas.map(([k, v]) => <tr key={k}><th scope="row">{k}</th><td>{v}</td></tr>)}
            </tbody></table>
          )
          case 'tabla': return (
            <table key={i} className="bal-doc__tabla">
              {x.cabecera && <thead><tr>{x.cabecera.map((c, k) => <th key={k} className={x.cols[k].der ? 'ct-der' : ''}>{c}</th>)}</tr></thead>}
              <tbody>{x.filas.map((f, k) => <tr key={k} className={f.negrita ? 'is-negrita' : ''}>{f.celdas.map((c, j) => <td key={j} className={x.cols[j].der ? 'ct-num' : ''}>{c}</td>)}</tr>)}</tbody>
            </table>
          )
          case 'firma': return <div key={i} className="bal-doc__firma">{x.lineas.map((l, k) => <p key={k} className={k === 0 ? 'is-negrita' : ''}>{l || ' '}</p>)}</div>
          default: return null
        }
      })}
    </article>
  )
}

export function Anexo5Notas() {
  const { ejercicio, contribuyente } = useContable()
  const anios = useMemo(() => [ejercicio, ejercicio - 1], [ejercicio])
  const L = useBalances(anios)
  const F = useFirmantes(contribuyente)
  const anexo = useMemo(() => bloquesAnexo5({ mapa: L.mapa, ejercicios: L.ejercicios, contribuyente, firmantes: F.firmantes }),
      [L.mapa, L.ejercicios, contribuyente, JSON.stringify(F.firmantes)])
  const act = L.ejercicios[0]

  return (
    <div className="q-sheet q-sheet--wide ct-sheet bal-liso">
      <PageHead
        title="Anexo 5 · Notas a los estados contables"
        lede={`Notas a los estados financieros del ejercicio ${ejercicio} según la RG 49/14 y la RG DNIT 49/2026: datos de la entidad, políticas contables, composición comparativa de cada rubro, base fiscal del IRE y movimiento del patrimonio neto. Los importes salen de los libros.`}
        status={L.comprobantes.status} />
      <DatosFirma contribuyente={contribuyente} {...F} campos={CAMPOS_FIRMA.map(([k]) => k)} />
      {act.vacio ? (
        <Vacio titulo="Todavía no hay saldos">Cargá comprobantes o asientos del ejercicio {ejercicio} y las notas se completan solas.</Vacio>
      ) : (
        <>
          <div className="ct-toolbar">
            <p className="ct-hint">Documento {anexo.documento}</p>
            <div className="ct-toolbar__end">
              <AccionesInforme onPdf={() => descargarPdfAnexo5(anexo)} onWord={() => descargarWordAnexo5(anexo)} />
            </div>
          </div>
          <div className="q-card ct-card bal-doc__marco">
            <VistaBloques bloques={anexo.bloques} />
          </div>
        </>
      )}
    </div>
  )
}
