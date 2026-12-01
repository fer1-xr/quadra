/**
 * QUADRA · Flujo de caja proyectado
 * Las ventas se cobran en tres partes (contado, al mes, a los dos meses) y cada mes arrastra
 * el saldo del anterior. Los escenarios mueven las ventas; los egresos variables las siguen.
 */

const n0 = (v) => Math.round(Number(v) || 0)
const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'dic']

/** filas que se cargan mes a mes */
export const FILAS_FLUJO = [
  { id: 'ventas', label: 'Ventas', grupo: 'ventas' },
  { id: 'otros', label: 'Otros ingresos', grupo: 'ingreso' },
  { id: 'gastos', label: 'Gastos fijos', grupo: 'egreso' },
  { id: 'salarios', label: 'Salarios e IPS', grupo: 'egreso' },
  { id: 'impuestos', label: 'Impuestos', grupo: 'egreso' },
  { id: 'inversiones', label: 'Inversiones', grupo: 'egreso' },
  { id: 'prestamos', label: 'Préstamos recibidos', grupo: 'ingreso' },
  { id: 'cuotas', label: 'Cuotas de préstamos', grupo: 'egreso' }
]

export const ESCENARIOS = [
  { id: 'pesimista', label: 'Pesimista', signo: -1 },
  { id: 'base', label: 'Base', signo: 0 },
  { id: 'optimista', label: 'Optimista', signo: 1 }
]

export const flujoVacio = (inicio, meses = 6) => ({
  inicio,
  meses,
  saldoInicial: 0,
  minimo: 0,
  contado: 60,
  mes1: 30,
  mes2: 10,
  ventasMes1: 0,
  ventasMes2: 0,
  variable: 0,
  variacion: 20,
  filas: Object.fromEntries(FILAS_FLUJO.map((f) => [f.id, Array(12).fill(0)]))
})

/** 'AAAA-MM' más n meses, con su rótulo */
export const mesMas = (inicio, n) => {
  const [y, m] = String(inicio).split('-').map(Number)
  const t = y * 12 + (m - 1) + n
  return { mes: `${Math.floor(t / 12)}-${String((t % 12) + 1).padStart(2, '0')}`, rotulo: `${MESES[t % 12]} ${String(Math.floor(t / 12)).slice(2)}` }
}

/** proyección de un escenario: { filas: [{ rotulo, cobranzas, ingresos, egresos, neto, saldo, falta }], saldoFinal, peor, mayorFalta } */
export const proyectarFlujo = (f, escenario = 'base') => {
  const k = 1 + ((ESCENARIOS.find((e) => e.id === escenario)?.signo || 0) * (Number(f.variacion) || 0)) / 100
  const venta = (i) => (i === -1 ? n0(f.ventasMes1) : i === -2 ? n0(f.ventasMes2) : n0(f.filas.ventas[i]) * k)
  const filas = []
  let saldo = n0(f.saldoInicial)
  for (let i = 0; i < f.meses; i++) {
    const cobranzas = n0((venta(i) * f.contado + venta(i - 1) * f.mes1 + venta(i - 2) * f.mes2) / 100)
    const suma = (grupo) => FILAS_FLUJO.filter((x) => x.grupo === grupo).reduce((t, x) => t + n0(f.filas[x.id][i]), 0)
    const variables = n0((venta(i) * (Number(f.variable) || 0)) / 100)
    const ingresos = cobranzas + suma('ingreso')
    const egresos = variables + suma('egreso')
    const inicial = saldo
    saldo = inicial + ingresos - egresos
    filas.push({ ...mesMas(f.inicio, i), inicial, ventas: n0(venta(i)), cobranzas, ingresos, variables, egresos, neto: ingresos - egresos, saldo, falta: Math.max(n0(f.minimo) - saldo, 0) })
  }
  // lo vendido que se cobra después del período
  const porCobrar = n0((venta(f.meses - 1) * (Number(f.mes1) + Number(f.mes2)) + venta(f.meses - 2) * f.mes2) / 100)
  const peor = filas.reduce((a, x) => (!a || x.saldo < a.saldo ? x : a), null)
  return { filas, saldoFinal: saldo, peor, mayorFalta: Math.max(0, ...filas.map((x) => x.falta)), porCobrar }
}

/** flujo guardado con la versión anterior (un solo período) */
export const flujoDesde = (d, inicio) => {
  if (d?.filas?.ventas) return d
  const f = { ...flujoVacio(inicio, 1), contado: 100, mes1: 0, mes2: 0, saldoInicial: n0(d?.saldoInicial) }
  f.filas.ventas[0] = n0(d?.ingresos)
  f.filas.gastos[0] = n0(d?.egresos)
  f.filas.inversiones[0] = n0(d?.inversiones)
  f.filas.prestamos[0] = n0(d?.financiamientos)
  return f
}
