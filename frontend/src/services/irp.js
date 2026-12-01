/**
 * QUADRA · Carga de ingresos y egresos del IRP
 * Clasificación de los comprobantes de contribuyentes con IRP por servicios
 * personales (Formulario 515) y por rentas y ganancias del capital (516):
 * a qué impuesto se imputa cada uno, qué documento lo respalda, quién compró
 * y a qué casilla va, según los instructivos de la DNIT.
 *
 * En el comprobante:
 *   imputaA       impuesto elegido en la carga ('irp-iva', 'irp', 'iva', 'capital', …)
 *   imputa        { iva, ire, irp, ninguno }: lo mismo, como lo trae el RG 90 de Marangatu
 *   subtipo       documento de respaldo (factura, liquidación de salario, extracto…)
 *   conceptoIrp   concepto del egreso o del ingreso
 *   destinoIrp    'personal' | 'actividad', en los conceptos que admiten los dos
 *   noGravado     parte del ingreso que el IRP exonera (aguinaldo, jubilación…)
 *   comprador     id del dependiente que compró; vacío = el contribuyente
 *   rubroCapital, distribucion   rubro del 516 e importe por casilla
 */
import { TIPOS, n0, totalesDe } from './contabilidad.js'

/* ── a quién le corresponde esta carga ──────────────────────── */

const activos = (c) => {
  const todos = Array.isArray(c?.impuestos) ? c.impuestos : []
  return c?.actividad && c.actividad !== 'todos' ? [c.actividad] : todos
}
export const tieneRsp = (imps) => (imps || []).some((i) => i === 'irp' || i === 'irp_rsp')
export const tieneRgc = (imps) => (imps || []).some((i) => i === 'irp' || i === 'irp_rgc')
const tieneIre = (imps) => (imps || []).some((i) => i.startsWith('ire'))

/** Cliente con IRP entre los impuestos con los que se ingresó (con la actividad IVA sola, si no lleva IRE). */
export const cargaIrp = (c) => {
  const todos = c?.impuestos || []
  if (!todos.some((i) => i.startsWith('irp'))) return false
  return activos(c).some((i) => i.startsWith('irp')) || (c?.actividad === 'iva' && !tieneIre(todos))
}

/** solo IRP (sin IRE a la vista): Compras y Ventas se llaman Egresos e Ingresos */
export const soloIrp = (c) => cargaIrp(c) && !activos(c).some((i) => i.startsWith('ire'))

/* ── imputación ─────────────────────────────────────────────── */

const IMPUTACIONES = [
  { id: 'irp-iva', label: 'IRP e IVA', si: (t) => t.rsp && t.iva, imputa: { iva: true, ire: false, irp: true, ninguno: false } },
  { id: 'irp', label: 'Solo IRP', si: (t) => t.rsp, imputa: { iva: false, ire: false, irp: true, ninguno: false } },
  { id: 'iva', label: 'Solo IVA', si: (t) => t.iva, imputa: { iva: true, ire: false, irp: false, ninguno: false } },
  { id: 'capital', label: 'Ganancia de capital', si: (t) => t.rgc, imputa: null },
  { id: 'ire-iva', label: 'IRE e IVA', si: (t) => t.ire && t.iva, imputa: { iva: true, ire: true, irp: false, ninguno: false } },
  { id: 'ire', label: 'Solo IRE', si: (t) => t.ire, imputa: { iva: false, ire: true, irp: false, ninguno: false } },
  { id: 'ninguno', label: 'No imputa', si: () => true, imputa: { iva: false, ire: false, irp: false, ninguno: true } }
]

const tiene = (imps) => ({ iva: (imps || []).includes('iva'), rsp: tieneRsp(imps), rgc: tieneRgc(imps), ire: tieneIre(imps) })

export const imputacionesPara = (imps) => IMPUTACIONES.filter((o) => o.si(tiene(imps)))
export const imputacionDefecto = (c) => {
  if (c?.actividad === 'irp_rgc') return 'capital'
  const ids = imputacionesPara(c?.impuestos).map((o) => o.id)
  const orden = soloIrp(c) ? ['irp-iva', 'irp', 'capital'] : ['ire-iva', 'ire', 'irp-iva', 'irp', 'capital']
  return orden.find((id) => ids.includes(id)) || 'ninguno'
}

/** marcas del RG 90 para la imputación elegida; la de capital lleva IVA si el contribuyente lo liquida */
export const marcasDe = (imputaA, imps) => (imputaA === 'capital'
  ? { iva: tiene(imps).iva, ire: false, irp: true, ninguno: false }
  : IMPUTACIONES.find((o) => o.id === imputaA)?.imputa || null)

/** imputación de un comprobante ya guardado (los importados la traen en sus marcas); '' = sin imputar */
export const imputacionDe = (d, imps) => {
  if (d.imputaA) return d.imputaA
  const i = d.imputa
  if (!i) return ''
  if (i.ninguno) return 'ninguno'
  const t = tiene(imps)
  if (i.irp) return !t.rsp && t.rgc ? 'capital' : i.iva ? 'irp-iva' : 'irp'
  if (i.ire) return i.iva ? 'ire-iva' : 'ire'
  return i.iva ? 'iva' : ''
}

/** va al IVA (libros y Formulario 120). Las ventas sin imputación elegida van siempre. */
export const imputaIva = (d) => (TIPOS[d.tipo]?.lado === 'venta' && !d.imputaA ? true : d.imputa?.iva !== false)
/** lo cargado con imputación propia que no va al IVA queda afuera de los libros Compras y Ventas */
export const enLibroIva = (d) => !d.imputaA || Boolean(d.imputa?.iva)

/**
 * Parte del IRP a la que va el comprobante: 'rsp' (515), 'rgc' (516) o null.
 * Lo que no se clasificó va al 515, salvo que el cliente solo tenga ganancia de capital.
 */
export const destinoIrp = (d, imps) => {
  if (d.imputaA) return d.imputaA === 'capital' ? 'rgc' : d.imputaA.startsWith('irp') ? 'rsp' : null
  if (d.imputa && (!d.imputa.irp || d.imputa.ninguno)) return null
  return tieneRgc(imps) && !tieneRsp(imps) ? 'rgc' : 'rsp'
}

/* ── documentos de respaldo ─────────────────────────────────── */

// timbrado: lleva timbrado y número 001-001-0000001 · unico: un solo importe, sin IVA discriminado
// soloIrp: no da crédito ni débito de IVA · cuenta: pide número de cuenta e institución · otro: pide qué documento es
// concepto: el que se propone al elegir el documento
export const SUBTIPOS = {
  compra: [
    { id: 'factura', label: 'Factura', timbrado: true, cdc: true },
    { id: 'autofactura', label: 'Autofactura', timbrado: true, cdc: true, unico: true },
    { id: 'boleta-venta', label: 'Boleta de venta', timbrado: true, cdc: true },
    { id: 'boleta-resimple', label: 'Boleta RESIMPLE', timbrado: true, cdc: true, unico: true },
    { id: 'salario', label: 'Liquidación de salarios', unico: true, soloIrp: true },
    { id: 'ips', label: 'Extracto de cuenta IPS', unico: true, soloIrp: true, concepto: 'APPAT' },
    { id: 'tarjeta', label: 'Extracto de tarjeta de crédito o débito', cuenta: true, soloIrp: true },
    { id: 'transferencia', label: 'Transferencia o giro bancario', cuenta: true, unico: true, soloIrp: true },
    { id: 'deposito', label: 'Boleta de depósito', cuenta: true, unico: true, soloIrp: true },
    { id: 'exterior', label: 'Comprobante del exterior legalizado', unico: true, soloIrp: true, concepto: 'EXTSE' },
    { id: 'entidad', label: 'Comprobante de entidad pública, religiosa o de beneficio público', unico: true },
    { id: 'ticket', label: 'Ticket de máquina registradora', timbrado: true, unico: true },
    { id: 'despacho', label: 'Despacho de importación' },
    { id: 'transporte', label: 'Boleta de transporte público de pasajeros', timbrado: true },
    { id: 'loteria', label: 'Boleto de lotería o juego de azar', timbrado: true, unico: true },
    { id: 'espectaculo', label: 'Entrada a espectáculo público', timbrado: true },
    { id: 'billetaje', label: 'Extracto de billetaje electrónico', unico: true, soloIrp: true },
    { id: 'otro', label: 'Otro comprobante de egreso', unico: true, otro: true }
  ],
  venta: [
    { id: 'factura', label: 'Factura', timbrado: true, cdc: true },
    { id: 'salario', label: 'Liquidación de salario', unico: true, soloIrp: true, concepto: 'HPRSP' },
    { id: 'otro', label: 'Otro comprobante de ingreso', unico: true, soloIrp: true, otro: true }
  ]
}

const FACTURA = { id: 'factura', label: 'Factura', timbrado: true, cdc: true }
export const subtipoDe = (d) => (SUBTIPOS[d?.tipo] || []).find((s) => s.id === d.subtipo) || FACTURA
/** nombre del documento: el del respaldo si no es una factura */
export const etiquetaDoc = (d) => {
  const s = subtipoDe(d)
  if (s.id === 'factura') return TIPOS[d.tipo]?.corto
  return (s.otro && d.otroDoc) || s.label
}

/** identificación de la otra parte cuando no tiene RUC */
export const IDENTIFICACIONES = [
  { id: 'ruc', label: 'RUC' },
  { id: 'ci', label: 'Cédula paraguaya' },
  { id: 'pasaporte', label: 'Pasaporte' },
  { id: 'ci-ext', label: 'Cédula extranjera' },
  { id: 'innominado', label: 'Innominado' },
  { id: 'diplomatica', label: 'Tarjeta diplomática' },
  { id: 'residencia', label: 'Carnet de residencia' },
  { id: 'otra', label: 'Otra' }
]

export const PARENTESCOS = ['Cónyuge', 'Hijo/a', 'Padre o madre', 'Abuelo/a', 'Suegro/a', 'Hermano/a', 'Otro']

/* ── conceptos ──────────────────────────────────────────────── */

// casilla del 515; null = se registra y no se deduce. `elige`: puede ser personal (16) o de la actividad (15)
export const EGRESOS = [
  {
    grupo: 'Gastos',
    items: [
      { id: 'GPERS', label: 'Personales y de familiares a cargo, en el país', casilla: 16, ayuda: 'Alimentación, vestimenta, salud, educación, alquiler y mantenimiento de la vivienda, hogar y esparcimiento.' },
      { id: 'GACT', label: 'Relacionados a la actividad gravada, en el país', casilla: 15 },
      { id: 'EXTSE', label: 'Salud o educación en el exterior', casilla: 17, ayuda: 'En el exterior solo se deducen salud y educación.' },
      { id: 'DONAC', label: 'Cuotas, aportes, diezmos y donaciones', casilla: 21, ayuda: 'Hasta el 5 % de los ingresos gravados del año.' },
      { id: 'PREST', label: 'Préstamos obtenidos antes de ser contribuyente: amortización e intereses', casilla: 16, elige: true },
      { id: 'CUOTA', label: 'Cuotas de financiaciones de bienes o servicios, con sus intereses', casilla: 16, elige: true, ayuda: 'Incluye las cuotas de la vivienda financiada.' },
      { id: 'RECPOS', label: 'Intereses y recargos de préstamos posteriores a ser contribuyente', casilla: 16, elige: true, ayuda: 'Cargá solo intereses, comisiones y recargos, sin el capital.' },
      { id: 'AUTO', label: 'Autovehículo (uno cada 3 años)', casilla: 18 },
      { id: 'ADQINM', label: 'Vivienda al contado (una cada 5 años)', casilla: 23, ayuda: 'Si es financiada, cargá las cuotas como financiación.' },
      { id: 'APPAT', label: 'Aporte patronal a la seguridad social (IPS)', casilla: 19 },
      { id: 'ASPSSPSP', label: 'Aporte a un sistema privado de seguridad social', casilla: 20 }
    ]
  },
  {
    grupo: 'Inversiones relacionadas a la actividad gravada',
    items: [
      { id: 'MEH', label: 'Muebles, equipos y herramientas', casilla: 15 },
      { id: 'INM-A', label: 'Inmuebles de la actividad: adquisición, construcción o mejoras', casilla: 15 },
      { id: 'EDU-A', label: 'Educación o capacitación para la actividad', casilla: 15 },
      { id: 'INVLF', label: 'Licencias, franquicias y similares', casilla: 15 },
      { id: 'ACCIONES', label: 'Compra de acciones o cuotas partes', casilla: null }
    ]
  },
  {
    grupo: 'Inversiones personales y de familiares a cargo',
    items: [
      { id: 'INM-P', label: 'Vivienda: construcción, remodelación o refacción', casilla: 16, ayuda: 'La compra al contado va como «Vivienda al contado».' },
      { id: 'EDU-P', label: 'Educación o capacitación personal', casilla: 16 },
      { id: 'SALUD', label: 'Salud', casilla: 16 },
      { id: 'COLOC', label: 'Colocaciones de dinero', casilla: null }
    ]
  }
]

// casilla del ingreso gravado y casilla de la parte no gravada
export const INGRESOS = [
  { id: 'HPRSP', label: 'Honorarios y otras remuneraciones por servicios personales', casilla: 12, exonerado: 10 },
  { id: 'OI', label: 'Otros ingresos gravados o no gravados por el IRP', casilla: 12, exonerado: 10 },
  { id: 'ICP', label: 'Ingresos como padre, tutor o curador', casilla: 13, exonerado: 11 },
  { id: 'DU', label: 'Dividendos y utilidades', casilla: null, ayuda: 'Pagan IDU por retención: se registra y no va al 515.' },
  { id: 'VO', label: 'Venta ocasional de inmuebles, títulos, acciones o cuotas', casilla: null, ayuda: 'Es ganancia de capital: imputalo a «Ganancia de capital» para que vaya al 516.' }
]

const EGRESO = new Map(EGRESOS.flatMap((g) => g.items.map((i) => [i.id, i])))
const INGRESO = new Map(INGRESOS.map((i) => [i.id, i]))
// clasificación anterior de las compras
const ANTERIOR = { personal: 'GPERS', exterior: 'EXTSE', autovehiculo: 'AUTO', donacion: 'DONAC', vivienda: 'ADQINM' }

/** concepto del comprobante (con la clasificación anterior si la tenía); '' = sin clasificar */
export const conceptoIrpDe = (d) => d.conceptoIrp || ANTERIOR[d.egresoIrp] || ''
export const conceptoPorId = (id, lado) => (lado === 'venta' ? INGRESO : EGRESO).get(id)
export const etiquetaConcepto = (d) => conceptoPorId(conceptoIrpDe(d), TIPOS[d.tipo]?.lado)?.label || ''

/** casilla del 515 de un egreso; null si no se deduce. Sin concepto, va a los de la actividad. */
export const casillaEgreso = (d) => {
  const c = EGRESO.get(conceptoIrpDe(d))
  if (!c) return 15
  return c.elige && d.destinoIrp === 'actividad' ? 15 : c.casilla
}
/** casillas del 515 de un ingreso: { gravado, exonerado } */
export const casillasIngreso = (d) => {
  const c = INGRESO.get(conceptoIrpDe(d)) || INGRESO.get('HPRSP')
  return { gravado: c.casilla, exonerado: c.exonerado ?? null }
}

export const hayDistribucion = (d) => Object.values(d.distribucion || {}).some((v) => n0(v))

/** comprobante del IRP sin concepto (los de capital, sin distribuir) */
export const sinClasificar = (d, imps) => {
  if (d.anulado || !['compra', 'venta', 'nd-compra', 'nd-venta'].includes(d.tipo)) return false
  const dest = destinoIrp(d, imps)
  if (dest === 'rgc') return !hayDistribucion(d)
  return dest === 'rsp' && !conceptoIrpDe(d)
}

/* ── importes ───────────────────────────────────────────────── */

/** el IVA de este egreso no es crédito fiscal: forma parte del gasto */
export const ivaEsCosto = (d) => TIPOS[d.tipo]?.lado === 'compra' && (d.imputa?.iva === false || d.gasto === 'exonerado')

/** importe para la renta: sin IVA si el contribuyente lo liquida y este comprobante lo imputa; si no, el total */
export const importeRenta = (d, conIva) => {
  const x = totalesDe(d)
  return conIva && !ivaEsCosto(d) ? x.base10 + x.base5 + x.ex : x.total
}

/* ── notas de crédito y débito ──────────────────────────────── */

/**
 * Las notas heredan la clasificación de la factura que ajustan; la distribución
 * del 516, en proporción a su importe. Devuelve los comprobantes ya completos.
 */
export const conHerencia = (docs) => {
  const facturas = new Map()
  docs.forEach((d) => { if (d.tipo === 'compra' || d.tipo === 'venta') facturas.set(`${d.tipo}|${d.numero}|${d.personaRuc}`, d) })
  return docs.map((d) => {
    if (!/^n[cd]-/.test(d.tipo) || !d.asociado) return d
    const f = facturas.get(`${TIPOS[d.tipo].lado}|${d.asociado}|${d.personaRuc}`)
    if (!f) return d
    const r = {
      ...d,
      imputaA: d.imputaA || f.imputaA,
      imputa: d.imputa || f.imputa,
      conceptoIrp: conceptoIrpDe(d) || conceptoIrpDe(f),
      destinoIrp: f.destinoIrp,
      gasto: d.gasto || f.gasto
    }
    if (hayDistribucion(f) && !hayDistribucion(d)) {
      const total = totalesDe(f).total
      const p = total ? totalesDe(d).total / total : 0
      r.distribucion = Object.fromEntries(Object.entries(f.distribucion).map(([k, v]) => [k, Math.round(n0(v) * p)]))
    }
    return r
  })
}

/* ── controles de la carga ──────────────────────────────────── */

const aniosEntre = (a, b) => Math.abs(new Date(`${a}T12:00:00`) - new Date(`${b}T12:00:00`)) / 31557600000
const enDias = (iso) => iso.split('-').reverse().join('/')

/** lo que conviene revisar de un egreso antes de guardarlo */
export const alertasEgreso = (d, otros) => {
  const out = []
  const c = conceptoIrpDe(d)
  const previo = (id, n) => d.fecha && otros.find((o) => !o.anulado && o.fecha && o.tipo === 'compra' && conceptoIrpDe(o) === id && aniosEntre(o.fecha, d.fecha) < n)
  const auto = c === 'AUTO' && previo('AUTO', 3)
  if (auto) out.push(`Ya hay un autovehículo del ${enDias(auto.fecha)}: se deduce uno cada 3 años.`)
  const casa = c === 'ADQINM' && previo('ADQINM', 5)
  if (casa) out.push(`Ya hay una vivienda al contado del ${enDias(casa.fecha)}: se deduce una cada 5 años.`)
  if (c === 'ADQINM' && d.condicion === 'credito') out.push('La vivienda a crédito no va a la casilla 23: cargá cada cuota como financiación.')
  if (d.comprador && c && casillaEgreso(d) === 15) out.push('Lo compró un dependiente: los egresos de familiares van como personales, no de la actividad.')
  return out
}
