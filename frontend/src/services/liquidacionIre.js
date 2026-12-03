/**
 * QUADRA · Liquidación del IRE General y destino del resultado, para integrar
 * al Balance (Anexos 1 y 2 de la RG 49/14).
 *
 * Los importes salen del Formulario 500 que arma Quadra (mismas casillas que la
 * declaración jurada), así lo que muestra el balance coincide con lo que se declara:
 *  - Resultado contable antes del impuesto: rubro 18 del Anexo 2.
 *  - Resultado fiscal: casilla 102 (utilidad) o 95 (pérdida) del F500.
 *  - Pérdida de ejercicios anteriores compensada: casilla 100. Tope: 20 % de la renta
 *    neta del ejercicio (Ley 6380/2019, art. 13; instructivo del F500, rubro 5 inc. g).
 *  - Impuesto determinado: casilla 120 (10 % de la renta neta imponible).
 *  - Saldo a pagar / a favor: casillas 123 y 115.
 * Destino del resultado: resultado contable - IRE determinado (no lo que queda por pagar:
 * los anticipos y retenciones son pagos a cuenta del mismo impuesto), menos la reserva
 * legal del 5 % hasta el 20 % del capital, y lo que queda se reparte entre los socios.
 */
import { reservaLegal } from './calculosTributarios.js'

const n0 = (v) => Math.round(Number(v) || 0)
const pos = (v) => Math.max(n0(v), 0)

/** casillas del F500 que el usuario puede corregir desde el balance */
export const CASILLAS_LIQUIDACION = [
  { casilla: 74, rotulo: 'Otros gastos no deducibles', ayuda: 'Gastos que no se deducen del IRE y no salen de una cuenta configurada en el plan.' },
  { casilla: 96, rotulo: 'Pérdida fiscal de ejercicios anteriores', ayuda: 'Saldo de la casilla 101 del F500 del año pasado.' },
  { casilla: 98, rotulo: 'Pérdida que ya pasó los 5 años', ayuda: 'Parte de la pérdida anterior que ya no se puede compensar.' },
  { casilla: 110, rotulo: 'Saldo a favor del ejercicio anterior', ayuda: 'Casilla 115 del F500 del año pasado.' },
  { casilla: 111, rotulo: 'Retenciones de renta recibidas', ayuda: 'Si queda vacío, suma los comprobantes de retención recibida del año.' },
  { casilla: 113, rotulo: 'Anticipos ingresados', ayuda: 'Anticipos del IRE pagados durante el ejercicio.' }
]

/**
 * f500: valores de calcularFormulario('ct-form-500', …) del ejercicio.
 * ej: ejercicio de ejerciciosRG49 (para los rubros 18, 19, capital y reserva legal).
 * socios: [{ nombre, porcentaje }] con porcentaje en 0..100.
 * Devuelve { liquidacion, destino, distribucion, valores, avisos }; cada fila:
 * { id, texto, ref, valor, tipo: 'linea' | 'info' | 'subtotal' | 'total' }.
 */
export const liquidacionIre = ({ f500 = {}, ej, socios = [] }) => {
  const x = (c) => n0(f500[c])
  const tot = (c) => n0(ej?.tot?.get(c))
  const contable = tot('18')
  const fiscal = x(102) - x(95)
  const ajustes = fiscal - contable
  const perdidaAnterior = x(99)
  const compensada = x(100)
  const renta = x(106)
  const impuesto = x(120)
  const favorAnterior = x(110)
  const retenciones = x(111)
  const percepciones = x(112)
  const anticipos = x(113)
  const aPagar = x(123)
  const aFavor = x(115)

  const liquidacion = [
    { id: 'contable', texto: 'Resultado contable del ejercicio antes del impuesto', ref: 'Anexo 2 · 18', valor: contable, tipo: 'linea' },
    { id: 'ajustes', texto: '(+) Gastos no deducibles y otros ajustes fiscales', ref: '', valor: ajustes, tipo: 'linea' },
    { id: 'fiscal', texto: fiscal >= 0 ? 'Resultado fiscal del ejercicio (renta neta)' : 'Resultado fiscal del ejercicio (pérdida)', ref: fiscal >= 0 ? 'F500 · 102' : 'F500 · 95', valor: fiscal, tipo: 'subtotal' },
    { id: 'perdidaAnterior', texto: 'Pérdida fiscal de ejercicios anteriores compensable (dentro de los 5 años)', ref: 'F500 · 99', valor: perdidaAnterior, tipo: 'info' },
    { id: 'compensada', texto: '(-) Pérdida fiscal compensada (hasta el 20 % de la renta neta)', ref: 'F500 · 100', valor: -compensada, tipo: 'linea' },
    { id: 'saldoPerdida', texto: 'Saldo de pérdida fiscal para el ejercicio siguiente', ref: 'F500 · 101', valor: x(101), tipo: 'info' }
  ]
  if (x(104)) liquidacion.push({ id: 'beneficios', texto: '(-) Renta neta alcanzada por beneficios especiales', ref: 'F500 · 104', valor: -x(104), tipo: 'linea' })
  liquidacion.push({ id: 'renta', texto: 'Renta neta imponible', ref: 'F500 · 106', valor: renta, tipo: 'subtotal' })
  if (x(108)) liquidacion.push({ id: 'presunta', texto: 'Renta neta presunta (30 % de los ingresos del art. 19)', ref: 'F500 · 108', valor: x(108), tipo: 'linea' })
  liquidacion.push({ id: 'impuesto', texto: 'Impuesto a la Renta Empresarial determinado (10 %)', ref: 'F500 · 120', valor: impuesto, tipo: 'subtotal' })
  if (favorAnterior) liquidacion.push({ id: 'favorAnterior', texto: '(-) Saldo a favor del ejercicio anterior', ref: 'F500 · 110', valor: -favorAnterior, tipo: 'linea' })
  liquidacion.push({ id: 'retenciones', texto: '(-) Retenciones de renta recibidas', ref: 'F500 · 111', valor: -retenciones, tipo: 'linea' })
  if (percepciones) liquidacion.push({ id: 'percepciones', texto: '(-) Percepciones', ref: 'F500 · 112', valor: -percepciones, tipo: 'linea' })
  liquidacion.push({ id: 'anticipos', texto: '(-) Anticipos ingresados', ref: 'F500 · 113', valor: -anticipos, tipo: 'linea' })
  if (x(121)) liquidacion.push({ id: 'multa', texto: '(+) Multa por presentación tardía', ref: 'F500 · 121', valor: x(121), tipo: 'linea' })
  liquidacion.push(aFavor > 0
    ? { id: 'saldo', texto: 'Saldo a favor del contribuyente', ref: 'F500 · 115', valor: aFavor, tipo: 'total' }
    : { id: 'saldo', texto: 'Saldo a pagar (a favor del fisco)', ref: 'F500 · 123', valor: aPagar, tipo: 'total' })

  // destino del resultado
  const neto = contable - impuesto
  const capital = tot('03.01')
  const acumulada = tot('03.02.01')
  const topeReserva = pos(capital * 0.2 - acumulada)
  const reserva = neto > 0 ? reservaLegal(neto, capital, acumulada) : 0
  const distribuible = Math.max(neto - reserva, 0)
  const destino = [
    { id: 'contable', texto: 'Resultado contable del ejercicio antes del impuesto', ref: 'Anexo 2 · 18', valor: contable, tipo: 'linea' },
    { id: 'impuesto', texto: '(-) Impuesto a la Renta Empresarial determinado', ref: 'F500 · 120', valor: -impuesto, tipo: 'linea' },
    { id: 'neto', texto: 'Resultado neto del ejercicio después del IRE', ref: '', valor: neto, tipo: 'subtotal' },
    { id: 'topeReserva', texto: `Tope de la reserva legal: 20 % del capital (Gs. ${capital.toLocaleString('es-PY')}) menos la reserva legal acumulada`, ref: '', valor: topeReserva, tipo: 'info' },
    { id: 'reserva', texto: '(-) Reserva legal (5 % del resultado neto, hasta el tope)', ref: '', valor: -reserva, tipo: 'linea' },
    { id: 'distribuible', texto: 'Resultado a distribuir', ref: '', valor: distribuible, tipo: 'total' }
  ]

  // reparto entre socios: el último se lleva el redondeo para que la suma cierre
  const lista = (socios || []).filter((s) => Number(s.porcentaje) > 0)
  const sumaPct = lista.reduce((s, x2) => s + Number(x2.porcentaje), 0)
  let asignado = 0
  const distribucion = lista.map((s, i) => {
    const pct = Number(s.porcentaje) / 100
    const ultimo = i === lista.length - 1 && Math.abs(sumaPct - 100) < 0.001
    const valor = ultimo ? distribuible - asignado : n0(distribuible * pct)
    asignado += valor
    return { id: `socio${i}`, texto: s.nombre || `Socio ${i + 1}`, pct, valor, tipo: 'linea' }
  })

  const avisos = []
  if (lista.length && Math.abs(sumaPct - 100) >= 0.001) avisos.push(`Los porcentajes de los socios suman ${sumaPct.toLocaleString('es-PY')} %, no 100 %.`)
  const r19 = tot('19')
  if (r19 && Math.abs(r19 - impuesto) > 1) avisos.push(`El Estado de Resultados ya tiene Gs. ${r19.toLocaleString('es-PY')} de impuesto a la renta (rubro 19) y la liquidación da Gs. ${impuesto.toLocaleString('es-PY')}.`)
  if (perdidaAnterior > compensada && compensada > 0) avisos.push(`Quedan Gs. ${(perdidaAnterior - compensada).toLocaleString('es-PY')} de pérdida sin compensar por el tope del 20 %: pasan al ejercicio siguiente si siguen dentro de los 5 años.`)
  if (neto <= 0) avisos.push('Sin utilidad después del impuesto: no corresponde reserva legal ni distribución.')

  return {
    liquidacion,
    destino,
    distribucion,
    avisos,
    valores: { contable, ajustes, fiscal, perdidaAnterior, compensada, renta, impuesto, favorAnterior, retenciones, percepciones, anticipos, aPagar, aFavor, neto, capital, acumulada, topeReserva, reserva, distribuible }
  }
}
