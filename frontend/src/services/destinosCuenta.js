/**
 * QUADRA · A dónde va cada cuenta del plan
 *  - línea del Estado de Flujo de Efectivo (Anexo 3 de la RG 49/14)
 *  - casilla del Formulario 500 (IRE General, versión 3)
 * Cada cuenta trae su destino por defecto según su código; el usuario puede
 * cambiarlo en Plan de cuentas (campos `flujo`, `casilla500` y `ajuste500`).
 */
import { armarDiario, n0, nivelDe, TIPOS_FISCALES, CTA } from './contabilidad.js'

/* ── flujo de efectivo ──────────────────────────────────────── */

export const FLUJOS = [
  { id: 'ventas', grupo: 'operativas', label: 'Ventas netas (cobro neto)' },
  { id: 'proveedores', grupo: 'operativas', label: 'Pago a proveedores locales' },
  { id: 'proveedores-ext', grupo: 'operativas', label: 'Pago a proveedores del exterior' },
  { id: 'empleados', grupo: 'operativas', label: 'Efectivo pagado a empleados' },
  { id: 'otras', grupo: 'operativas', label: 'Otras actividades operativas' },
  { id: 'impuestos', grupo: 'operativas', label: 'Pago de impuestos' },
  { id: 'inv-temporarias', grupo: 'inversion', label: 'Inversiones temporarias' },
  { id: 'inv-largo', grupo: 'inversion', label: 'Inversiones a largo plazo' },
  { id: 'ppe', grupo: 'inversion', label: 'Propiedad, planta y equipo' },
  { id: 'capital', grupo: 'financiamiento', label: 'Aporte de capital' },
  { id: 'prestamos', grupo: 'financiamiento', label: 'Préstamos' },
  { id: 'dividendos', grupo: 'financiamiento', label: 'Dividendos pagados' },
  { id: 'intereses', grupo: 'financiamiento', label: 'Intereses' },
  { id: 'dif-cambio', grupo: 'cambio', label: 'Diferencias de tipo de cambio' }
]
export const GRUPOS_FLUJO = [
  { id: 'operativas', label: 'Actividades operativas' },
  { id: 'inversion', label: 'Actividades de inversión' },
  { id: 'financiamiento', label: 'Actividades de financiamiento' },
  { id: 'cambio', label: 'Diferencia de cambio' }
]
export const etiquetaFlujo = (id) => FLUJOS.find((f) => f.id === id)?.label || ''

// gana el prefijo más largo
const FLUJO_DE = {
  1: 'otras', '1.1.02': 'inv-temporarias', '1.1.03': 'ventas', '1.1.04': 'impuestos', '1.1.04.05': 'proveedores', '1.1.04.06': 'empleados',
  '1.1.05': 'proveedores', '1.1.05.03': 'proveedores-ext', '1.1.06': 'otras', '1.2.01': 'inv-largo', '1.2.02': 'inv-largo', '1.2.03': 'ppe', '1.2.04': 'ppe',
  2: 'otras', '2.1.01': 'proveedores', '2.1.01.02': 'proveedores-ext', '2.1.02': 'prestamos', '2.1.02.03': 'intereses', '2.1.03': 'impuestos',
  '2.1.03.06': 'empleados', '2.1.03.07': 'empleados', '2.1.03.08': 'ventas', '2.1.04': 'empleados', '2.2': 'prestamos',
  3: 'otras', '3.1': 'capital', '3.3': 'dividendos',
  4: 'otras', '4.1': 'ventas', '4.2.01.01': 'intereses', '4.2.01.02': 'dif-cambio', '4.2.01.03': 'ppe',
  5: 'otras', '5.1': 'proveedores', '5.3.01.01': 'empleados', '5.3.01.02': 'empleados', '5.3.01.03': 'empleados', '5.3.01.12': 'impuestos',
  '5.4.01.01': 'intereses', '5.4.01.03': 'dif-cambio', '5.5': 'impuestos'
}

const porPrefijo = (tabla, codigo) => {
  const partes = String(codigo).split('.')
  for (let i = partes.length; i > 0; i--) {
    const v = tabla[partes.slice(0, i).join('.')]
    if (v !== undefined) return v
  }
  return ''
}

export const esEfectivo = (codigo) => String(codigo).startsWith('1.1.01')
export const flujoDefecto = (codigo) => (esEfectivo(codigo) ? '' : porPrefijo(FLUJO_DE, codigo))
/** línea del flujo de efectivo de una cuenta del plan ('' en caja y bancos: son el efectivo) */
export const flujoDe = (c) => (esEfectivo(c.codigo) ? '' : c.flujo || flujoDefecto(c.codigo))

/* ── Formulario 500 ─────────────────────────────────────────── */

const CASILLA_DE = {
  4: 18, '4.1.01.01': 10, '4.1.01.02': 10, '4.1.01.03': 10, '4.1.01.04': 11, '4.1.01.05': 24, '4.2.01.01': 16, '4.2.01.02': 23,
  5: 60, '5.1': 80, '5.2': 47, '5.3.01.01': 40, '5.3.01.02': 42, '5.3.01.03': 41, '5.3.01.04': 44, '5.3.01.05': 46, '5.3.01.11': 52,
  '5.4.01.01': 49, '5.4.01.03': 57, '5.5': 62
}
const rango = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i)

/** casillas donde puede ir una cuenta: ingresos (4) o costos y gastos (5) */
export const casillas500Para = (codigo) => {
  const r = String(codigo)[0]
  return r === '4' ? rango(10, 24) : r === '5' ? [80, ...rango(40, 65)] : []
}
/** casillas «Menos: …» que además descuentan a la cuenta (no gravado / no deducible) */
export const ajustes500Para = (codigo, casilla) => {
  const r = String(codigo)[0]
  if (r === '4') return rango(25, 31)
  if (r !== '5' || Number(casilla) === 62) return []
  return Number(casilla) === 80 ? rango(32, 39) : [264, ...rango(66, 71), 73, 74]
}

export const casilla500Defecto = (codigo) => Number(porPrefijo(CASILLA_DE, codigo)) || null
export const casilla500De = (c) => Number(c.casilla500) || casilla500Defecto(c.codigo)
/** descuento por defecto: solo las cuentas que se nombran como no deducibles */
export const ajuste500Defecto = (c) => {
  if (!String(c.codigo).startsWith('5.') || c.base || nivelDe(c.codigo) < 4 || !/\(gnd\)|no deducible/i.test(c.nombre || '')) return null
  const cas = casilla500De(c)
  return cas === 62 ? null : cas === 80 ? 39 : 74
}
/** 'no' = el usuario la marcó como deducible aunque su nombre diga otra cosa */
export const ajuste500De = (c) => {
  const a = c.ajuste500 === 'no' ? null : Number(c.ajuste500) || ajuste500Defecto(c)
  return a && ajustes500Para(c.codigo, casilla500De(c)).includes(a) ? a : null
}

/** suma del Mayor por casilla del Formulario 500: { [casilla]: importe } */
export const sumas500 = (mayor, plan = []) => {
  const conf = new Map(plan.map((c) => [c.codigo, c]))
  const out = {}
  mayor.forEach(({ cuenta, saldo }) => {
    if (!/^[45]/.test(cuenta)) return
    const c = conf.get(cuenta) || { codigo: cuenta }
    const cas = casilla500De(c)
    out[cas] = (out[cas] || 0) + (cas === 24 ? -saldo : saldo)
    const aj = ajuste500De(c)
    if (aj) out[aj] = (out[aj] || 0) + saldo
  })
  return out
}

/* ── Estado de Flujo de Efectivo (método directo) ───────────── */

const IVA = new Set([CTA.IVA_CF10, CTA.IVA_CF5, CTA.IVA_DF10, CTA.IVA_DF5])

/** reparte `total` según los pesos, sin perder guaraníes en el redondeo */
const repartir = (total, partes) => {
  const suma = partes.reduce((s, p) => s + p.peso, 0)
  if (!suma) return []
  let resto = total
  return partes.map((p, i) => {
    const v = i === partes.length - 1 ? resto : Math.round((total * p.peso) / suma)
    resto -= v
    return { cuenta: p.cuenta, monto: v }
  })
}

const netosDe = (asiento) => asiento.lineas
  .filter((l) => !esEfectivo(l.cuenta) && !IVA.has(l.cuenta) && l.cuenta !== CTA.PROVEEDORES && l.cuenta !== CTA.DEUDORES)
  .map((l) => ({ cuenta: l.cuenta, peso: n0(l.debe) + n0(l.haber) }))

/**
 * Flujo de efectivo de un ejercicio: cada asiento que mueve caja o bancos se
 * asigna a la línea de su contrapartida. En facturas, el IVA acompaña a la cuenta
 * del gasto o ingreso; en recibos, el pago sigue a las cuentas de las facturas que cancela.
 */
export const flujoEfectivo = (docs, plan, anio) => {
  const conf = new Map(plan.map((c) => [c.codigo, c]))
  const lineas = Object.fromEntries(FLUJOS.map((f) => [f.id, 0]))
  const diario = armarDiario(docs.filter((d) => d.fecha && !(d.tipo === 'asiento' && d.clase === 'cierre')))
  const porDoc = new Map(diario.map((a) => [a.doc.id, a]))
  const efectivo = (a) => a.lineas.reduce((s, l) => s + (esEfectivo(l.cuenta) ? l.debe - l.haber : 0), 0)
  const esApertura = (a) => a.doc.tipo === 'asiento' && a.doc.clase === 'apertura'

  const facturasDe = (doc) => (doc.aplicaciones || []).map((ap) => {
    const a = porDoc.get(ap.facturaId) || diario.find((x) => TIPOS_FISCALES.includes(x.doc.tipo) && x.doc.numero === ap.numero && x.doc.personaRuc === doc.personaRuc)
    return { a, monto: n0(ap.monto) }
  }).filter((x) => x.a && x.monto)

  const partidas = (a, cash) => {
    const directas = a.lineas.filter((l) => !esEfectivo(l.cuenta)).map((l) => ({ cuenta: l.cuenta, monto: l.haber - l.debe }))
    if (TIPOS_FISCALES.includes(a.doc.tipo)) { const r = repartir(cash, netosDe(a)); return r.length ? r : directas }
    if (a.doc.tipo !== 'recibo-pago' && a.doc.tipo !== 'recibo-cobro') return directas
    const signo = cash < 0 ? -1 : 1
    let resto = cash
    const out = []
    facturasDe(a.doc).forEach((f) => {
      const m = signo * Math.min(f.monto, Math.abs(resto))
      const r = m ? repartir(m, netosDe(f.a)) : []
      if (!r.length) return
      out.push(...r)
      resto -= m
    })
    return resto && directas.length ? [...out, { cuenta: directas[0].cuenta, monto: resto }] : out
  }

  // saldo inicial: la apertura del año o, si no hay, lo que quedó del anterior
  const movs = new Map()
  diario.forEach((a) => {
    const y = Number(String(a.fecha).slice(0, 4))
    const m = movs.get(y) || { apertura: null, mov: 0 }
    const c = efectivo(a)
    if (esApertura(a)) m.apertura = (m.apertura || 0) + c
    else m.mov += c
    movs.set(y, m)
  })
  const previo = [...movs.keys()].filter((y) => y < anio).sort((x, y) => x - y)
    .reduce((s, y) => (movs.get(y).apertura ?? s) + movs.get(y).mov, 0)
  const inicial = movs.get(Number(anio))?.apertura ?? previo

  const detalle = []
  diario.filter((a) => String(a.fecha).startsWith(`${anio}-`) && !esApertura(a)).forEach((a) => {
    const cash = efectivo(a)
    if (!cash) return
    partidas(a, cash).forEach((p) => {
      const f = flujoDe(conf.get(p.cuenta) || { codigo: p.cuenta })
      const linea = f in lineas ? f : 'otras'
      lineas[linea] += p.monto
      detalle.push({ cuenta: p.cuenta, monto: p.monto, linea, docId: a.doc.id })
    })
  })
  const grupos = Object.fromEntries(GRUPOS_FLUJO.map((g) => [g.id, FLUJOS.filter((f) => f.grupo === g.id).reduce((s, f) => s + lineas[f.id], 0)]))
  const neto = Object.values(grupos).reduce((s, v) => s + v, 0)
  return { lineas, grupos, neto, inicial, final: inicial + neto, detalle }
}
