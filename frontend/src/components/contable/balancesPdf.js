/**
 * Balances en PDF con la misma disposición que el Excel (modelo RG 49/14):
 * encabezado compacto (contribuyente, ejercicio fiscal, representante legal,
 * contador y auditor), los rubros con su código y una columna por ejercicio.
 *  - Anexos 1 y 2 (comparativo o a varios años)
 *  - Balance Impositivo (sumas y saldos), en hoja horizontal
 *  - Balance RG 49/14 completo: Anexos 1 a 6 en un solo documento
 * Usa las piezas de todos los informes (pdf.js), en blanco y negro.
 */
import { nuevoPdf, tablaPdf, firmasPdf, piePdf, asegurar, paginaNueva, TINTA, TINTA_2, TINTA_3 } from './pdf'
import { PAPEL } from './libroPdf'
import { dibujarAnexo5 } from './anexo5'
import { periodoDe } from '../../services/balances'
import { nombreReporte } from '../../services/nombreArchivo'
import { gs } from '../../services/contabilidad'
import { COLUMNAS_ANEXO4, COLUMNAS_ANEXO6 } from '../../services/anexosRG49'

const M = 14
// los balances van en hoja lisa, sin cuadrícula, en blanco y negro con Helvetica (como el Excel)
const LISO = { cuadricula: false, blancoYNegro: true }
const ancho = (doc) => doc.internal.pageSize.getWidth()
const num = (v) => gs(v)

/* ── cabecera de formulario ─────────────────────────────────── */

/** renglón de la grilla del encabezado: títulos chicos arriba y los datos debajo */
const grilla = (doc, y, celdas, { filas = 1 } = {}) => {
  const util = ancho(doc) - M * 2
  const hCab = 4.2
  const hVal = 5.4
  doc.setDrawColor(PAPEL.regla)
  doc.setLineWidth(0.2)
  doc.setFillColor(PAPEL.cabecera)
  doc.rect(M, y, util, hCab, 'F')
  let x = M
  celdas.forEach((c) => {
    const w = c.w * util
    doc.rect(x, y, w, hCab + hVal * filas)
    doc.setFont('times', 'bold')
    doc.setFontSize(6.4)
    doc.setTextColor(TINTA_2)
    doc.text(doc.splitTextToSize(c.t.toUpperCase(), w - 2)[0], x + w / 2, y + 3, { align: 'center' })
    doc.setFont('times', 'normal')
    doc.setFontSize(8.4)
    doc.setTextColor(TINTA)
    const valores = Array.isArray(c.v) ? c.v : [c.v]
    const alto = c.unir ? hVal * filas : hVal
    valores.forEach((v, k) => {
      if (!c.unir && k) doc.line(x, y + hCab + hVal * k, x + w, y + hCab + hVal * k)
      doc.text(doc.splitTextToSize(String(v ?? ''), w - 2)[0] || '', x + w / 2, y + hCab + hVal * k + alto / 2 + 1.1, { align: 'center' })
    })
    x += w
  })
  doc.line(M, y + hCab, M + util, y + hCab)
  return y + hCab + hVal * filas
}

/**
 * Encabezado compacto: título en un renglón y una grilla con contribuyente, ejercicio,
 * representante, contador y auditor (las mismas columnas que el Excel).
 * periodos: [{ desde, hasta }]; sinFirmantes: solo contribuyente y ejercicio.
 */
export const encabezadoAnexo = (doc, { anexo, titulo, aviso, contribuyente, firmantes = {}, periodos, sinFirmantes, empresa }) => {
  const W = ancho(doc)
  doc.setFont('times', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(TINTA)
  doc.text(`${anexo} · ${titulo}`.toUpperCase(), W / 2, 14, { align: 'center' })
  doc.setDrawColor(TINTA)
  doc.setLineWidth(0.45)
  doc.line(M, 16, W - M, 16)
  let y = 18
  if (aviso) {
    doc.setFont('times', 'bold')
    doc.setFontSize(8)
    doc.setTextColor('#8a4b00')
    doc.text(aviso, W / 2, y + 3, { align: 'center' })
    y += 4.5
  }
  y += 1
  const pers = periodos.length ? periodos : [{ desde: '', hasta: '' }]
  const f = firmantes || {}
  y = grilla(doc, y, [
    { t: 'Razón social o nombres y apellidos', w: 0.5, v: contribuyente.razonSocial || '', unir: true },
    { t: 'RUC', w: 0.12, v: contribuyente.ruc || '', unir: true },
    { t: 'Ejercicio: desde', w: 0.19, v: pers.map((p) => p.desde) },
    { t: 'Hasta', w: 0.19, v: pers.map((p) => p.hasta) }
  ], { filas: pers.length })
  if (!sinFirmantes) {
    y = grilla(doc, y, [
      { t: 'Representante legal', w: 0.3, v: f.representante || '' },
      { t: 'Contador/a', w: 0.2, v: f.contador || '' },
      { t: 'RUC', w: 0.12, v: f.contadorRuc || '' },
      { t: 'Auditor/a', w: 0.19, v: f.auditor || '' },
      { t: 'RUC', w: 0.19, v: f.auditorRuc || '' }
    ])
  }
  if (empresa) {
    y = grilla(doc, y, [
      { t: 'Tipo de sociedad', w: 0.3, v: f.tipoSociedad || '' },
      { t: 'Actividad económica', w: 0.32, v: f.actividad || '' },
      { t: 'Domicilio fiscal', w: 0.38, v: f.domicilio || '' }
    ])
  }
  return y + 6
}

const firmasDe = (f = {}) => [
  { nombre: f.representante, rol: 'Representante legal' },
  { nombre: f.contador, rol: 'Contador/a', ruc: f.contadorRuc },
  f.auditor ? { nombre: f.auditor, rol: 'Auditor/a', ruc: f.auditorRuc } : null
]

const notaPdf = (doc, y, texto) => {
  doc.setFont('times', 'italic')
  doc.setFontSize(8.4)
  doc.setTextColor(TINTA_2)
  const lineas = doc.splitTextToSize(texto, ancho(doc) - M * 2)
  y = asegurar(doc, y, lineas.length * 4 + 2)
  doc.text(lineas, M, y)
  return y + lineas.length * 4 + 2
}

/* ── Anexos 1 y 2 ───────────────────────────────────────────── */

const ANEXOS_12 = {
  balance: { anexo: 'Anexo Nº 1', titulo: 'Balance General' },
  resultados: { anexo: 'Anexo Nº 2', titulo: 'Estado de Resultados' }
}

const periodosDe = (ejercicios, contribuyente) => (ejercicios.length > 2
  ? [{ desde: periodoDe(ejercicios[ejercicios.length - 1].anio, contribuyente).desde, hasta: periodoDe(ejercicios[0].anio, contribuyente).hasta }]
  : ejercicios.map((e) => periodoDe(e.anio, contribuyente)))

const avisoDe = (ejercicios) => (ejercicios.length <= 2 && !ejercicios[0].cerrado ? `Falta el cierre para el ejercicio (${ejercicios[0].anio}).` : '')

function anexo12(doc, { estado, filas, ejercicios, contribuyente, firmantes, liquidacion }) {
  const { anexo, titulo } = ANEXOS_12[estado]
  let y = encabezadoAnexo(doc, { anexo, titulo, aviso: avisoDe(ejercicios), contribuyente, firmantes, periodos: periodosDe(ejercicios, contribuyente) })
  const muchos = ejercicios.length > 4
  const cols = [
    { t: 'Código', w: 1.15 },
    { t: 'Rubro', w: muchos ? 3.6 : 4.4, sangria: true },
    ...ejercicios.map((e) => ({ t: String(e.anio), w: 1.3, der: true }))
  ]
  const cuerpo = []
  const estilos = []
  filas.forEach((f) => {
    if (f.tipo === 'blanco') { cuerpo.push([]); estilos.push({ tipo: 'blanco' }); return }
    if (f.tipo === 'texto') { cuerpo.push(['', f.texto]); estilos.push({ negrita: true, tono: TINTA_2 }); return }
    cuerpo.push([f.codigo, f.nombre, ...f.valores.map(num)])
    estilos.push(f.codigo === '20' || (estado === 'balance' && ['01', '02', '03'].includes(f.codigo))
      ? { tipo: 'total', fondo: f.codigo === '20' ? PAPEL.cabecera : PAPEL.grupo }
      : { negrita: f.negrita, sangria: Math.max(0, f.nivel - 1) * 3, fondo: f.nivel === 1 ? PAPEL.grupo : undefined })
  })
  y = tablaPdf(doc, y, { cols, filas: cuerpo, estilos, letra: muchos ? 7.2 : 8.2 })
  if (estado === 'balance') {
    const difs = ejercicios.map((e) => Math.round((e.tot.get('01') || 0) - (e.tot.get('02') || 0) - (e.tot.get('03') || 0)))
    if (difs.some(Boolean)) y = notaPdf(doc, y, `Diferencia Activo - Pasivo - Patrimonio neto: ${ejercicios.map((e, i) => `${e.anio}: ${num(difs[i])}`).join(' · ')}.`)
  }
  if (liquidacion) {
    // como en el Excel: debajo del Estado de Resultados, desde una página nueva
    paginaNueva(doc, orientacion12(ejercicios))
    y = bloqueLiquidacionPdf(doc, 18, { liq: liquidacion, anio: ejercicios[0].anio, pesos: cols.map((c) => c.w) })
  }
  return firmasPdf(doc, y + 2, firmasDe(firmantes))
}

const orientacion12 = (ejercicios) => (ejercicios.length > 3 ? 'landscape' : 'portrait')

/* ── liquidación del IRE y destino del resultado ────────────── */

const pct = (p) => `${(p * 100).toLocaleString('es-PY', { maximumFractionDigits: 2 })} %`

/**
 * Liquidación del IRE (casillas del F500), destino del resultado y reparto, con las
 * columnas del Anexo 2: código → referencia, rubro → concepto, ejercicio → importe.
 */
function bloqueLiquidacionPdf(doc, y, { liq, anio, pesos }) {
  const resto = pesos.slice(2).reduce((s, p) => s + p, 0)
  const cols = (t) => [{ t: 'Ref.', w: pesos[0] }, { t, w: pesos[1] }, { t: String(anio), w: pesos[2], der: true }, ...(resto > pesos[2] ? [{ t: '', w: resto - pesos[2] }] : [])]
  const seccion = (titulo, filas, ref = (f) => f.ref) => {
    y = tablaPdf(doc, y, {
      cols: cols(titulo),
      filas: filas.map((f) => [ref(f), f.texto, num(f.valor)]),
      estilos: filas.map((f) => (f.tipo === 'total' ? { tipo: 'total', fondo: PAPEL.cabecera }
        : f.tipo === 'subtotal' ? { negrita: true, fondo: PAPEL.grupo }
          : f.tipo === 'info' ? { tono: TINTA_3 } : {})),
      letra: 8
    })
  }
  seccion('Liquidación del Impuesto a la Renta Empresarial', liq.liquidacion)
  seccion('Destino del resultado', liq.destino)
  if (liq.distribucion.length) seccion('Distribución entre socios o accionistas', liq.distribucion, (d) => pct(d.pct))
  liq.avisos.forEach((a) => { y = notaPdf(doc, y, a) })
  return y
}

export function pdfAnexos12({ nombre, filasBalance, filasResultados, ejercicios, contribuyente, firmantes, liquidacion }) {
  const o = orientacion12(ejercicios)
  const doc = nuevoPdf(o, LISO)
  anexo12(doc, { estado: 'balance', filas: filasBalance, ejercicios, contribuyente, firmantes })
  paginaNueva(doc, o)
  anexo12(doc, { estado: 'resultados', filas: filasResultados, ejercicios, contribuyente, firmantes, liquidacion })
  piePdf(doc, `Balance RG 49/14 · ${contribuyente.razonSocial || ''} · RUC ${contribuyente.ruc || ''}`)
  doc.save(`${nombre}.pdf`)
}

/* ── Balance Impositivo (sumas y saldos) ────────────────────── */

const CAMPOS_SS = ['debe', 'haber', 'sDebe', 'sHaber', 'activo', 'pasivo', 'perdidas', 'ganancias']

export function pdfSumasSaldos({ ss, contribuyente, anio, firmantes }) {
  const doc = nuevoPdf('landscape', LISO)
  let y = encabezadoAnexo(doc, { anexo: 'Balance Impositivo', titulo: 'Balance de Sumas y Saldos', contribuyente, firmantes, periodos: [periodoDe(anio, contribuyente)], empresa: true })
  const cols = [
    { t: 'Código', w: 1.3 },
    { t: 'Descripción', w: 3.15 },
    ...['Debe', 'Haber', 'Debe', 'Haber', 'Activo', 'Pasivo', 'Pérdidas', 'Ganancias'].map((t) => ({ t, w: 1.2, der: true }))
  ]
  const supra = [{ t: '', span: 2 }, { t: 'Sumas', span: 2 }, { t: 'Saldos', span: 2 }, { t: 'Inventario', span: 2 }, { t: 'Resultados', span: 2 }]
  const filas = ss.filas.map((f) => [f.codigo, f.nombre, ...CAMPOS_SS.map((k) => (Math.round(f[k]) ? num(f[k]) : ''))])
  const estilos = ss.filas.map((f) => (f.resultado ? { negrita: true, fondo: PAPEL.grupo } : {}))
  filas.push(['', 'TOTALES', ...CAMPOS_SS.map((k) => num(ss.total[k]))])
  estilos.push({ tipo: 'total', fondo: PAPEL.cabecera })
  y = tablaPdf(doc, y, { cols, filas, estilos, supra, letra: 7.8 })
  firmasPdf(doc, y + 2, firmasDe(firmantes))
  piePdf(doc, `Balance Impositivo ${anio} · ${contribuyente.razonSocial || ''} · RUC ${contribuyente.ruc || ''}`)
  doc.save(`${nombreReporte('Balance', 'Sumas y Saldos', contribuyente, String(anio))}.pdf`)
}

/* ── Anexos 3, 4 y 6 ────────────────────────────────────────── */

const ESTILO_FILA = { grupo: { tipo: 'grupo' }, subtotal: { tipo: 'subtotal' }, saldo: { tipo: 'subtotal', fondo: PAPEL.grupo }, total: { tipo: 'total', fondo: PAPEL.cabecera } }

function anexo3(doc, { anexo3: a3, ejercicios, contribuyente, firmantes }) {
  let y = encabezadoAnexo(doc, { anexo: 'Anexo Nº 3', titulo: 'Estado de Flujo de Efectivo', contribuyente, firmantes, periodos: periodosDe(ejercicios.slice(0, 2), contribuyente) })
  const cols = [{ t: 'Concepto', w: 5, sangria: true }, ...ejercicios.slice(0, 2).map((e) => ({ t: String(e.anio), w: 1.35, der: true }))]
  y = tablaPdf(doc, y, {
    cols,
    filas: a3.filas.map((f) => (f.tipo === 'grupo' ? [f.texto] : [f.texto, ...f.valores.map(num)])),
    estilos: a3.filas.map((f) => ESTILO_FILA[f.tipo] || { sangria: 3 })
  })
  if (!a3.hay) y = notaPdf(doc, y, 'Sin movimientos de efectivo en los ejercicios presentados.')
  return firmasPdf(doc, y + 2, firmasDe(firmantes))
}

function anexo4(doc, { anexo4: a4, ejercicios, contribuyente, firmantes }) {
  let y = encabezadoAnexo(doc, { anexo: 'Anexo Nº 4', titulo: 'Estado de Cambios del Patrimonio Neto', contribuyente, firmantes, periodos: periodosDe(ejercicios.slice(0, 2), contribuyente) })
  const cols = [{ t: 'Cuentas', w: 2.6, sangria: true }, ...COLUMNAS_ANEXO4.map((c) => ({ t: c.t, w: 1.1, der: true }))]
  const supra = [{ t: '', span: 1 }, { t: 'Capital', span: 1 }, { t: 'Reservas', span: 3 }, { t: 'Resultados', span: 2 }, { t: 'Patrimonio neto', span: 1 }]
  y = tablaPdf(doc, y, {
    cols,
    supra,
    filas: a4.filas.map((f) => (f.tipo === 'grupo' ? [f.texto] : [f.texto, ...COLUMNAS_ANEXO4.map((c) => (Math.round(f.valores[c.id] || 0) ? num(f.valores[c.id]) : ''))])),
    estilos: a4.filas.map((f) => ESTILO_FILA[f.tipo] || { sangria: 2 }),
    letra: 7.2
  })
  return firmasPdf(doc, y + 2, firmasDe(firmantes))
}

function anexo6(doc, { anexo6: a6, ejercicios, contribuyente, firmantes }) {
  let y = encabezadoAnexo(doc, { anexo: 'Anexo Nº 6', titulo: 'Cuadro de Revalúo y Depreciación de Bienes del Activo Fijo', contribuyente, firmantes, periodos: [periodoDe(ejercicios[0].anio, contribuyente)] })
  const cols = COLUMNAS_ANEXO6.map((c) => ({ t: c.t, w: c.w || 1, der: c.der || c.monto }))
  const txt = (c, f) => (c.monto ? (Math.round(f[c.k] || 0) ? num(f[c.k]) : '') : String(f[c.k] ?? ''))
  const filas = a6.filas.map((f) => COLUMNAS_ANEXO6.map((c) => txt(c, f)))
  const estilos = a6.filas.map(() => ({}))
  filas.push(COLUMNAS_ANEXO6.map((c) => txt(c, a6.total)))
  estilos.push({ tipo: 'total', fondo: PAPEL.cabecera })
  y = tablaPdf(doc, y, { cols, filas, estilos, letra: 6.8, mayusculas: false })
  if (!a6.hay) y = notaPdf(doc, y, `Sin bienes del activo fijo cargados para el ejercicio ${ejercicios[0].anio}.`)
  return firmasPdf(doc, y + 2, firmasDe(firmantes))
}

/* ── Balance RG 49/14 completo ──────────────────────────────── */

/**
 * Los seis anexos en un PDF. datos: { filasBalance, filasResultados, ejercicios,
 * anexo3, anexo4, anexo5 (bloquesAnexo5), anexo6, contribuyente, firmantes, nombre }
 */
export function pdfBalanceCompleto(datos) {
  const { contribuyente, ejercicios, nombre } = datos
  const o = orientacion12(ejercicios)
  const doc = nuevoPdf(o, LISO)
  anexo12(doc, { ...datos, estado: 'balance', filas: datos.filasBalance })
  paginaNueva(doc, o)
  anexo12(doc, { ...datos, estado: 'resultados', filas: datos.filasResultados })
  paginaNueva(doc, 'portrait')
  anexo3(doc, datos)
  paginaNueva(doc, 'portrait')
  anexo4(doc, datos)
  paginaNueva(doc, 'portrait')
  const y = encabezadoAnexo(doc, { anexo: 'Anexo Nº 5', titulo: 'Notas a los Estados Financieros', contribuyente, firmantes: datos.firmantes, periodos: periodosDe(ejercicios.slice(0, 2), contribuyente) })
  dibujarAnexo5(doc, datos.anexo5, { y, margen: M, sinPortada: true })
  paginaNueva(doc, 'landscape')
  anexo6(doc, datos)
  piePdf(doc, `Balance RG 49/14 · Anexos 1 a 6 · ${contribuyente.razonSocial || ''} · RUC ${contribuyente.ruc || ''}`)
  doc.save(`${nombre}.pdf`)
}
