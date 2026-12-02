import React, { useMemo, useState } from 'react'
import { useContable } from './ContableContext'
import Reporte, { Selector } from './Reporte'
import GraficoLineas from './GraficoLineas'
import { gs, MESES, fechaCorta } from '../../services/contabilidad'
import { flujoNic7, filasNic7, POLITICAS_INTERES } from '../../services/flujoNic7'
import { FLUJOS, GRUPOS_FLUJO, flujoEfectivo } from '../../services/destinosCuenta'
import { basesFinancieras, filasIndices, serieMensual, equilibrio, formatoIndice } from '../../services/indicadores'

const MESES_CORTOS = MESES.map((m) => m.slice(0, 3))
// los mismos tonos que los demás reportes de ventas y gastos
const VERDE = '#0e8a63'
const AZUL = '#2f6fed'
const pie = (c, extra) => [`${c.razonSocial} · RUC ${c.ruc}`, extra]
const suma = (xs) => xs.reduce((t, v) => t + v, 0)
const hastaConDatos = (valores, ult) => valores.map((v, i) => (i <= ult ? v : null))
/** último mes con movimiento: los que faltan del año no se dibujan en cero */
const ultimoMes = (...series) => Math.max(-1, ...series.map((s) => s.reduce((u, v, i) => (v ? i : u), -1)))

const conGrupos = (filas, campo) => {
  const out = []
  let g = null
  filas.forEach((f) => {
    if (f[campo] !== g) { g = f[campo]; out.push({ _tipo: 'grupo', _rotulo: g }) }
    out.push(f)
  })
  return out
}

/* ── índices ────────────────────────────────────────────────── */

const TITULOS = {
  rentabilidad: 'Índices de rentabilidad',
  liquidez: 'Liquidez y endeudamiento',
  actividad: 'Actividad y ciclo de efectivo'
}

export function IndicesFinancieros({ tipo }) {
  const { comprobantes, contribuyente, ejercicio } = useContable()
  const a = useMemo(() => basesFinancieras(comprobantes.items, ejercicio), [comprobantes.items, ejercicio])
  const p = useMemo(() => basesFinancieras(comprobantes.items, ejercicio - 1), [comprobantes.items, ejercicio])
  const filas = filasIndices(tipo, a, p)
  const valor = (n) => filas.find((f) => f.nombre === n)?.actual || '—'
  const s = a.serie
  const ult = ultimoMes(s.ventas, s.costos, s.gastos)
  const figuras = {
    rentabilidad: [{ label: 'Ventas netas', value: gs(a.ventas) }, { label: 'Margen bruto', value: valor('Margen bruto') }, { label: 'Margen neto', value: valor('Margen neto'), tone: a.neta < 0 ? 'err' : 'ok' }, { label: 'Resultado', value: gs(a.neta), tone: a.neta < 0 ? 'err' : 'ok' }],
    liquidez: [{ label: 'Activo corriente', value: gs(a.activoCte) }, { label: 'Pasivo corriente', value: gs(a.pasivoCte) }, { label: 'Razón corriente', value: valor('Razón corriente') }, { label: 'Endeudamiento', value: valor('Endeudamiento') }],
    actividad: [{ label: 'Ventas a crédito', value: gs(a.ventasCredito) }, { label: 'Compras a crédito', value: gs(a.comprasCredito) }, { label: 'Días de cobro', value: valor('Días de cobro') }, { label: 'Días de pago', value: valor('Días de pago') }]
  }[tipo]

  return (
    <Reporte
      titulo={TITULOS[tipo]}
      status={comprobantes.status}
      figuras={figuras}
      cols={[
        { k: 'nombre', t: 'Índice', w: 1.5 },
        { k: 'formula', t: 'Cómo se calcula', w: 2.2, ancho: true },
        { k: 'actual', t: String(ejercicio), w: 0.9, der: true },
        { k: 'anterior', t: String(ejercicio - 1), w: 0.9, der: true },
        { k: 'lectura', t: 'Qué dice', w: 2.6, ancho: true }
      ]}
      filas={a.vacio ? [] : conGrupos(filas, 'grupo')}
      lineas={pie(contribuyente, `Ejercicio ${ejercicio} comparado con ${ejercicio - 1}`)}
      nombreArchivo={`${TITULOS[tipo]} ${contribuyente.ruc || ''} ${ejercicio}`}
      vacio={{ titulo: 'Todavía no hay datos', texto: `Cargá ventas, compras o asientos del ejercicio ${ejercicio} y los índices se calculan solos.` }}
      aviso={!a.vacio && tipo !== 'rentabilidad' && !a.apertura ? `No hay asiento de apertura ${ejercicio}: los saldos de activo, pasivo y patrimonio son solo los movimientos de este año.` : ''}
      despues={!a.vacio && tipo === 'rentabilidad' && ult >= 0 ? (
        <section className="q-card ct-card rp-fin">
          <GraficoLineas titulo={`Ventas y egresos por mes · ${ejercicio}`} etiquetas={MESES_CORTOS} series={[
            { nombre: 'Ventas', color: VERDE, valores: hastaConDatos(s.ventas, ult) },
            { nombre: 'Costos y gastos', color: AZUL, valores: hastaConDatos(s.costos.map((v, i) => v + s.gastos[i]), ult) }
          ]} alto={220} />
        </section>
      ) : null}
    />
  )
}

/* ── punto de equilibrio ────────────────────────────────────── */

export function PuntoEquilibrio() {
  const { comprobantes, contribuyente, ejercicio } = useContable()
  const s = useMemo(() => serieMensual(comprobantes.items, ejercicio), [comprobantes.items, ejercicio])
  const e = equilibrio(s)
  const ult = ultimoMes(s.ventas, s.variables, s.fijos)
  const meses = MESES.map((m, i) => ({ id: m, mes: m, ventas: s.ventas[i], variables: s.variables[i], fijos: s.fijos[i], resultado: s.ventas[i] - s.variables[i] - s.fijos[i] }))
    .map((f) => ({ ...f, punto: f.ventas > 0 && f.variables < f.ventas ? Math.round(f.fijos / (1 - f.variables / f.ventas)) : '' }))
    .filter((f) => f.ventas || f.variables || f.fijos)
  return (
    <Reporte
      titulo="Punto de equilibrio"
      status={comprobantes.status}
      figuras={[
        { label: 'Ventas netas', value: gs(e.ventas) },
        { label: 'Costos fijos', value: gs(e.fijos) },
        { label: 'Margen de contribución', value: formatoIndice(e.ventas > 0 ? e.margen : null, 'pct') },
        { label: 'Punto de equilibrio', value: e.punto == null ? '—' : gs(e.punto), tone: e.punto == null ? undefined : e.ventas >= e.punto ? 'ok' : 'err' },
        { label: 'Margen de seguridad', value: formatoIndice(e.seguridad, 'pct'), tone: e.seguridad == null ? undefined : e.seguridad >= 0 ? 'ok' : 'err' }
      ]}
      cols={[
        { k: 'mes', t: 'Mes' },
        { k: 'ventas', t: 'Ventas netas', monto: true },
        { k: 'variables', t: 'Costos variables', monto: true },
        { k: 'fijos', t: 'Costos fijos', monto: true },
        { k: 'punto', t: 'Equilibrio del mes', monto: true },
        { k: 'resultado', t: 'Resultado', monto: true }
      ]}
      filas={meses}
      total={meses.length ? { mes: 'Total', ventas: e.ventas, variables: e.variables, fijos: e.fijos, punto: e.punto == null ? '' : Math.round(e.punto), resultado: e.utilidad } : null}
      lineas={pie(contribuyente, `Ejercicio ${ejercicio}`)}
      nombreArchivo={`Punto de equilibrio ${contribuyente.ruc || ''} ${ejercicio}`}
      vacio={{ titulo: 'Todavía no hay datos', texto: `Cargá ventas y compras del ejercicio ${ejercicio}.` }}
      aviso={meses.length && e.punto == null ? 'Los costos variables son iguales o mayores que las ventas: con este margen no hay punto de equilibrio.' : ''}
      despues={meses.length ? (
        <section className="q-card ct-card rp-fin">
          <p className="ct-hint">Variables: costo de ventas, comisiones sobre ventas y fletes. Fijos: los demás gastos, sin el impuesto a la renta.</p>
          <GraficoLineas titulo={`Ventas y costos totales por mes · ${ejercicio}`} etiquetas={MESES_CORTOS} series={[
            { nombre: 'Ventas', color: VERDE, valores: hastaConDatos(s.ventas, ult) },
            { nombre: 'Costos totales', color: AZUL, valores: hastaConDatos(s.variables.map((v, i) => v + s.fijos[i]), ult) }
          ]} alto={220} />
        </section>
      ) : null}
    />
  )
}

/* ── estado de flujo de efectivo (Anexo 3) ──────────────────── */

export function FlujoEfectivo() {
  const { comprobantes, contribuyente, plan, ejercicio, ir } = useContable()
  const a = useMemo(() => flujoEfectivo(comprobantes.items, plan, ejercicio), [comprobantes.items, plan, ejercicio])
  const p = useMemo(() => flujoEfectivo(comprobantes.items, plan, ejercicio - 1), [comprobantes.items, plan, ejercicio])
  const NETO = { operativas: 'Efectivo neto por actividades operativas', inversion: 'Efectivo neto por actividades de inversión', financiamiento: 'Efectivo neto por actividades de financiamiento' }
  const filas = []
  GRUPOS_FLUJO.filter((g) => g.id !== 'cambio').forEach((g) => {
    filas.push({ _tipo: 'grupo', _rotulo: `Flujo de efectivo por ${g.label.toLowerCase()}` })
    FLUJOS.filter((f) => f.grupo === g.id).forEach((f) => filas.push({ id: f.id, concepto: f.label, actual: a.lineas[f.id], anterior: p.lineas[f.id] }))
    filas.push({ _tipo: 'subtotal', concepto: NETO[g.id], actual: a.grupos[g.id], anterior: p.grupos[g.id] })
  })
  filas.push(
    { id: 'cambio', concepto: 'Efecto de las ganancias o pérdidas por diferencias de tipo de cambio', actual: a.grupos.cambio, anterior: p.grupos.cambio },
    { _tipo: 'subtotal', concepto: 'Aumento / disminución neto de efectivo y equivalentes', actual: a.neto, anterior: p.neto },
    { id: 'ini', concepto: 'Efectivo y equivalentes al comienzo del período', actual: a.inicial, anterior: p.inicial }
  )
  const hay = suma(Object.values(a.lineas).map(Math.abs)) + suma(Object.values(p.lineas).map(Math.abs)) + Math.abs(a.inicial)
  return (
    <Reporte
      titulo="Estado de flujo de efectivo"
      status={comprobantes.status}
      figuras={[
        { label: 'Operativas', value: gs(a.grupos.operativas) },
        { label: 'Inversión', value: gs(a.grupos.inversion) },
        { label: 'Financiamiento', value: gs(a.grupos.financiamiento) },
        { label: 'Efectivo al cierre', value: gs(a.final), tone: a.final < 0 ? 'err' : 'ok' }
      ]}
      cols={[{ k: 'concepto', t: 'Concepto', w: 4 }, { k: 'actual', t: String(ejercicio), monto: true }, { k: 'anterior', t: String(ejercicio - 1), monto: true }]}
      filas={hay ? filas : []}
      total={{ concepto: 'Efectivo y equivalentes al cierre del período', actual: a.final, anterior: p.final }}
      lineas={pie(contribuyente, `Anexo 3 · Ejercicio ${ejercicio} comparado con ${ejercicio - 1} · en guaraníes`)}
      nombreArchivo={`Flujo de efectivo ${contribuyente.ruc || ''} ${ejercicio}`}
      orientacion="portrait"
      vacio={{ titulo: 'Sin movimientos de efectivo', texto: 'Cargá ventas y compras al contado, recibos o asientos que muevan caja o bancos.' }}
      despues={hay ? <p className="ct-hint">Cada cuenta va a la línea configurada en <button type="button" className="ct-link" onClick={() => ir('ct-plan')}>Plan de cuentas</button>.</p> : null}
    />
  )
}

/* ── estado de flujos de efectivo NIC 7 / NIIF para las PYMES ── */

function Nota({ titulo, norma, cols, filas, total }) {
  if (!filas.length) return null
  return (
    <section className="q-card ct-card rp-fin">
      <p className="ct-sub"><strong>{titulo}</strong> · {norma}</p>
      <div className="ct-tabla-wrap">
        <table className="q-table ct-tabla rp-tabla">
          <thead><tr>{cols.map((c) => <th key={c.k} className={c.monto ? 'ct-der' : ''}>{c.t}</th>)}</tr></thead>
          <tbody>{filas.map((f, i) => <tr key={i}>{cols.map((c) => <td key={c.k} className={c.monto ? `ct-num ${f[c.k] < 0 ? 'is-neg' : ''}` : ''}>{c.monto ? gs(f[c.k]) : f[c.k]}</td>)}</tr>)}</tbody>
          {total && <tfoot><tr className="ct-total">{cols.map((c) => <td key={c.k} className={c.monto ? 'ct-num' : ''}>{c.monto ? gs(total[c.k]) : total[c.k]}</td>)}</tr></tfoot>}
        </table>
      </div>
    </section>
  )
}

export function FlujoEfectivoNic7() {
  const { comprobantes, contribuyente, plan, ejercicio, ir } = useContable()
  const [metodo, setMetodo] = useState('directo')
  const [intereses, setIntereses] = useState('separado')
  const a = useMemo(() => flujoNic7(comprobantes.items, plan, ejercicio, { intereses }), [comprobantes.items, plan, ejercicio, intereses])
  const p = useMemo(() => flujoNic7(comprobantes.items, plan, ejercicio - 1, { intereses }), [comprobantes.items, plan, ejercicio, intereses])
  const filas = filasNic7(a, p, metodo)
  const hay = !(a.vacio && p.vacio)
  const { componentes, pasivosFin, sinEfectivo } = a.notas

  const colsComp = [{ k: 'nombre', t: 'Cuenta' }, { k: 'final', t: `Al cierre ${ejercicio}`, monto: true }, { k: 'inicial', t: 'Al inicio', monto: true }]
  const colsPas = [{ k: 'nombre', t: 'Pasivo' }, { k: 'inicial', t: 'Saldo inicial', monto: true }, { k: 'flujos', t: 'Flujos de efectivo', monto: true }, { k: 'sinEfectivo', t: 'Cambios sin efectivo', monto: true }, { k: 'final', t: 'Saldo final', monto: true }]
  const colsSin = [{ k: 'fecha', t: 'Fecha' }, { k: 'concepto', t: 'Operación' }, { k: 'importe', t: 'Importe', monto: true }]
  const sumaCol = (xs, k) => suma(xs.map((x) => x[k]))
  const totComp = componentes.length ? { nombre: 'Efectivo y equivalentes', final: sumaCol(componentes, 'final'), inicial: sumaCol(componentes, 'inicial') } : null
  const totPas = pasivosFin.length ? { nombre: 'Total', ...Object.fromEntries(['inicial', 'flujos', 'sinEfectivo', 'final'].map((k) => [k, sumaCol(pasivosFin, k)])) } : null
  const sinFilas = sinEfectivo.map((x) => ({ ...x, fecha: fechaCorta(x.fecha) }))
  const aExcel = (cols, xs, tot) => [cols.map((c) => c.t), ...xs.map((x) => cols.map((c) => x[c.k] ?? '')), ...(tot ? [cols.map((c) => tot[c.k] ?? '')] : [])]

  const aviso = metodo === 'indirecto' && a.indirecto.otrosAjustes
    ? `«Otras partidas sin movimiento de efectivo» (${gs(a.indirecto.otrosAjustes)}) es lo que las variaciones de cuentas no explican: por ejemplo, el pago de un activo comprado a crédito en un ejercicio anterior o un recibo sin factura vinculada. El efectivo de operación es el mismo que en el método directo.`
    : !a.notas.tieneApertura && hay ? `No hay asiento de apertura ${ejercicio}: el efectivo inicial y los saldos de las notas se arman con los movimientos de años anteriores.` : ''

  return (
    <Reporte
      titulo="Estado de flujos de efectivo NIC 7"
      lede="Presentación según la NIC 7 y la Sección 7 de la NIIF para las PYMES: operación, inversión y financiación, con las notas que pide la norma."
      status={comprobantes.status}
      filtros={<>
        <Selector label="Método" value={metodo} onChange={setMetodo} opciones={[['directo', 'Directo (NIC 7 párr. 18a)'], ['indirecto', 'Indirecto (NIC 7 párr. 18b)']]} />
        <Selector label="Intereses y dividendos" value={intereses} onChange={setIntereses} opciones={POLITICAS_INTERES.map((x) => [x.id, `${x.label} · ${x.nota}`])} />
      </>}
      figuras={[
        { label: 'Operación', value: gs(a.grupos.operacion), tone: a.grupos.operacion < 0 ? 'err' : 'ok' },
        { label: 'Inversión', value: gs(a.grupos.inversion) },
        { label: 'Financiación', value: gs(a.grupos.financiacion) },
        { label: 'Efectivo al cierre', value: gs(a.final), tone: a.final < 0 ? 'err' : 'ok' }
      ]}
      cols={[{ k: 'concepto', t: 'Concepto', w: 4 }, { k: 'actual', t: String(ejercicio), monto: true }, { k: 'anterior', t: String(ejercicio - 1), monto: true }]}
      filas={hay ? filas : []}
      total={{ concepto: 'Efectivo y equivalentes al cierre del ejercicio', actual: a.final, anterior: p.final }}
      lineas={pie(contribuyente, `NIC 7 · NIIF para las PYMES Sección 7 · Ejercicio ${ejercicio} comparado con ${ejercicio - 1} · en guaraníes`)}
      nombreArchivo={`Flujos de efectivo NIC 7 ${contribuyente.ruc || ''} ${ejercicio}`}
      orientacion="portrait"
      aviso={aviso}
      vacio={{ titulo: 'Sin movimientos de efectivo', texto: 'Cargá ventas y compras al contado, recibos o asientos que muevan caja o bancos.' }}
      hojasExtra={hay ? [
        { hoja: 'Componentes del efectivo', filas: aExcel(colsComp, componentes, totComp) },
        { hoja: 'Pasivos de financiación', filas: aExcel(colsPas, pasivosFin, totPas) },
        { hoja: 'Operaciones sin efectivo', filas: aExcel(colsSin, sinFilas) }
      ] : []}
      despues={hay ? <>
        <Nota titulo="Componentes del efectivo y equivalentes" norma="NIC 7 párr. 45" cols={colsComp} filas={componentes} total={totComp} />
        <Nota titulo="Cambios en pasivos por actividades de financiación" norma="NIC 7 párr. 44A-44E" cols={colsPas} filas={pasivosFin} total={totPas} />
        <Nota titulo="Inversión y financiación sin movimiento de efectivo" norma="NIC 7 párr. 43 · no van en el estado" cols={colsSin} filas={sinFilas} />
        <p className="ct-hint">Cada cuenta va a la actividad configurada en <button type="button" className="ct-link" onClick={() => ir('ct-plan')}>Plan de cuentas</button>. El impuesto a la renta pagado va aparte en operación (párr. 35) y la política de intereses y dividendos se aplica igual a los dos ejercicios (párr. 31).</p>
      </> : null}
    />
  )
}
