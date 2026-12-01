/**
 * Liquidación laboral en Paraguay, sobre el texto del Código del Trabajo (Ley 213/93).
 *
 * - Salario diario = salario mensual ÷ 30. La indemnización va sobre el promedio de los
 *   últimos 6 meses (art. 92 inc. b); preaviso y vacaciones, sobre el salario actual (arts. 90 y 221).
 * - Preaviso (art. 87): 30 días hasta 1 año de antigüedad, 45 hasta 5, 60 hasta 10 y 90 desde ahí.
 *   Quien renuncia sin avisar debe la mitad (art. 90).
 * - Indemnización (art. 91): 15 salarios diarios por año o fracción de seis meses. Doble con
 *   estabilidad de 10 años (arts. 94 a 99); la mitad para los herederos si el trabajador fallece.
 * - Horas (art. 234): extra diurna +50 %; nocturna +30 %; extra nocturna +100 % sobre la hora
 *   nocturna (1,3 × 2); feriado +100 %.
 * - Aguinaldo (arts. 243 y 244): doceava parte de lo devengado en el año. Se paga siempre.
 * - Vacaciones (arts. 218 y 221): las causadas se pagan; las del año en curso, en proporción,
 *   si el contrato termina por causa imputable al empleador.
 * - Asignación familiar (arts. 261 a 263): 5 % del mínimo por hijo, hasta dos mínimos de salario.
 * - IPS: 9 % sobre lo salarial. Aguinaldo y asignación familiar no aportan. Para el preaviso y la
 *   indemnización no hay un criterio único: se elige en cada liquidación y por defecto no aportan.
 */
import { bonificacionFamiliar } from './calculosTributarios.js'
import { valorVigente } from './normativa.js'

export const MODALIDADES = [
  { value: 'renuncia', label: 'Renuncia' },
  { value: 'despido-injustificado', label: 'Despido sin causa' },
  { value: 'despido-justificado', label: 'Despido con causa' },
  { value: 'retiro-justificado', label: 'Retiro con causa' },
  { value: 'fallecimiento', label: 'Fallecimiento' }
]

export const TASA_IPS = 9

const DIA = 86400000

const aFecha = (s) => {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null
  const [y, m, d] = s.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d))
}

/** Años, meses y días entre dos fechas, contando el último día como trabajado. */
export function lapso(desde, hastaInclusive) {
  const fin = new Date(hastaInclusive.getTime() + DIA)
  let y = fin.getUTCFullYear() - desde.getUTCFullYear()
  let m = fin.getUTCMonth() - desde.getUTCMonth()
  let d = fin.getUTCDate() - desde.getUTCDate()
  if (d < 0) {
    m -= 1
    d += new Date(Date.UTC(fin.getUTCFullYear(), fin.getUTCMonth(), 0)).getUTCDate()
  }
  if (m < 0) {
    y -= 1
    m += 12
  }
  return { y, m, d }
}

export const diasVacacionesDelAnio = (n) => (n <= 5 ? 12 : n <= 10 ? 18 : 30)

export const diasPreaviso = (meses) => (meses <= 12 ? 30 : meses <= 60 ? 45 : meses <= 120 ? 60 : 90)

const gs = (n) => Math.round(n).toLocaleString('es-PY')
const dias = (n) => `${Number.isInteger(n) ? n : n.toLocaleString('es-PY', { maximumFractionDigits: 2 })} ${n === 1 ? 'día' : 'días'}`

export function textoAntiguedad(a) {
  if (!a) return ''
  const partes = []
  if (a.y) partes.push(`${a.y} ${a.y === 1 ? 'año' : 'años'}`)
  if (a.m) partes.push(`${a.m} ${a.m === 1 ? 'mes' : 'meses'}`)
  if (a.d || !partes.length) partes.push(`${a.d} ${a.d === 1 ? 'día' : 'días'}`)
  return partes.join(', ')
}

/** Cálculo completo. Puro: sirve para la vista previa y para el resultado. */
export function liquidar(f) {
  const S = Number(f.salarioMensual) || 0
  const sd = S / 30
  const ingreso = aFecha(f.fechaIngreso)
  const egreso = aFecha(f.fechaEgreso)
  const fechasOk = Boolean(ingreso && egreso && egreso >= ingreso)

  const antiguedad = fechasOk ? lapso(ingreso, egreso) : null
  const mesesTotales = antiguedad ? antiguedad.y * 12 + antiguedad.m + antiguedad.d / 30 : 0
  const enPrueba = antiguedad ? antiguedad.y === 0 && antiguedad.m === 0 : false
  const aniosIndemnizacion = antiguedad
    ? antiguedad.y + (antiguedad.m >= 6 ? 1 : 0)
    : 0
  const diasDePreaviso = antiguedad ? diasPreaviso(mesesTotales) : 0

  const porEmpleador = f.modalidad === 'despido-injustificado' || f.modalidad === 'retiro-justificado'
  const fallecimiento = f.modalidad === 'fallecimiento'
  const estabilidad = Boolean(antiguedad && antiguedad.y >= 10)
  const doble94 = estabilidad && f.modalidad === 'despido-injustificado' && f.indemnizacionDoble !== false
  const sdProm = (Number(f.promedioSeisMeses) || S) / 30
  const minimo = fechasOk ? valorVigente('salarioMinimo', f.fechaEgreso) : null

  const haberes = []
  const descuentos = []
  const add = (lista, key, concepto, detalle, monto, ips = false) => {
    const m = Math.round(monto)
    if (m > 0) lista.push({ key, concepto, detalle, monto: m, ips })
  }

  // Salario de los días trabajados que todavía no se cobraron
  const diasPend = Number(f.diasPendientes) || 0
  add(haberes, 'salario', 'Salario pendiente', `${dias(diasPend)} × ${gs(sd)}`, sd * diasPend, true)

  // Horas sin cobrar (art. 234)
  const hora = S / 240
  const tramosHoras = [
    ['horas', 'Horas extras diurnas', f.horasExtras, 1.5, 'hora + 50 %'],
    ['horas-noct', 'Horas extras nocturnas', f.horasExtrasNocturnas, 2.6, 'hora nocturna + 100 %'],
    ['horas-feriado', 'Horas en feriado', f.horasFeriado, 2, 'hora + 100 %'],
    ['nocturnidad', 'Recargo nocturno', f.horasNocturnas, 0.3, '30 % de la hora']
  ]
  let horasPendientes = 0
  tramosHoras.forEach(([key, concepto, cant, k, txt]) => {
    const h = Number(cant) || 0
    horasPendientes += hora * k * h
    add(haberes, key, concepto, `${h} h × ${gs(hora * k)} (${txt})`, hora * k * h, true)
  })

  // Otros haberes pendientes
  const otros = Number(f.bonificaciones) || 0
  add(haberes, 'otros', 'Otros haberes', 'Comisiones, bonos', otros, true)

  // Asignación familiar: no aporta al IPS ni suma al aguinaldo
  const hijos = Number(f.hijos) || 0
  const asignacion = hijos && fechasOk ? bonificacionFamiliar(hijos, S, f.fechaEgreso) : 0
  add(haberes, 'familiar', 'Asignación familiar', `${hijos} ${hijos === 1 ? 'hijo' : 'hijos'} × 5 % de ${gs(minimo || 0)}`, asignacion)

  // Aguinaldo proporcional: lo ganado en el año ÷ 12
  let mesesAnio = 0
  if (fechasOk) {
    const enero = new Date(Date.UTC(egreso.getUTCFullYear(), 0, 1))
    const l = lapso(ingreso > enero ? ingreso : enero, egreso)
    mesesAnio = Math.min(12, l.y * 12 + l.m + l.d / 30)
  }
  // las horas y comisiones que se pagan ahora también se devengaron en el año
  const extrasAnio = (Number(f.extrasDelAnio) || 0) + Math.round(horasPendientes) + otros
  const mesesTxt = mesesAnio.toLocaleString('es-PY', { maximumFractionDigits: 2 })
  add(
    haberes,
    'aguinaldo',
    'Aguinaldo proporcional',
    `(${gs(S)} × ${mesesTxt} ${mesesAnio === 1 ? 'mes' : 'meses'}${extrasAnio ? ` + ${gs(extrasAnio)}` : ''}) ÷ 12`,
    (S * mesesAnio + extrasAnio) / 12
  )

  // Vacaciones
  const vacPend = Number(f.vacacionesPendientes) || 0
  const doble = Boolean(f.vacacionesDobles)
  add(haberes, 'vac-pend', 'Vacaciones no gozadas', `${dias(vacPend)} × ${gs(sd)}${doble ? ' × 2' : ''}`, vacPend * sd * (doble ? 2 : 1), true)

  const pagaVacProp = f.vacacionesProporcionales ?? porEmpleador
  let diasVacProp = 0
  if (antiguedad && pagaVacProp) {
    const diasAnio = diasVacacionesDelAnio(antiguedad.y + 1)
    if (f.proporcionVacaciones === 'meses') diasVacProp = (diasAnio * (antiguedad.m + antiguedad.d / 30)) / 12
    else {
      const aniversario = new Date(Date.UTC(ingreso.getUTCFullYear() + antiguedad.y, ingreso.getUTCMonth(), ingreso.getUTCDate()))
      diasVacProp = (diasAnio * Math.round((egreso.getTime() + DIA - aniversario.getTime()) / DIA)) / 365
    }
    add(haberes, 'vac-prop', 'Vacaciones proporcionales', `${dias(Math.round(diasVacProp * 100) / 100)} × ${gs(sd)}`, diasVacProp * sd, true)
  }

  // Preaviso e indemnización
  if (antiguedad && !enPrueba && porEmpleador) {
    const pagaPreaviso = f.modalidad === 'retiro-justificado' || !f.preavisoOtorgado
    if (pagaPreaviso) add(haberes, 'preaviso', 'Preaviso', `${diasDePreaviso} días × ${gs(sd)}`, diasDePreaviso * sd, Boolean(f.ipsPreaviso))
  }
  if (antiguedad && !enPrueba && (porEmpleador || fallecimiento)) {
    const k = fallecimiento ? 0.5 : doble94 ? 2 : 1
    add(
      haberes,
      'indemnizacion',
      fallecimiento ? 'Indemnización a los herederos' : doble94 ? 'Indemnización doble' : 'Indemnización',
      `15 días × ${aniosIndemnizacion} ${aniosIndemnizacion === 1 ? 'año' : 'años'} × ${gs(sdProm)}${k === 2 ? ' × 2' : k === 0.5 ? ' ÷ 2' : ''}`,
      15 * aniosIndemnizacion * sdProm * k,
      Boolean(f.ipsIndemnizacion)
    )
  }
  if (f.modalidad === 'despido-injustificado' && f.fueroMaternal) {
    add(haberes, 'maternal', 'Acuerdo por fuero maternal', 'Monto acordado o fijado por sentencia', Number(f.acuerdoMaternal) || 0)
  }

  // Descuentos
  const baseIPS = haberes.filter((h) => h.ips).reduce((s, h) => s + h.monto, 0)
  if (f.afiliadoIPS) add(descuentos, 'ips', 'Aporte IPS', `${TASA_IPS} % de ${gs(baseIPS)}`, (baseIPS * TASA_IPS) / 100)
  if (antiguedad && !enPrueba && f.modalidad === 'renuncia' && !f.renunciaConPreaviso) {
    add(descuentos, 'preaviso-renuncia', 'Preaviso no cumplido', `Mitad de ${diasDePreaviso} días × ${gs(sd)}`, (diasDePreaviso * sd) / 2)
  }

  const resta = (key, concepto, detalle, v) => add(descuentos, key, concepto, detalle, Number(v) || 0)
  resta('anticipos', 'Anticipos de salario', '', f.anticipos)
  resta('judicial', 'Embargo o prestación alimentaria', 'Por orden judicial', f.descuentoJudicial)
  resta('otros-desc', 'Otros descuentos', 'Autorizados por escrito', f.otrosDescuentos)

  const avisos = []
  if (minimo && S > 0 && S < minimo) avisos.push(`El salario es menor al mínimo vigente a esa fecha (${gs(minimo)}). Solo corresponde en jornada parcial o actividades con mínimo propio.`)
  if (hijos > 0 && minimo && S > 2 * minimo) avisos.push(`Sin asignación familiar: el salario supera dos mínimos (${gs(2 * minimo)}, art. 263).`)
  if (hijos > 0 && fechasOk && !minimo) avisos.push('La asignación familiar no se calculó: no hay salario mínimo cargado para esa fecha.')
  if ((Number(f.otrosDescuentos) || 0) > S * 0.3) avisos.push('Las deudas con el empleador se descuentan hasta el 30 % de la remuneración mensual (art. 242).')
  const protegidos = haberes.filter((h) => ['preaviso', 'indemnizacion', 'aguinaldo'].includes(h.key)).reduce((t, h) => t + h.monto, 0)
  const totalHaberes = haberes.reduce((t, h) => t + h.monto, 0)
  if (descuentos.filter((d) => d.key !== 'ips').reduce((t, d) => t + d.monto, 0) > totalHaberes - protegidos && protegidos > 0) {
    avisos.push('Los descuentos alcanzan al preaviso, la indemnización o el aguinaldo. El preaviso y la indemnización no se compensan (art. 92) y el aguinaldo es inembargable (art. 245).')
  }
  if (estabilidad && f.modalidad === 'renuncia') avisos.push('Con estabilidad, una renuncia injustificada o intempestiva puede obligar al trabajador a indemnizar al empleador (art. 100). No se descuenta aquí.')
  if (f.modalidad === 'despido-injustificado' && f.fueroMaternal) avisos.push('El despido es nulo: hay inamovilidad hasta un año después del nacimiento o la adopción (Ley 5508/15, art. 15). La ley no fija una indemnización; cargá la acordada o la de la sentencia.')

  const totalDevengado = haberes.reduce((s, h) => s + h.monto, 0)
  const totalDescuentos = descuentos.reduce((s, h) => s + h.monto, 0)

  return {
    ...f,
    salarioDiario: Math.round(sd),
    antiguedad,
    fechasOk,
    enPrueba,
    estabilidad,
    pagaVacProp,
    avisos,
    diasPreaviso: diasDePreaviso,
    aniosIndemnizacion,
    haberes,
    descuentos,
    totalDevengado,
    totalDescuentos,
    neto: totalDevengado - totalDescuentos
  }
}

/** Liquidaciones guardadas con la versión anterior: se muestran con sus conceptos de entonces. */
export function conceptosDe(r) {
  if (!r) return { haberes: [], descuentos: [] }
  if (Array.isArray(r.haberes)) return { haberes: r.haberes, descuentos: r.descuentos || [] }
  const h = [
    ['Salario devengado', r.salarioDevengado],
    ['Horas extras', r.horasExtras],
    ['Aguinaldo proporcional', r.decimotercera],
    ['Vacaciones no gozadas', r.vacaciones],
    ['Bonificaciones', r.bonificaciones],
    ['Indemnización', r.indemnizacion],
    ['Preaviso', r.preaviso]
  ]
  const d = [
    ['Descuento AFP', r.descuentoAFP],
    ['Descuento IPS', r.descuentoIPS],
    ['Impuesto a la Renta', r.impuestoRenta]
  ]
  const lista = (xs) => xs.filter(([, m]) => m > 0).map(([concepto, monto]) => ({ concepto, monto, detalle: '' }))
  return { haberes: lista(h), descuentos: lista(d) }
}
