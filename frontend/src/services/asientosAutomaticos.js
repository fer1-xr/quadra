/**
 * QUADRA · Asientos automáticos de fin de ejercicio
 *
 * - Refundición de resultados: cancela las cuentas de ingresos (4) y de costos
 *   y gastos (5) contra «Resultado del ejercicio».
 * - Cierre patrimonial: cancela activo, pasivo y patrimonio neto.
 * - Reapertura: abre el ejercicio siguiente con los mismos saldos
 *   (opcionalmente pasa el resultado a «Resultados acumulados»).
 * - Valuación de moneda extranjera: ajusta al tipo de cambio de cierre las
 *   cuentas monetarias con saldo en otra moneda y lleva la diferencia a
 *   «Diferencia de cambio» positiva o negativa.
 *
 * Los asientos generados se guardan como `tipo: 'asiento'` con `auto` para
 * reconocerlos y reemplazarlos si se vuelven a generar.
 */
import { armarDiario, n0 } from './contabilidad'

export const CTA_CIERRE = {
  RESULTADO: '3.3.01.02',
  ACUMULADOS: '3.3.01.01',
  DIF_CAMBIO_POSITIVA: '4.2.01.02',
  DIF_CAMBIO_NEGATIVA: '5.4.01.03'
}

export const AUTO = {
  REFUNDICION: 'cierre-resultados',
  CIERRE: 'cierre-patrimonial',
  REAPERTURA: 'reapertura',
  VALUACION: 'valuacion'
}

const esCierre = (d) => d.tipo === 'asiento' && d.clase === 'cierre'
const esReaperturaAuto = (d) => d.tipo === 'asiento' && d.auto === AUTO.REAPERTURA
const delAnio = (d, anio) => String(d.fecha || '').startsWith(String(anio))

/** día siguiente de una fecha ISO */
export const diaSiguiente = (iso) => {
  const d = new Date(`${iso}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

/** fecha de cierre del ejercicio (la del contribuyente si cae en ese año) */
export const fechaCierreDe = (ejercicio, contribuyente) => {
  const c = contribuyente?.cierre
  return c && delAnio({ fecha: c }, ejercicio) ? c : `${ejercicio}-12-31`
}

/** saldo neto (debe − haber) de cada cuenta en un conjunto de asientos */
const netos = (diario) => {
  const m = new Map()
  diario.forEach((a) => a.lineas.forEach((l) => m.set(l.cuenta, (m.get(l.cuenta) || 0) + l.debe - l.haber)))
  return m
}

/** líneas que dejan en cero cada saldo neto (deudor → haber, acreedor → debe) */
const cancelar = (saldos) => [...saldos]
  .filter(([, v]) => v)
  .sort(([a], [b]) => a.localeCompare(b, 'es', { numeric: true }))
  .map(([cuenta, v]) => ({ cuenta, debe: v < 0 ? -v : 0, haber: v > 0 ? v : 0 }))

/**
 * Propuesta de cierre y reapertura del ejercicio.
 * No toma los asientos de cierre ya cargados (se reemplazan) ni lo
 * fechado después de la fecha de cierre.
 */
export const propuestaCierre = (docs, ejercicio, { fechaCierre, aAcumulados = true } = {}) => {
  const hasta = fechaCierre || `${ejercicio}-12-31`
  const base = docs.filter((d) => delAnio(d, ejercicio) && !esCierre(d) && String(d.fecha) <= hasta)
  const saldos = netos(armarDiario(base, ejercicio))

  // 1. refundición de resultados
  const resultados = new Map([...saldos].filter(([c]) => /^[45]/.test(c)))
  const refundicion = cancelar(resultados)
  const neto = [...resultados.values()].reduce((s, v) => s + v, 0) // > 0: pérdida, < 0: ganancia
  if (neto) refundicion.push({ cuenta: CTA_CIERRE.RESULTADO, debe: neto > 0 ? neto : 0, haber: neto < 0 ? -neto : 0 })

  // 2. cierre patrimonial, con el resultado ya en el patrimonio neto
  const patrimoniales = new Map([...saldos].filter(([c]) => /^[123]/.test(c)))
  if (neto) patrimoniales.set(CTA_CIERRE.RESULTADO, (patrimoniales.get(CTA_CIERRE.RESULTADO) || 0) + neto)
  const cierre = cancelar(patrimoniales)

  // 3. reapertura: lo inverso del cierre
  const reaperturaSaldos = new Map(patrimoniales)
  if (aAcumulados) {
    const r = reaperturaSaldos.get(CTA_CIERRE.RESULTADO) || 0
    if (r) {
      reaperturaSaldos.delete(CTA_CIERRE.RESULTADO)
      reaperturaSaldos.set(CTA_CIERRE.ACUMULADOS, (reaperturaSaldos.get(CTA_CIERRE.ACUMULADOS) || 0) + r)
    }
  }
  const reapertura = cancelar(reaperturaSaldos).map((l) => ({ cuenta: l.cuenta, debe: l.haber, haber: l.debe }))

  const siguiente = Number(ejercicio) + 1
  return {
    fechaCierre: hasta,
    fechaReapertura: diaSiguiente(hasta),
    resultado: -neto, // > 0 ganancia
    refundicion,
    cierre,
    reapertura,
    // lo que se reemplaza al generar
    previos: docs.filter((d) => (delAnio(d, ejercicio) && esCierre(d)) || (delAnio(d, siguiente) && esReaperturaAuto(d))),
    // aperturas cargadas a mano en el ejercicio siguiente (quedarían duplicadas)
    aperturasManuales: docs.filter((d) => delAnio(d, siguiente) && d.tipo === 'asiento' && d.clase === 'apertura' && !esReaperturaAuto(d)),
    posteriores: docs.filter((d) => delAnio(d, ejercicio) && !esCierre(d) && String(d.fecha) > hasta).length,
    vacio: !refundicion.length && !cierre.length
  }
}

/* ── valuación de moneda extranjera ─────────────────────────── */

/**
 * Cuentas monetarias: disponibilidades, inversiones temporales, créditos,
 * anticipos, deudas comerciales y financieras. Quedan fuera los bienes
 * (inventario, activo fijo, intangibles), los gastos pagados por adelantado
 * y los impuestos, que no se reexpresan.
 */
const MONETARIAS = ['1.1.01', '1.1.02', '1.1.03', '1.1.04.05', '1.1.04.06', '1.2.01', '2.1.01', '2.1.02', '2.1.03.08', '2.2.01']
export const esMonetaria = (codigo) => MONETARIAS.some((p) => codigo === p || codigo.startsWith(`${p}.`))

/** tipo de cambio efectivo de un comprobante en moneda extranjera (0 si está en guaraníes) */
const cambioDe = (d) => {
  if (!d.moneda || d.moneda === 'PYG') return 0
  if (Number(d.montoMoneda) > 0 && n0(d.monto)) return n0(d.monto) / Number(d.montoMoneda)
  return Number(d.cambio) > 0 ? Number(d.cambio) : 0
}

const redondear2 = (x) => Math.round(x * 100) / 100

/**
 * Saldos en moneda extranjera de las cuentas monetarias a una fecha, con su
 * valor contable en guaraníes (lo registrado al cambio de cada operación más
 * las valuaciones anteriores). Se toma toda la historia del contribuyente:
 * el cierre y la reapertura se compensan y no se cuentan.
 * Devuelve [{ cuenta, moneda, saldoME, libros }].
 */
export const saldosMonedaExtranjera = (docs, fecha, excluirId) => {
  const filas = new Map()
  const fila = (cuenta, moneda) => {
    const k = `${cuenta}|${moneda}`
    if (!filas.has(k)) filas.set(k, { cuenta, moneda, saldoME: 0, libros: 0 })
    return filas.get(k)
  }
  const hasta = docs.filter((d) => d.fecha && String(d.fecha) <= fecha && d.id !== excluirId && !esCierre(d) && !esReaperturaAuto(d))
  armarDiario(hasta.filter((d) => cambioDe(d))).forEach((a) => {
    const tc = cambioDe(a.doc)
    a.lineas.forEach((l) => {
      if (!esMonetaria(l.cuenta)) return
      const f = fila(l.cuenta, a.doc.moneda)
      f.libros += l.debe - l.haber
      f.saldoME += (l.debe - l.haber) / tc
    })
  })
  // valuaciones anteriores: cambian el valor en guaraníes, no el saldo en moneda extranjera
  hasta.filter((d) => d.auto === AUTO.VALUACION).forEach((d) => (d.valuacion || []).forEach((v) => {
    fila(v.cuenta, v.moneda).libros += n0(v.ajuste)
  }))
  return [...filas.values()]
    .map((f) => ({ ...f, saldoME: redondear2(f.saldoME) }))
    .filter((f) => f.saldoME || f.libros)
    .sort((a, b) => a.cuenta.localeCompare(b.cuenta, 'es', { numeric: true }) || a.moneda.localeCompare(b.moneda))
}

/**
 * Ajuste de una fila, todo en «debe − haber»: saldo en moneda extranjera ×
 * cotización − valor contable. Saldos deudores (activos) se valúan al tipo
 * comprador y los acreedores (pasivos) al vendedor: eso lo elige quien llama.
 * ajuste > 0 se debita a la cuenta (ganancia); < 0 se le acredita (pérdida).
 */
export const calcularFila = (f, cotizacion) => {
  const cierre = Math.round(Number(f.saldoME || 0) * (Number(cotizacion) || 0))
  return { deudora: Number(f.saldoME || 0) >= 0, cierre, ajuste: cierre - n0(f.libros) }
}

/** líneas del asiento de valuación a partir de las filas calculadas */
export const lineasValuacion = (filas) => {
  const lineas = []
  let ganancia = 0
  let perdida = 0
  filas.forEach((f) => {
    if (!f.ajuste) return
    if (f.ajuste > 0) { lineas.push({ cuenta: f.cuenta, debe: f.ajuste, haber: 0 }); ganancia += f.ajuste }
    else { lineas.push({ cuenta: f.cuenta, debe: 0, haber: -f.ajuste }); perdida -= f.ajuste }
  })
  if (perdida) lineas.push({ cuenta: CTA_CIERRE.DIF_CAMBIO_NEGATIVA, debe: perdida, haber: 0 })
  if (ganancia) lineas.push({ cuenta: CTA_CIERRE.DIF_CAMBIO_POSITIVA, debe: 0, haber: ganancia })
  return { lineas, ganancia, perdida }
}
