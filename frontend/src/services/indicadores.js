/**
 * QUADRA · Índices financieros
 * Todo sale de los comprobantes y asientos cargados del contribuyente: ventas,
 * costos, gastos y saldos del Mayor. Alimenta los informes financieros y los
 * gráficos de Inicio.
 */
import { armarDiario, armarMayor, TIPOS, TIPOS_FISCALES, totalesDe, n0 } from './contabilidad.js'
import { saldosJerarquicos } from './informes.js'
import { enLibroIva } from './irp.js'
import { esEfectivo } from './destinosCuenta.js'

const sinCierre = (docs) => docs.filter((d) => !(d.tipo === 'asiento' && d.clase === 'cierre'))
const empieza = (cuenta, prefijos) => prefijos.some((p) => cuenta === p || cuenta.startsWith(`${p}.`))

// costos que se mueven con las ventas; el resto de los gastos se toma como fijo
export const VARIABLES = ['5.1', '5.2.01.02', '5.2.01.03']

/** movimiento de cada mes del ejercicio (12 posiciones por serie) */
export const serieMensual = (docs, anio) => {
  const cero = () => Array(12).fill(0)
  const s = { ventas: cero(), otros: cero(), costos: cero(), gastos: cero(), variables: cero(), fijos: cero(), impuesto: cero(), efectivo: cero(), debito: cero(), credito: cero() }
  armarDiario(sinCierre(docs), anio).forEach((a) => {
    const m = Number(String(a.fecha).slice(5, 7)) - 1
    if (!(m >= 0 && m < 12)) return
    const apertura = a.doc.tipo === 'asiento' && a.doc.clase === 'apertura'
    a.lineas.forEach((l) => {
      const acreedor = l.haber - l.debe
      if (empieza(l.cuenta, ['4.1'])) s.ventas[m] += acreedor
      else if (l.cuenta.startsWith('4')) s.otros[m] += acreedor
      else if (empieza(l.cuenta, ['5.5'])) s.impuesto[m] -= acreedor
      else if (l.cuenta.startsWith('5')) {
        s[empieza(l.cuenta, ['5.1']) ? 'costos' : 'gastos'][m] -= acreedor
        s[empieza(l.cuenta, VARIABLES) ? 'variables' : 'fijos'][m] -= acreedor
      } else if (esEfectivo(l.cuenta) && !apertura) s.efectivo[m] -= acreedor
    })
  })
  docs.filter((d) => TIPOS_FISCALES.includes(d.tipo) && !d.anulado && String(d.fecha || '').startsWith(`${anio}-`) && enLibroIva(d)).forEach((d) => {
    const m = Number(d.fecha.slice(5, 7)) - 1
    const x = totalesDe(d)
    s[TIPOS[d.tipo].lado === 'venta' ? 'debito' : 'credito'][m] += TIPOS[d.tipo].signo * (x.iva10 + x.iva5)
  })
  return s
}

const suma = (xs) => xs.reduce((t, v) => t + v, 0)

/** punto de equilibrio del ejercicio (o null si el margen no alcanza a cubrir costos) */
export const equilibrio = (serie) => {
  const ventas = suma(serie.ventas)
  const variables = suma(serie.variables)
  const fijos = suma(serie.fijos)
  const margen = ventas > 0 ? 1 - variables / ventas : 0
  const punto = margen > 0 ? fijos / margen : null
  return { ventas, variables, fijos, margen, punto, seguridad: punto != null && ventas > 0 ? (ventas - punto) / ventas : null, utilidad: ventas - variables - fijos }
}

const div = (a, b) => (b ? a / b : null)

/** saldos del ejercicio que usan los índices */
export const basesFinancieras = (docs, anio) => {
  const diario = armarDiario(sinCierre(docs), anio)
  const tot = saldosJerarquicos(armarMayor(diario))
  const t = (c) => tot.get(c) || 0
  const s = serieMensual(docs, anio)
  const ventas = t('4.1')
  const costos = t('5.1')
  const depreciacion = t('5.3.01.11')
  const gastosOp = t('5.2') + t('5.3')
  const operativo = ventas - costos - gastosOp
  const intereses = t('5.4.01.01')
  const impuesto = t('5.5')
  const neta = t('4') - t('5')
  // compras a crédito y ventas a crédito con IVA: es lo que queda en la cuenta corriente
  const aCredito = (lado) => suma(docs.filter((d) => TIPOS_FISCALES.includes(d.tipo) && TIPOS[d.tipo].lado === lado && !d.anulado && d.condicion === 'credito' && String(d.fecha || '').startsWith(`${anio}-`)).map((d) => TIPOS[d.tipo].signo * totalesDe(d).total))
  return {
    anio,
    vacio: !diario.length,
    apertura: diario.some((a) => a.doc.tipo === 'asiento' && a.doc.clase === 'apertura'),
    serie: s,
    ventas, costos, gastosOp, depreciacion, operativo, intereses, impuesto, neta,
    ebitda: operativo + depreciacion,
    activo: t('1'), activoCte: t('1.1'), disponible: t('1.1.01'), inventario: t('1.1.05'), deudores: t('1.1.03'),
    pasivo: t('2'), pasivoCte: t('2.1'), proveedores: t('2.1.01'), financiero: t('2.1.02') + t('2.2.01'),
    patrimonio: t('3') + neta,
    ventasCredito: aCredito('venta'), comprasCredito: aCredito('compra')
  }
}

/* ── índices ────────────────────────────────────────────────── */

export const formatoIndice = (v, tipo) => {
  if (v == null || !Number.isFinite(v)) return '—'
  if (tipo === 'gs') return `₲ ${n0(v).toLocaleString('es-PY')}`
  if (tipo === 'pct') return `${(v * 100).toLocaleString('es-PY', { maximumFractionDigits: 1 })} %`
  if (tipo === 'dias') return `${Math.round(v).toLocaleString('es-PY')} días`
  return `${v.toLocaleString('es-PY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${tipo === 'veces' ? ' veces' : ''}`
}

const pesos = (v) => v.toLocaleString('es-PY', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const cien = (v) => `${Math.round(v * 100)}`

// cada índice: nombre, fórmula, formato, cálculo y lectura en una frase
const D = 365
export const INDICES = {
  rentabilidad: [
    { g: 'Márgenes', n: 'Margen bruto', f: '(Ventas − Costo de ventas) ÷ Ventas', t: 'pct', v: (b) => div(b.ventas - b.costos, b.ventas), l: (v) => `De cada ₲ 100 vendidos quedan ₲ ${cien(v)} después del costo.` },
    { g: 'Márgenes', n: 'Margen operativo', f: 'Resultado operativo ÷ Ventas', t: 'pct', v: (b) => div(b.operativo, b.ventas), l: (v) => `De cada ₲ 100 vendidos quedan ₲ ${cien(v)} después de costos y gastos operativos.` },
    { g: 'Márgenes', n: 'Margen EBITDA', f: '(Resultado operativo + Depreciaciones) ÷ Ventas', t: 'pct', v: (b) => div(b.ebitda, b.ventas), l: () => 'Resultado de la operación sin depreciaciones.' },
    { g: 'Márgenes', n: 'Margen neto', f: 'Resultado neto ÷ Ventas', t: 'pct', v: (b) => div(b.neta, b.ventas), l: (v) => (v >= 0 ? `De cada ₲ 100 vendidos, ₲ ${cien(v)} son ganancia.` : `Por cada ₲ 100 vendidos se pierden ₲ ${cien(-v)}.`) },
    { g: 'Rendimiento', n: 'ROA · sobre el activo', f: 'Resultado neto ÷ Activo', t: 'pct', v: (b) => (b.activo > 0 ? b.neta / b.activo : null), l: (v) => `Cada ₲ 100 de activo rindieron ₲ ${cien(v)}.` },
    { g: 'Rendimiento', n: 'ROE · sobre el patrimonio', f: 'Resultado neto ÷ Patrimonio neto', t: 'pct', v: (b) => (b.patrimonio > 0 ? b.neta / b.patrimonio : null), l: (v) => `Cada ₲ 100 de los dueños rindieron ₲ ${cien(v)}.` },
    { g: 'Estructura', n: 'Peso de los gastos', f: 'Gastos operativos ÷ Ventas', t: 'pct', v: (b) => div(b.gastosOp, b.ventas), l: (v) => `Los gastos se llevan ₲ ${cien(v)} de cada ₲ 100 vendidos.` },
    { g: 'Estructura', n: 'Resultado neto', f: 'Ingresos − Costos − Gastos', t: 'gs', v: (b) => b.neta, l: (v) => (v >= 0 ? 'El ejercicio da utilidad.' : 'El ejercicio da pérdida.') }
  ],
  liquidez: [
    { g: 'Liquidez', n: 'Razón corriente', f: 'Activo corriente ÷ Pasivo corriente', t: 'num', v: (b) => (b.pasivoCte > 0 ? b.activoCte / b.pasivoCte : null), l: (v) => `Hay ₲ ${pesos(v)} a corto plazo por cada ₲ 1 que se debe pagar${v < 1 ? ': no alcanza' : ''}.` },
    { g: 'Liquidez', n: 'Prueba ácida', f: '(Activo corriente − Inventarios) ÷ Pasivo corriente', t: 'num', v: (b) => (b.pasivoCte > 0 ? (b.activoCte - b.inventario) / b.pasivoCte : null), l: (v) => `Sin vender el stock hay ₲ ${pesos(v)} por cada ₲ 1 de deuda corriente.` },
    { g: 'Liquidez', n: 'Razón de efectivo', f: 'Disponibilidades ÷ Pasivo corriente', t: 'num', v: (b) => (b.pasivoCte > 0 ? b.disponible / b.pasivoCte : null), l: (v) => `En caja y bancos hay ₲ ${pesos(v)} por cada ₲ 1 de deuda corriente.` },
    { g: 'Liquidez', n: 'Capital de trabajo', f: 'Activo corriente − Pasivo corriente', t: 'gs', v: (b) => b.activoCte - b.pasivoCte, l: (v) => (v >= 0 ? 'Queda después de cubrir lo de corto plazo.' : 'Falta para cubrir lo de corto plazo.') },
    { g: 'Endeudamiento', n: 'Endeudamiento', f: 'Pasivo ÷ Activo', t: 'pct', v: (b) => (b.activo > 0 ? b.pasivo / b.activo : null), l: (v) => `De cada ₲ 100 de activo, ₲ ${cien(v)} los financian terceros.` },
    { g: 'Endeudamiento', n: 'Apalancamiento', f: 'Pasivo ÷ Patrimonio neto', t: 'num', v: (b) => (b.patrimonio > 0 ? b.pasivo / b.patrimonio : null), l: (v) => `Se deben ₲ ${pesos(v)} por cada ₲ 1 de los dueños.` },
    { g: 'Endeudamiento', n: 'Autonomía', f: 'Patrimonio neto ÷ Activo', t: 'pct', v: (b) => (b.activo > 0 ? b.patrimonio / b.activo : null), l: (v) => `De cada ₲ 100 de activo, ₲ ${cien(v)} son propios.` },
    { g: 'Endeudamiento', n: 'Cobertura de intereses', f: 'Resultado operativo ÷ Intereses pagados', t: 'veces', v: (b) => (b.intereses > 0 ? b.operativo / b.intereses : null), l: (v) => (v >= 1 ? `La operación cubre los intereses ${pesos(v)} veces.` : 'La operación no alcanza a cubrir los intereses.') },
    { g: 'Endeudamiento', n: 'Deuda financiera ÷ EBITDA', f: 'Préstamos ÷ EBITDA', t: 'veces', v: (b) => (b.ebitda > 0 && b.financiero > 0 ? b.financiero / b.ebitda : null), l: (v) => `Harían falta ${pesos(v)} años de EBITDA para cancelar los préstamos.` }
  ],
  actividad: [
    { g: 'Rotación', n: 'Rotación de cuentas por cobrar', f: 'Ventas a crédito ÷ Créditos por ventas', t: 'veces', v: (b) => (b.deudores > 0 && b.ventasCredito > 0 ? b.ventasCredito / b.deudores : null), l: (v) => `La cartera se cobró ${pesos(v)} veces en el ejercicio.` },
    { g: 'Rotación', n: 'Rotación de proveedores', f: 'Compras a crédito ÷ Acreedores comerciales', t: 'veces', v: (b) => (b.proveedores > 0 && b.comprasCredito > 0 ? b.comprasCredito / b.proveedores : null), l: (v) => `Se pagó a proveedores ${pesos(v)} veces en el ejercicio.` },
    { g: 'Rotación', n: 'Rotación de inventarios', f: 'Costo de ventas ÷ Inventarios', t: 'veces', v: (b) => (b.inventario > 0 && b.costos > 0 ? b.costos / b.inventario : null), l: (v) => `El stock se renovó ${pesos(v)} veces.` },
    { g: 'Rotación', n: 'Rotación del activo', f: 'Ventas ÷ Activo', t: 'veces', v: (b) => (b.activo > 0 ? b.ventas / b.activo : null), l: (v) => `Cada ₲ 1 de activo generó ₲ ${pesos(v)} de ventas.` },
    { g: 'Ciclo de efectivo', n: 'Días de cobro', f: 'Créditos por ventas ÷ Ventas a crédito × 365', t: 'dias', v: (b) => (b.ventasCredito > 0 ? (Math.max(b.deudores, 0) / b.ventasCredito) * D : null), l: (v) => `Se tarda unos ${Math.round(v)} días en cobrar.` },
    { g: 'Ciclo de efectivo', n: 'Días de stock', f: 'Inventarios ÷ Costo de ventas × 365', t: 'dias', v: (b) => (b.costos > 0 && b.inventario > 0 ? (b.inventario / b.costos) * D : null), l: (v) => `La mercadería está unos ${Math.round(v)} días en depósito.` },
    { g: 'Ciclo de efectivo', n: 'Días de pago', f: 'Acreedores comerciales ÷ Compras a crédito × 365', t: 'dias', v: (b) => (b.comprasCredito > 0 ? (Math.max(b.proveedores, 0) / b.comprasCredito) * D : null), l: (v) => `Se tarda unos ${Math.round(v)} días en pagar.` },
    {
      g: 'Ciclo de efectivo', n: 'Ciclo de conversión de efectivo', f: 'Días de cobro + Días de stock − Días de pago', t: 'dias',
      v: (b) => (b.ventasCredito > 0 || b.comprasCredito > 0
        ? (b.ventasCredito > 0 ? Math.max(b.deudores, 0) / b.ventasCredito : 0) * D + (b.costos > 0 ? Math.max(b.inventario, 0) / b.costos : 0) * D - (b.comprasCredito > 0 ? Math.max(b.proveedores, 0) / b.comprasCredito : 0) * D
        : null),
      l: (v) => (v >= 0 ? `Hay que financiar unos ${Math.round(v)} días de operación.` : `Los proveedores financian unos ${Math.round(-v)} días.`)
    }
  ]
}

/** filas de un informe para dos ejercicios */
export const filasIndices = (tipo, actual, anterior) => INDICES[tipo].map((i) => {
  const a = i.v(actual)
  const p = anterior.vacio ? null : i.v(anterior)
  return { id: i.n, grupo: i.g, nombre: i.n, formula: i.f, actual: formatoIndice(a, i.t), anterior: formatoIndice(p, i.t), lectura: a == null || !Number.isFinite(a) ? 'Faltan datos para calcularlo.' : i.l(a) }
})
