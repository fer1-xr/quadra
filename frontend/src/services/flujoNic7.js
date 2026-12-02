/**
 * QUADRA · Estado de Flujos de Efectivo según NIC 7 (y Sección 7 de la NIIF para las PYMES)
 *
 * Sale de los mismos libros que el Anexo 3 de la RG 49/14 (`flujoEfectivo`), pero con lo
 * que la norma pide además del cuadro tributario:
 *  - método directo o indirecto (NIC 7 párr. 18-20; PYMES 7.7-7.10)
 *  - inversión y financiación en bruto: cobros y pagos por separado (párr. 21)
 *  - impuesto a la renta pagado en una línea propia de operación (párr. 35-36)
 *  - intereses y dividendos por separado, con la clasificación elegida y la misma
 *    todos los años (párr. 31-34; PYMES 7.14-7.16)
 *  - componentes del efectivo y equivalentes (párr. 45)
 *  - conciliación de pasivos por actividades de financiación (párr. 44A-44E)
 *  - transacciones de inversión y financiación sin efectivo, fuera del estado (párr. 43)
 */
import { armarDiario, n0 } from './contabilidad.js'
import { flujoEfectivo, flujoDe, esEfectivo, FLUJOS } from './destinosCuenta.js'

const GRUPO_DE = Object.fromEntries(FLUJOS.map((f) => [f.id, f.grupo]))
const grupoDe = (c) => GRUPO_DE[flujoDe(c)] || 'operativas'

export const POLITICAS_INTERES = [
  { id: 'separado', label: 'Cobrados en inversión, pagados en financiación', nota: 'NIC 7 párr. 33-34' },
  { id: 'operacion', label: 'Todos en operación', nota: 'NIC 7 párr. 33; NIIF PYMES 7.14' }
]

const esIR = (c) => {
  const k = String(c.codigo)
  if (k.startsWith('5.5') || k === '2.1.03.05' || k === '1.1.04.04') return true
  return /^(5\.|2\.1\.03|1\.1\.04)/.test(k) && /impuesto a la renta|renta empresarial|\bIRE\b|\bIRP\b/i.test(c.nombre || '')
}
const esDepreciacion = (c) => String(c.codigo).startsWith('5.') && (c.codigo === '5.3.01.11' || /depreciaci|amortizaci/i.test(c.nombre || ''))
const esRegularizadora = (c) => /^1\.2\.0[34]/.test(c.codigo) && /\(−\)|\(-\)|acumulad/i.test(c.nombre || '')

const esApertura = (a) => a.doc.tipo === 'asiento' && a.doc.clase === 'apertura'
const anioDe = (a) => Number(String(a.fecha).slice(0, 4))

/** saldos deudores por cuenta al cierre de `anio`: la apertura de un año reemplaza lo anterior */
const saldosAl = (diario, anio) => {
  const porAnio = new Map()
  diario.forEach((a) => {
    const y = anioDe(a)
    if (y > anio) return
    if (!porAnio.has(y)) porAnio.set(y, { apertura: [], resto: [] })
    porAnio.get(y)[esApertura(a) ? 'apertura' : 'resto'].push(a)
  })
  let saldos = new Map()
  const sumar = (m, as) => as.forEach((a) => a.lineas.forEach((l) => m.set(l.cuenta, (m.get(l.cuenta) || 0) + n0(l.debe) - n0(l.haber))))
  ;[...porAnio.keys()].sort((x, y) => x - y).forEach((y) => {
    const { apertura, resto } = porAnio.get(y)
    if (apertura.length) { saldos = new Map(); sumar(saldos, apertura) }
    sumar(saldos, resto)
  })
  return saldos
}

const GRUPOS_CT = [
  { pre: '1.1.03', label: '(Aumento) disminución de créditos por ventas' },
  { pre: '1.1.04', label: '(Aumento) disminución de otros créditos' },
  { pre: '1.1.05', label: '(Aumento) disminución de inventarios' },
  { pre: '1.1.06', label: '(Aumento) disminución de gastos pagados por adelantado' },
  { pre: '2.1.01', label: 'Aumento (disminución) de acreedores comerciales' },
  { pre: '2.1.03', label: 'Aumento (disminución) de otras cuentas por pagar' },
  { pre: '2.1.04', label: 'Aumento (disminución) de provisiones' },
  { pre: '', label: 'Otras variaciones de activos y pasivos operativos' }
]

/** un ejercicio en formato NIC 7 */
export const flujoNic7 = (docs, plan, anio, { intereses = 'separado' } = {}) => {
  const conf = new Map(plan.map((c) => [c.codigo, c]))
  const cuenta = (k) => conf.get(k) || { codigo: k, nombre: '' }
  const base = flujoEfectivo(docs, plan, anio)
  const diario = armarDiario(docs.filter((d) => d.fecha && !(d.tipo === 'asiento' && d.clase === 'cierre')))
  const delAnio = diario.filter((a) => anioDe(a) === Number(anio) && !esApertura(a))
  const enOperacion = intereses === 'operacion'

  /* ── método directo ── */
  const L = {}
  const add = (k, v) => { L[k] = (L[k] || 0) + v }
  base.detalle.forEach(({ cuenta: k, monto, linea }) => {
    const c = cuenta(k)
    if (esIR(c)) return add('ir', monto)
    switch (linea) {
      case 'ventas': return add('clientes', monto)
      case 'proveedores': case 'proveedores-ext': return add('proveedores', monto)
      case 'empleados': return add('empleados', monto)
      case 'ppe': return add(monto < 0 ? 'ppeCompra' : 'ppeVenta', monto)
      case 'inv-temporarias': case 'inv-largo': return add(monto < 0 ? 'invCompra' : 'invVenta', monto)
      case 'capital': return add(monto < 0 ? 'capitalRetiro' : 'capitalAporte', monto)
      case 'prestamos': return add(monto < 0 ? 'prestamosPago' : 'prestamosObtenidos', monto)
      case 'intereses': return add(monto < 0 ? 'interesesPagados' : 'interesesCobrados', monto)
      case 'dividendos': return add(monto < 0 ? 'dividendosPagados' : 'dividendosCobrados', monto)
      case 'dif-cambio': return add('cambio', monto)
      default: return add('otrasOp', monto) // otras operativas e impuestos distintos del IR (IVA, tasas)
    }
  })
  const v = (k) => L[k] || 0
  const antesIR = v('clientes') + v('proveedores') + v('empleados') + v('otrasOp')
  const intOp = enOperacion ? v('interesesCobrados') + v('interesesPagados') + v('dividendosCobrados') + v('dividendosPagados') : 0
  const operacion = antesIR + v('ir') + intOp
  const inversion = v('ppeCompra') + v('ppeVenta') + v('invCompra') + v('invVenta') + (enOperacion ? 0 : v('interesesCobrados') + v('dividendosCobrados'))
  const financiacion = v('capitalAporte') + v('capitalRetiro') + v('prestamosObtenidos') + v('prestamosPago') + (enOperacion ? 0 : v('interesesPagados') + v('dividendosPagados'))
  const neto = operacion + inversion + financiacion + v('cambio')

  /* ── método indirecto: del resultado al efectivo de las operaciones ── */
  // asientos sin caja que tocan cuentas de inversión o financiación (párr. 43): su contrapartida
  // operativa (p. ej. el proveedor de un activo comprado a crédito) no es capital de trabajo
  const tocaInvFin = (a) => !a.lineas.some((l) => esEfectivo(l.cuenta)) && a.doc.tipo !== 'depreciacion' &&
    a.lineas.some((l) => { const c = cuenta(l.cuenta); const g = grupoDe(c); return /^[123]/.test(l.cuenta) && (g === 'inversion' || g === 'financiamiento') && !esRegularizadora(c) })
  const mov = new Map() // debe − haber del año, por cuenta
  delAnio.forEach((a) => {
    const sinCaja = tocaInvFin(a)
    a.lineas.forEach((l) => {
      if (sinCaja && /^[12]/.test(l.cuenta) && grupoDe(cuenta(l.cuenta)) === 'operativas') return
      mov.set(l.cuenta, (mov.get(l.cuenta) || 0) + n0(l.debe) - n0(l.haber))
    })
  })
  let resultado = 0, depreciacion = 0, reclasif = 0
  const capitalTrabajo = Object.fromEntries(GRUPOS_CT.map((g) => [g.pre, 0]))
  mov.forEach((m, k) => {
    const c = cuenta(k)
    if (esEfectivo(k) || esIR(c)) return
    const r = String(k)[0]
    if (r === '4' || r === '5') {
      resultado -= m
      if (esDepreciacion(c)) depreciacion += m
      else {
        // intereses y dividendos tienen su propia línea aunque se presenten en operación
        const g = grupoDe(c)
        if (g === 'inversion' || g === 'financiamiento' || g === 'cambio') reclasif += m
      }
    } else if ((r === '1' || r === '2') && grupoDe(c) === 'operativas' && !esRegularizadora(c)) {
      const g = GRUPOS_CT.find((x) => x.pre && String(k).startsWith(x.pre)) || GRUPOS_CT[GRUPOS_CT.length - 1]
      capitalTrabajo[g.pre] -= m
    }
  })
  const sumaCT = Object.values(capitalTrabajo).reduce((s, x) => s + x, 0)
  const calculado = resultado + depreciacion + reclasif + sumaCT
  // lo que el indirecto no explica con estas partidas (p. ej. el pago este año de un activo
  // comprado a crédito el año anterior, o un recibo que no se pudo vincular a su factura)
  const otrosAjustes = antesIR - calculado

  /* ── notas ── */
  const fin = saldosAl(diario, anio)
  const ini = saldosAl(diario, anio - 1)
  const tieneApertura = delAnio.length !== diario.filter((a) => anioDe(a) === Number(anio)).length
  const saldoInicial = (k) => (tieneApertura ? diario.filter((a) => anioDe(a) === Number(anio) && esApertura(a)).reduce((s, a) => s + a.lineas.filter((l) => l.cuenta === k).reduce((t, l) => t + n0(l.debe) - n0(l.haber), 0), 0) : ini.get(k) || 0)

  const componentes = [...new Set([...fin.keys(), ...ini.keys()])].filter(esEfectivo).sort()
    .map((k) => ({ cuenta: k, nombre: cuenta(k).nombre || k, final: fin.get(k) || 0, inicial: saldoInicial(k) }))
    .filter((c) => c.final || c.inicial)

  // pasivos cuyos flujos son de financiación (párr. 44C), en saldo acreedor
  const flujoPorCuenta = new Map()
  base.detalle.forEach((d) => flujoPorCuenta.set(d.cuenta, (flujoPorCuenta.get(d.cuenta) || 0) + d.monto))
  const pasivosFin = [...new Set([...fin.keys(), ...ini.keys(), ...mov.keys()])]
    .filter((k) => String(k).startsWith('2') && grupoDe(cuenta(k)) === 'financiamiento')
    .sort()
    .map((k) => {
      const inicial = -saldoInicial(k)
      const final = -(fin.get(k) || 0)
      const flujos = flujoPorCuenta.get(k) || 0
      return { cuenta: k, nombre: cuenta(k).nombre || k, inicial, flujos, sinEfectivo: final - inicial - flujos, final }
    })
    .filter((p) => p.inicial || p.final || p.flujos)

  // inversión y financiación sin efectivo (párr. 43): asientos sin caja que tocan esas cuentas
  const sinEfectivo = delAnio
    .filter(tocaInvFin)
    .map((a) => {
      const toca = a.lineas.filter((l) => {
        const c = cuenta(l.cuenta)
        const g = grupoDe(c)
        return /^[123]/.test(l.cuenta) && (g === 'inversion' || g === 'financiamiento') && !esRegularizadora(c)
      })
      const importe = Math.max(toca.reduce((s, l) => s + n0(l.debe), 0), toca.reduce((s, l) => s + n0(l.haber), 0))
      return { fecha: a.fecha, concepto: a.concepto, importe, docId: a.doc.id }
    })
    .filter((x) => x.importe)

  return {
    directo: { ...L, antesIR },
    indirecto: { resultado, depreciacion, reclasif, capitalTrabajo, otrosAjustes, antesIR },
    grupos: { operacion, inversion, financiacion, cambio: v('cambio') },
    enOperacion,
    neto,
    inicial: base.inicial,
    final: base.inicial + neto,
    notas: { componentes, pasivosFin, sinEfectivo, tieneApertura },
    vacio: !base.detalle.length && !base.inicial
  }
}

/** renglones del estado (comparativo) en el orden de los ejemplos ilustrativos de la NIC 7 */
export const filasNic7 = (a, p, metodo) => {
  const f = []
  const linea = (id, concepto, sel, siempre = false) => {
    const actual = sel(a), anterior = sel(p)
    if (siempre || actual || anterior) f.push({ id, concepto, actual, anterior })
  }
  const d = (k) => (x) => x.directo[k] || 0
  const sub = (concepto, sel) => f.push({ _tipo: 'subtotal', concepto, actual: sel(a), anterior: sel(p) })

  f.push({ _tipo: 'grupo', _rotulo: 'Flujos de efectivo por actividades de operación' })
  if (metodo === 'indirecto') {
    linea('res', 'Resultado del ejercicio antes del impuesto a la renta', (x) => x.indirecto.resultado, true)
    f.push({ _tipo: 'grupo', _rotulo: 'Ajustes por partidas que no mueven efectivo o no son de operación' })
    linea('dep', 'Depreciaciones y amortizaciones', (x) => x.indirecto.depreciacion)
    linea('recl', 'Resultados de inversión y financiación (intereses, venta de activo fijo, diferencia de cambio)', (x) => x.indirecto.reclasif)
    GRUPOS_CT.forEach((g) => linea(`ct${g.pre}`, g.label, (x) => x.indirecto.capitalTrabajo[g.pre]))
    linea('otros', 'Otras partidas sin movimiento de efectivo', (x) => x.indirecto.otrosAjustes)
  } else {
    linea('cli', 'Cobros a clientes', d('clientes'), true)
    linea('prov', 'Pagos a proveedores', d('proveedores'), true)
    linea('emp', 'Pagos a y por cuenta de empleados', d('empleados'), true)
    linea('otop', 'Otros cobros y pagos de operación (IVA, tasas y otros)', d('otrasOp'))
  }
  sub('Efectivo generado por las operaciones antes del impuesto a la renta', (x) => x.directo.antesIR)
  linea('ir', 'Impuesto a la renta pagado', d('ir'), true)
  if (a.enOperacion) {
    [['intc', 'Intereses cobrados', 'interesesCobrados'], ['divc', 'Dividendos cobrados', 'dividendosCobrados'], ['intp', 'Intereses pagados', 'interesesPagados'], ['divp', 'Dividendos pagados', 'dividendosPagados']]
      .forEach(([id, t, k]) => linea(id, t, d(k)))
  }
  sub('Efectivo neto por actividades de operación', (x) => x.grupos.operacion)

  f.push({ _tipo: 'grupo', _rotulo: 'Flujos de efectivo por actividades de inversión' })
  linea('ppec', 'Adquisición de propiedad, planta y equipo e intangibles', d('ppeCompra'))
  linea('ppev', 'Cobros por venta de propiedad, planta y equipo', d('ppeVenta'))
  linea('invc', 'Adquisición de inversiones', d('invCompra'))
  linea('invv', 'Cobros por venta o rescate de inversiones', d('invVenta'))
  if (!a.enOperacion) { linea('intc', 'Intereses cobrados', d('interesesCobrados')); linea('divc', 'Dividendos cobrados', d('dividendosCobrados')) }
  sub('Efectivo neto por actividades de inversión', (x) => x.grupos.inversion)

  f.push({ _tipo: 'grupo', _rotulo: 'Flujos de efectivo por actividades de financiación' })
  linea('capa', 'Aportes de capital', d('capitalAporte'))
  linea('capr', 'Reembolsos o retiros de capital', d('capitalRetiro'))
  linea('preo', 'Préstamos obtenidos', d('prestamosObtenidos'))
  linea('prep', 'Pagos de préstamos', d('prestamosPago'))
  if (!a.enOperacion) { linea('intp', 'Intereses pagados', d('interesesPagados')); linea('divp', 'Dividendos pagados', d('dividendosPagados')) }
  sub('Efectivo neto por actividades de financiación', (x) => x.grupos.financiacion)

  linea('cambio', 'Efecto de las variaciones del tipo de cambio sobre el efectivo', (x) => x.grupos.cambio)
  sub('Aumento (disminución) neto de efectivo y equivalentes', (x) => x.neto)
  linea('ini', 'Efectivo y equivalentes al inicio del ejercicio', (x) => x.inicial, true)
  return f
}
