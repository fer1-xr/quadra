/**
 * Datos de los Anexos 3, 4 y 6 de la RG 49/14, con las filas del modelo oficial.
 * Los Anexos 1, 2 (filasRG49) y 5 (bloquesAnexo5) se arman en sus propios módulos.
 *  - Anexo 3: Estado de Flujo de Efectivo (método directo, ejercicio y anterior).
 *  - Anexo 4: Estado de Cambios del Patrimonio Neto (ejercicio anterior y actual).
 *  - Anexo 6: Cuadro de Revalúo y Depreciación de Bienes del Activo Fijo.
 */
import { movimientoRubro } from './balances'
import { flujoEfectivo } from './destinosCuenta'
import { cuadroGeneral } from './contabilidad'

/* ── Anexo 3 ────────────────────────────────────────────────── */

/** tipo: 'grupo' (rótulo), 'linea', 'subtotal' o 'total'; valores: [ejercicio, anterior] */
export const filasAnexo3 = (docs, plan, anio) => {
  const a = flujoEfectivo(docs, plan, anio)
  const p = flujoEfectivo(docs, plan, anio - 1)
  const l = (id) => [a.lineas[id] || 0, p.lineas[id] || 0]
  const g = (id) => [a.grupos[id] || 0, p.grupos[id] || 0]
  const filas = [
    { tipo: 'grupo', texto: 'FLUJO DE EFECTIVO POR ACTIVIDADES OPERATIVAS' },
    { tipo: 'linea', texto: 'Ventas netas (cobro neto)', valores: l('ventas') },
    { tipo: 'linea', texto: 'Pago a proveedores locales (pago neto)', valores: l('proveedores') },
    { tipo: 'linea', texto: 'Pago a proveedores del exterior (pago neto)', valores: l('proveedores-ext') },
    { tipo: 'linea', texto: 'Efectivo pagado a empleados', valores: l('empleados') },
    { tipo: 'linea', texto: 'Efectivo generado (usado) por otras actividades operativas', valores: l('otras') },
    { tipo: 'linea', texto: 'Pago de impuestos', valores: l('impuestos') },
    { tipo: 'subtotal', texto: 'Efectivo neto por actividades operativas', valores: g('operativas') },
    { tipo: 'grupo', texto: 'FLUJO DE EFECTIVO POR ACTIVIDADES DE INVERSIÓN' },
    { tipo: 'linea', texto: 'Aumento/disminución neto/a de inversiones temporarias', valores: l('inv-temporarias') },
    { tipo: 'linea', texto: 'Aumento/disminución neto/a de inversiones a largo plazo', valores: l('inv-largo') },
    { tipo: 'linea', texto: 'Aumento/disminución neto/a de propiedad, planta y equipo', valores: l('ppe') },
    { tipo: 'subtotal', texto: 'Efectivo neto por actividades de inversión', valores: g('inversion') },
    { tipo: 'grupo', texto: 'FLUJO DE EFECTIVO POR ACTIVIDADES DE FINANCIAMIENTO' },
    { tipo: 'linea', texto: 'Aporte de capital', valores: l('capital') },
    { tipo: 'linea', texto: 'Aumento/disminución neto/a de préstamos', valores: l('prestamos') },
    { tipo: 'linea', texto: 'Dividendos pagados', valores: l('dividendos') },
    { tipo: 'linea', texto: 'Aumento/disminución neto/a de intereses', valores: l('intereses') },
    { tipo: 'subtotal', texto: 'Efectivo neto por actividades de financiamiento', valores: g('financiamiento') },
    { tipo: 'linea', texto: 'Efecto de las ganancias o pérdidas por diferencias de tipo de cambio', valores: g('cambio') },
    { tipo: 'subtotal', texto: 'Aumento/disminución neto/a de efectivo y sus equivalentes', valores: [a.neto, p.neto] },
    { tipo: 'linea', texto: 'Efectivo y sus equivalentes al comienzo del período', valores: [a.inicial, p.inicial] },
    { tipo: 'total', texto: 'Efectivo y sus equivalentes al cierre del período', valores: [a.final, p.final] }
  ]
  const hay = [a, p].some((x) => Math.round(x.inicial) || Object.values(x.lineas).some((v) => Math.round(v)))
  return { filas, hay }
}

/* ── Anexo 4 ────────────────────────────────────────────────── */

/** columnas del modelo: capital, reservas (legal, revalúo, otras), resultados (acumulados, del ejercicio) */
export const COLUMNAS_ANEXO4 = [
  { id: 'capital', grupo: 'CAPITAL', t: 'Integrado' },
  { id: 'legal', grupo: 'RESERVAS', t: 'Legal' },
  { id: 'revaluo', grupo: 'RESERVAS', t: 'De revalúo' },
  { id: 'otras', grupo: 'RESERVAS', t: 'Otras reservas' },
  { id: 'acumulados', grupo: 'RESULTADOS', t: 'Acumulados' },
  { id: 'ejercicio', grupo: 'RESULTADOS', t: 'Del ejercicio' },
  { id: 'total', grupo: 'PATRIMONIO NETO', t: 'Total' }
]

const RUBROS_PN = { capital: '03.01', legal: '03.02.01', revaluo: '03.02.02', otras: '03.02.03', acumulados: '03.03.01', ejercicio: '03.03.02' }

const fila = (texto, v, tipo = 'linea') => {
  const valores = { ...v }
  valores.total = COLUMNAS_ANEXO4.slice(0, -1).reduce((s, c) => s + (valores[c.id] || 0), 0)
  return { tipo, texto, valores }
}

/** movimientos de un ejercicio, a partir del Diario de ese año */
const movimientosPN = (mapa, ej) => {
  const m = Object.fromEntries(Object.entries(RUBROS_PN).map(([k, r]) => [k, movimientoRubro(mapa, ej, r)]))
  const neto = (k) => m[k].aumentos - m[k].disminuciones
  const dividendos = movimientoRubro(mapa, ej, '02.01.03.03').aumentos
  // lo que sale del resultado del ejercicio anterior (apertura) va primero a las reservas
  // que se constituyeron y el resto a resultados acumulados
  let resto = Math.max(0, m.ejercicio.disminuciones - m.ejercicio.aumentos)
  const deResultado = (k) => { const x = Math.min(Math.max(0, neto(k)), resto); resto -= x; return x }
  const aLegal = deResultado('legal')
  const aOtras = deResultado('otras')
  const inicio = Object.fromEntries(Object.keys(RUBROS_PN).map((k) => [k, m[k].inicial]))
  const lineas = [
    fila('Integración de capital', { capital: neto('capital') }),
    fila('Transferencia a dividendos a pagar', { acumulados: -dividendos }),
    fila('Transferencia a resultados acumulados', { acumulados: neto('acumulados') + dividendos, ejercicio: -resto }),
    fila('Ajustes / desafectación de resultados acumulados', {}),
    fila('Reserva legal', { legal: neto('legal'), ejercicio: -aLegal }),
    fila('Reserva de revalúo', { revaluo: neto('revaluo') }),
    fila('Otras reservas', { otras: neto('otras'), ejercicio: -aOtras }),
    fila('Resultado del ejercicio', { ejercicio: ej.resultado || 0 })
  ]
  return { inicio, lineas }
}

const sumarFilas = (base, lineas) => {
  const out = { ...base }
  lineas.forEach((l) => COLUMNAS_ANEXO4.slice(0, -1).forEach((c) => { out[c.id] = (out[c.id] || 0) + (l.valores[c.id] || 0) }))
  return out
}

/** ejercicios: [actual, anterior] de ejerciciosRG49 */
export const filasAnexo4 = (mapa, ejercicios) => {
  const [act, ant] = ejercicios
  const filas = []
  let saldo = null
  if (ant) {
    const p = movimientosPN(mapa, ant)
    filas.push(fila(`Saldo al inicio del ejercicio ${ant.anio}`, p.inicio, 'saldo'))
    filas.push({ tipo: 'grupo', texto: `Movimientos del ejercicio ${ant.anio}` }, ...p.lineas)
    saldo = sumarFilas(p.inicio, p.lineas)
    filas.push(fila(`Saldo al cierre del ejercicio ${ant.anio} e inicio del ejercicio ${act.anio}`, saldo, 'saldo'))
  }
  const a = movimientosPN(mapa, act)
  // si hay apertura en el ejercicio, manda el saldo de la apertura
  const tieneApertura = act.diario.some((x) => x.doc.tipo === 'asiento' && x.doc.clase === 'apertura')
  const inicio = tieneApertura || !saldo ? a.inicio : saldo
  if (!ant) filas.push(fila(`Saldo al inicio del ejercicio ${act.anio}`, inicio, 'saldo'))
  filas.push({ tipo: 'grupo', texto: `Movimientos del ejercicio ${act.anio}` }, ...a.lineas)
  filas.push(fila(`Saldo al cierre del ejercicio ${act.anio}`, sumarFilas(inicio, a.lineas), 'total'))
  const hay = filas.some((f) => f.valores && Object.values(f.valores).some((v) => Math.round(v)))
  return { filas, hay }
}

/* ── Anexo 6 ────────────────────────────────────────────────── */

export const COLUMNAS_ANEXO6 = [
  { k: 'descripcion', t: 'Descripción de los bienes', w: 2.4 },
  { k: 'fecha', t: 'Fecha de adquisición', w: 1 },
  { k: 'vida', t: 'Años de vida útil', w: 0.62, der: true },
  { k: 'restantes', t: 'Años de vida útil restante', w: 0.7, der: true },
  { k: 'costo', t: 'Valor de costo o de adquisición', monto: true },
  { k: 'vfnAnterior', t: 'Valor fiscal revaluado del ejercicio anterior', monto: true },
  { k: 'vcnAnterior', t: 'Valor contable revaluado del ejercicio anterior', monto: true },
  { k: 'coef', t: 'Coeficiente de revalúo', w: 0.75, der: true },
  { k: 'revFiscal', t: 'Valor revaluado fiscal', monto: true },
  { k: 'revContable', t: 'Valor revaluado contable', monto: true },
  { k: 'cuota', t: 'Cuota de depreciación anual deducible', monto: true },
  { k: 'noDeducible', t: 'Cuota de depreciación anual no deducible', monto: true },
  { k: 'depFiscal', t: 'Depreciación fiscal acumulada', monto: true },
  { k: 'depContable', t: 'Depreciación contable acumulada', monto: true },
  { k: 'netoFiscal', t: 'Valor fiscal neto al cierre', monto: true },
  { k: 'netoContable', t: 'Valor contable neto al cierre', monto: true }
]

const fechaDMA = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('/') : '')

export const filasAnexo6 = (activos, anio) => {
  const delAnio = cuadroGeneral(activos || [], anio).find((c) => c.anio === Number(anio))
  const filas = (delAnio?.filas || []).map(({ a, f }) => ({
    descripcion: `${a.codigo ? `${a.codigo} · ` : ''}${a.descripcion || ''}${Number(a.cantidad) > 1 ? ` (${a.cantidad} u.)` : ''}`,
    fecha: fechaDMA(a.fechaAlta),
    vida: f.vida,
    restantes: f.restantes,
    costo: f.costo,
    vfnAnterior: f.vfnAnterior,
    vcnAnterior: f.vcnAnterior,
    coef: Number(f.coef || 1).toLocaleString('es-PY', { minimumFractionDigits: 4, maximumFractionDigits: 4 }),
    revFiscal: f.base + f.residual,
    revContable: f.baseCont + f.residualCont,
    cuota: f.cuota,
    noDeducible: f.noDeducible,
    depFiscal: f.depCierre,
    depContable: f.depCierreCont,
    netoFiscal: f.neto,
    netoContable: f.netoCont
  }))
  const total = { descripcion: 'TOTALES' }
  COLUMNAS_ANEXO6.filter((c) => c.monto).forEach((c) => { total[c.k] = filas.reduce((s, x) => s + (Number(x[c.k]) || 0), 0) })
  return { filas, total, hay: filas.length > 0 }
}
