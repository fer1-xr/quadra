import React, { useMemo } from 'react'
import { useContable } from './ContableContext'
import Reporte from './Reporte'
import GraficoLineas from './GraficoLineas'
import { gs, MESES } from '../../services/contabilidad'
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
