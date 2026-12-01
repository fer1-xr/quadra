/**
 * QUADRA · Cálculos tributarios, societarios y laborales
 * Funciones puras. Los casos de control están en scripts/probar-normativa.mjs.
 */
import { jornalMinimo, retencionDe, valorVigente } from './normativa.js'

const n0 = (v) => Math.round(Number(v) || 0)
const pos = (v) => Math.max(v, 0)

/* ── retenciones y autofactura ──────────────────────────────── */

/**
 * Retención del caso `id` sobre un importe con IVA incluido.
 * tasaIva: 10, 5 o 0. absorbe: el comprador paga la retención además del importe.
 */
export const calcularRetencion = (id, importe, { tasaIva = 10, absorbe = false } = {}) => {
  const r = retencionDe(id)
  if (!r) return null
  const total = Number(importe) || 0
  const iva = tasaIva === 10 ? total / 11 : tasaIva === 5 ? total / 21 : 0
  const base = r.base === 'iva' ? iva : r.base === 'neto' ? total - iva : total
  const tasa = absorbe ? r.efectiva / (1 - r.efectiva) : r.efectiva
  const retenido = n0(base * tasa)
  return { ...r, baseCalculo: n0(base), tasaAplicada: tasa, retenido, neto: absorbe ? n0(total) : n0(total) - retenido }
}

/** la retención de IVA a cuenta no procede si lo comprado en el mes, sin IVA, no llega a 10 jornales */
export const correspondeRetenerIva = (comprasMesSinIva, fecha) => n0(comprasMesSinIva) >= 10 * jornalMinimo(fecha)

/* ── IVA en ventas de bienes de personas físicas ────────────── */

/** inmueble: 5 % sobre el 30 % del precio */
export const ivaVentaInmueble = (precioConIva) => {
  const sinIva = (Number(precioConIva) || 0) / 1.015
  return { sinIva: n0(sinIva), exento: n0(sinIva * 0.7), base: n0(sinIva * 0.3), iva: n0(sinIva * 0.3 * 0.05) }
}

/** rodado cuyo IVA de compra se usó como crédito: 10 % sobre el 30 %. Sin crédito usado, todo exento */
export const ivaVentaRodado = (precioConIva, usoCredito = true) => {
  const p = Number(precioConIva) || 0
  if (!usoCredito) return { sinIva: n0(p), exento: n0(p), base: 0, iva: 0 }
  const sinIva = p / 1.03
  return { sinIva: n0(sinIva), exento: n0(sinIva * 0.7), base: n0(sinIva * 0.3), iva: n0(sinIva * 0.3 * 0.1) }
}

/* ── IRE ────────────────────────────────────────────────────── */

/**
 * Gastos con tope conjunto del 1 % del ingreso bruto (Ley 6380/2019, art. 15): personal superior,
 * donaciones, gastos a favor del personal, compras a RESIMPLE y servicios de no contribuyentes.
 */
export const topeUnoPorCiento = (ingresoBruto, gastos) => {
  const suma = (gastos || []).reduce((s, g) => s + n0(g), 0)
  const tope = n0((Number(ingresoBruto) || 0) * 0.01)
  return { suma, tope, deducible: Math.min(suma, tope), noDeducible: pos(suma - tope) }
}

/** anticipos del IRE del ejercicio siguiente (RG 123/2022). Sin declaración de un ejercicio, pasar 0 */
export const anticiposIre = ({ actual, anterior, trasanterior, retenciones = 0, saldoFavor = 0, tresEjercicios = true }) => {
  const promedio = tresEjercicios ? n0((n0(actual) + n0(anterior) + n0(trasanterior)) / 3) : n0(actual)
  const total = promedio > 10000000 ? pos(promedio - n0(retenciones)) : 0
  const base = pos(total - n0(saldoFavor))
  return { promedio, total, base, cuota: n0(base * 0.25), saldoRestante: pos(n0(saldoFavor) - total) }
}

/** crédito incobrable: deducible a los 36 meses de exigible (Decreto 3182/2019, art. 60) */
export const incobrableDesde = (vencimiento) => {
  const [y, m, d] = String(vencimiento).split('-').map(Number)
  return `${y + 3}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

/* ── utilidades, reservas e IDU ─────────────────────────────── */

/** reserva legal: 5 % de la utilidad después del IRE y hasta el 20 % del capital suscripto */
export const reservaLegal = (utilidadNeta, capital, acumulada = 0) =>
  Math.min(n0(pos(Number(utilidadNeta) || 0) * 0.05), pos(n0((Number(capital) || 0) * 0.2) - n0(acumulada)))

/**
 * Destino del resultado: del resultado contable a lo que puede repartirse.
 * diferido: valuación biológica o ingreso por tenencia (no tributa ni se distribuye).
 * perdidas: pérdidas contables acumuladas, que se absorben antes de distribuir.
 */
export const destinoResultado = ({ resultado, gnd = 0, diferido = 0, perdidas = 0, capital = Infinity, reservaAcumulada = 0, facultativa = 0 }) => {
  const contableNeto = n0(resultado) - n0(diferido)
  const fiscal = pos(contableNeto + n0(gnd))
  const ire = n0(fiscal * 0.1)
  const neta = contableNeto - ire
  const legal = Number.isFinite(capital) ? reservaLegal(neta, capital, reservaAcumulada) : n0(pos(neta) * 0.05)
  const tras = neta - legal
  const absorbida = Math.min(pos(tras), n0(perdidas))
  const distribuible = pos(tras - absorbida - n0(facultativa))
  return { contableNeto, fiscal, ire, neta, legal, absorbida, facultativa: n0(facultativa), distribuible }
}

/** IDU por socio. socios: [{ nombre, parte (0 a 1), residente }] */
export const calcularIdu = (monto, socios) => {
  const filas = (socios || []).map((s) => {
    const bruto = n0(n0(monto) * s.parte)
    const idu = n0(bruto * (s.residente === false ? 0.15 : 0.08))
    return { ...s, bruto, idu, neto: bruto - idu }
  })
  return { filas, idu: filas.reduce((t, f) => t + f.idu, 0), neto: filas.reduce((t, f) => t + f.neto, 0) }
}

/** presunciones de distribución (Ley 6380/2019, art. 40). `carteraPrestamos` solo en entidades de intermediación */
export const presuncionesIdu = ({ saldoCaja = 0, faltanteCaja = 0, prestamosSocios = 0, retiros = 0, carteraPrestamos = 0 }) => {
  const out = []
  if (n0(faltanteCaja) > n0(saldoCaja) * 0.1) out.push({ id: 'caja', monto: n0(faltanteCaja), texto: 'Faltante de caja mayor al 10 % del saldo del balance' })
  if (n0(prestamosSocios) > n0(carteraPrestamos) * 0.02) out.push({ id: 'prestamo', monto: n0(prestamosSocios), texto: 'Préstamos al dueño, socio o accionista' })
  if (n0(retiros) > 0) out.push({ id: 'retiro', monto: n0(retiros), texto: 'Retiros o uso personal sin contraprestación' })
  return out
}

/* ── IRP ────────────────────────────────────────────────────── */

/**
 * Situación frente al IRP-RSP. Quien ya está inscripto liquida aunque el año no llegue al umbral;
 * con dos ejercicios seguidos sin superarlo puede declarar el cese (Decreto 3184/2019, art. 62).
 * anios: [{ anio, ingresos }], del más viejo al más nuevo, ingresos sin IVA ni aporte jubilatorio.
 */
export const situacionIrp = (anios, inscripto) => {
  const supera = (a) => n0(a.ingresos) > valorVigente('umbralIrpRsp', `${a.anio}-12-31`)
  const ult = anios[anios.length - 1]
  if (!ult) return { liquida: false, cese: false }
  const cese = Boolean(inscripto) && anios.length >= 2 && !supera(ult) && !supera(anios[anios.length - 2])
  return { liquida: Boolean(inscripto) || supera(ult), cese }
}

/** obligación 959: transacciones del año con criptoactivos por más de US$ 5.000 */
export const informaCripto = (usdAnio, anio) => {
  const u = valorVigente('umbralCriptoUsd', `${anio}-12-31`)
  return u != null && Number(usdAnio) > u
}

/* ── laboral ────────────────────────────────────────────────── */

/** 5 % del salario mínimo por hijo menor, si el salario no supera dos mínimos. No lleva IPS ni suma al aguinaldo */
export const bonificacionFamiliar = (hijos, salario, fecha) => {
  const min = valorVigente('salarioMinimo', fecha)
  return min == null || n0(salario) > 2 * min ? 0 : n0(min * 0.05 * (Number(hijos) || 0))
}

/** valor de la hora del mensualero (salario ÷ 240) con sus recargos */
export const valorHoras = (salario) => {
  const h = (Number(salario) || 0) / 240
  return { normal: n0(h), extraDiurna: n0(h * 1.5), nocturna: n0(h * 1.3), extraNocturna: n0(h * 2), feriado: n0(h * 2) }
}

/** aguinaldo: doceava parte de lo remunerativo del año */
export const aguinaldo = (remuneraciones) => n0((remuneraciones || []).reduce((s, v) => s + (Number(v) || 0), 0) / 12)

/** multa por comunicación tardía al REOP: 1, 2 o 3 jornales por trabajador (material de clase, Res. MTESS 75/2025) */
export const multaReop = (diasAtraso, trabajadores, fecha) => {
  const d = Number(diasAtraso) || 0
  const jornales = d <= 0 ? 0 : d <= 30 ? 1 : d <= 45 ? 2 : 3
  return { jornales, monto: jornales * (Number(trabajadores) || 0) * jornalMinimo(fecha) }
}

/** multa por no confirmar el Libro de Información Laboral (Res. MTESS 462/2026, art. 8) */
export const multaLibroLaboral = (trabajadores, fecha) => {
  const t = Number(trabajadores) || 0
  const jornales = t <= 30 ? 10 : t <= 50 ? 20 : 30
  return { jornales, monto: jornales * jornalMinimo(fecha) }
}

/** columnas de la planilla de importación de recibos de salario del REOP, en orden */
export const COLUMNAS_RECIBO_REOP = [
  'numero_patronal', 'nro_ci', 'periodo_pago_desde', 'periodo_pago_hasta', 'forma_de_pago', 'canti_dias_trabajados',
  'canti_piezas_tareas', 'horas_ordinarias', 'horas_extraordinarias', 'Salario Básico', 'Comisiones',
  'Horas extras diurnas(50%)', 'Recargo horario Nocturno', 'Horas extras nocturnas(100%)', 'Premios',
  'Salario en especie (Max 30%)', 'Regalias', 'Gratificaciones', 'Grado Académico', 'Feriados', 'Dietas',
  'Complemento Salarial', 'Bonificacion Familiar', 'Antigüedad', 'Anticipos de salario', 'Aporte Seg. Social',
  'Descuentos 1', 'Concepto descuentos 1', 'Descuentos 2', 'Concepto descuentos 2'
]

/** forma_de_pago del REOP */
export const FORMAS_PAGO_REOP = [{ id: 1, label: 'Efectivo' }, { id: 2, label: 'Cheque' }, { id: 3, label: 'Depósito bancario' }, { id: 4, label: 'Giro' }]
