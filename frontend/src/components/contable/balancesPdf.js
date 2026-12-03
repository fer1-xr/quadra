/**
 * Balances en PDF con la misma disposición que el Excel (modelo RG 49/14):
 * cabecera con los recuadros 1 a 5 (contribuyente, ejercicio fiscal, representante legal,
 * contador y auditor), los rubros con su código y una columna por ejercicio.
 *  - Anexos 1 y 2 (comparativo o a varios años)
 *  - Balance Impositivo (sumas y saldos), en hoja horizontal
 *  - Balance RG 49/14 completo: Anexos 1 a 6 en un solo documento
 * Usa las piezas y la paleta de todos los informes (pdf.js).
 */
import { nuevoPdf, tablaPdf, firmasPdf, piePdf, asegurar, paginaNueva, TINTA, TINTA_2, TINTA_3 } from './pdf'
import { PAPEL } from './libroPdf'
import { dibujarAnexo5 } from './anexo5'
import { periodoDe } from '../../services/balances'
import { nombreReporte } from '../../services/nombreArchivo'
import { gs } from '../../services/contabilidad'
import { COLUMNAS_ANEXO4, COLUMNAS_ANEXO6 } from '../../services/anexosRG49'

const M = 14
// los balances van en hoja lisa, sin cuadrícula
const LISO = { cuadricula: false }
const ancho = (doc) => doc.internal.pageSize.getWidth()
const num = (v) => gs(v)

/* ── cabecera de formulario ─────────────────────────────────── */

/** recuadro con rótulo, fila de títulos y filas de valores; devuelve la y de abajo */
const recuadro = (doc, x, y, w, { rotulo, cabs, filas, altoValor = 6 }) => {
  doc.setFont('times', 'bold')
  doc.setFontSize(7)
  doc.setTextColor(TINTA_3)
  doc.text(rotulo.toUpperCase(), x, y + 2.4)
  const top = y + 3.6
  const suma = cabs.reduce((s, c) => s + (c.w || 1), 0)
  const ws = cabs.map((c) => ((c.w || 1) / suma) * w)
  doc.setFillColor(PAPEL.cabecera)
  doc.rect(x, top, w, 4.6, 'F')
  doc.setFillColor('#ffffff')
  doc.rect(x, top + 4.6, w, altoValor * filas.length, 'F')
  doc.setDrawColor(PAPEL.regla)
  doc.setLineWidth(0.2)
  doc.rect(x, top, w, 4.6 + altoValor * filas.length)
  doc.line(x, top + 4.6, x + w, top + 4.6)
  let cx = x
  ws.forEach((wi, i) => {
    if (i) doc.line(cx, top, cx, top + 4.6 + altoValor * filas.length)
    doc.setFont('times', 'bold')
    doc.setFontSize(6.6)
    doc.setTextColor(TINTA_2)
    doc.text(doc.splitTextToSize(cabs[i].t.toUpperCase(), wi - 2)[0], cx + wi / 2, top + 3.2, { align: 'center' })
    filas.forEach((f, k) => {
      doc.setFont('times', 'normal')
      doc.setFontSize(8.6)
      doc.setTextColor(TINTA)
      doc.text(doc.splitTextToSize(String(f[i] ?? ''), wi - 2)[0] || '', cx + wi / 2, top + 4.6 + altoValor * k + altoValor / 2 + 1.2, { align: 'center' })
    })
    cx += wi
  })
  for (let k = 1; k < filas.length; k++) doc.line(x, top + 4.6 + altoValor * k, x + w, top + 4.6 + altoValor * k)
  return top + 4.6 + altoValor * filas.length
}

/**
 * Título del anexo y recuadros de identificación, como en el modelo.
 * periodos: [{ desde, hasta }]; sinFirmantes: solo contribuyente y ejercicio.
 */
export const encabezadoAnexo = (doc, { anexo, titulo, aviso, contribuyente, firmantes = {}, periodos, sinFirmantes, empresa }) => {
  const W = ancho(doc)
  const util = W - M * 2
  doc.setDrawColor(TINTA)
  doc.setLineWidth(0.45)
  doc.line(M, 10, W - M, 10)
  doc.setLineWidth(0.15)
  doc.line(M, 10.9, W - M, 10.9)
  doc.setFont('times', 'bold')
  doc.setFontSize(9)
  doc.setTextColor(TINTA_3)
  doc.text(anexo.toUpperCase(), W / 2, 15.6, { align: 'center' })
  doc.setFontSize(15)
  doc.setTextColor(TINTA)
  doc.text(titulo.toUpperCase(), W / 2, 22, { align: 'center' })
  let y = 25.5
  if (aviso) {
    doc.setFillColor('#fdf1dc')
    doc.rect(M, y, util, 6, 'F')
    doc.setFont('times', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor('#8a4b00')
    doc.text(aviso, W / 2, y + 4.1, { align: 'center' })
    y += 7.5
  }
  const gap = 4
  const w1 = util * 0.6
  const pers = periodos.map((p) => [p.desde, p.hasta])
  const b1 = recuadro(doc, M, y, w1, {
    rotulo: '1 - Identificación del contribuyente',
    cabs: [{ t: 'Razón social o nombres y apellidos', w: 3 }, { t: 'Identificador RUC', w: 1.15 }],
    filas: [[contribuyente.razonSocial || '', contribuyente.ruc || '']],
    altoValor: 6 * pers.length
  })
  recuadro(doc, M + w1 + gap, y, util - w1 - gap, { rotulo: '2 - Ejercicio fiscal', cabs: [{ t: 'Desde' }, { t: 'Hasta' }], filas: pers })
  y = b1 + 2
  if (!sinFirmantes) {
    const w3 = (util - gap * 2) / 3
    const f = firmantes || {}
    recuadro(doc, M, y, w3, { rotulo: '3 - Representante legal', cabs: [{ t: 'Apellidos / nombres' }], filas: [[f.representante || '']] })
    recuadro(doc, M + w3 + gap, y, w3, { rotulo: '4 - Identificación del contador', cabs: [{ t: 'Apellidos / nombres', w: 1.7 }, { t: 'RUC' }], filas: [[f.contador || '', f.contadorRuc || '']] })
    y = recuadro(doc, M + (w3 + gap) * 2, y, w3, { rotulo: '5 - Identificación del auditor', cabs: [{ t: 'Apellidos / nombres', w: 1.7 }, { t: 'RUC' }], filas: [[f.auditor || '', f.auditorRuc || '']] }) + 2
  }
  if (empresa) {
    const f = firmantes || {}
    y = recuadro(doc, M, y, util, {
      rotulo: '6 - Datos de la empresa',
      cabs: [{ t: 'Tipo de sociedad', w: 1.2 }, { t: 'Actividad económica', w: 1.7 }, { t: 'Domicilio fiscal', w: 2.1 }],
      filas: [[f.tipoSociedad || '', f.actividad || '', f.domicilio || '']]
    }) + 2
  }
  doc.setDrawColor(TINTA)
  doc.setLineWidth(0.15)
  doc.line(M, y + 1.2, W - M, y + 1.2)
  doc.setLineWidth(0.45)
  doc.line(M, y + 2, W - M, y + 2)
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

function anexo12(doc, { estado, filas, ejercicios, contribuyente, firmantes }) {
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
  return firmasPdf(doc, y + 2, firmasDe(firmantes))
}

const orientacion12 = (ejercicios) => (ejercicios.length > 3 ? 'landscape' : 'portrait')

/* ── liquidación del IRE y destino del resultado ────────────── */

const pct = (p) => `${(p * 100).toLocaleString('es-PY', { maximumFractionDigits: 2 })} %`

/** página con la liquidación del IRE (casillas del F500), el destino del resultado y el reparto */
export function liquidacionPdf(doc, { liq, anio, contribuyente, firmantes }) {
  let y = encabezadoAnexo(doc, {
    anexo: 'Anexo al Estado de Resultados', titulo: 'Liquidación del IRE y destino del resultado',
    contribuyente, firmantes, periodos: [periodoDe(anio, contribuyente)]
  })
  const cols = [{ t: 'Ref.', w: 1.3 }, { t: 'Concepto', w: 5.2 }, { t: `Importe ${anio}`, w: 1.5, der: true }]
  const cuerpo = []
  const estilos = []
  const grupo = (t) => { cuerpo.push([t.toUpperCase()]); estilos.push({ tipo: 'grupo' }) }
  const renglon = (f, ref = f.ref) => {
    cuerpo.push([ref, f.texto, num(f.valor)])
    estilos.push(f.tipo === 'total' ? { tipo: 'total', fondo: PAPEL.cabecera }
      : f.tipo === 'subtotal' ? { negrita: true, fondo: PAPEL.grupo }
        : f.tipo === 'info' ? { tono: TINTA_3 } : {})
  }
  const blanco = () => { cuerpo.push([]); estilos.push({ tipo: 'blanco' }) }
  grupo(`Liquidación del Impuesto a la Renta Empresarial · ejercicio ${anio}`)
  liq.liquidacion.forEach((f) => renglon(f))
  blanco(); blanco()
  grupo('Destino del resultado')
  liq.destino.forEach((f) => renglon(f))
  if (liq.distribucion.length) {
    blanco(); blanco()
    grupo('Distribución entre socios o accionistas')
    liq.distribucion.forEach((d) => renglon(d, pct(d.pct)))
  }
  y = tablaPdf(doc, y, { cols, filas: cuerpo, estilos, letra: 8.2 })
  liq.avisos.forEach((a) => { y = notaPdf(doc, y, a) })
  return firmasPdf(doc, y + 2, firmasDe(firmantes))
}

export function pdfAnexos12({ nombre, filasBalance, filasResultados, ejercicios, contribuyente, firmantes, liquidacion }) {
  const o = orientacion12(ejercicios)
  const doc = nuevoPdf(o, LISO)
  anexo12(doc, { estado: 'balance', filas: filasBalance, ejercicios, contribuyente, firmantes })
  paginaNueva(doc, o)
  anexo12(doc, { estado: 'resultados', filas: filasResultados, ejercicios, contribuyente, firmantes })
  if (liquidacion) {
    paginaNueva(doc, 'portrait')
    liquidacionPdf(doc, { liq: liquidacion, anio: ejercicios[0].anio, contribuyente, firmantes })
  }
  piePdf(doc, `Balance RG 49/14 · ${contribuyente.razonSocial || ''} · RUC ${contribuyente.ruc || ''}`)
  doc.save(`${nombre}.pdf`)
}

/* ── Balance Impositivo (sumas y saldos) ────────────────────── */

const CAMPOS_SS = ['debe', 'haber', 'sDebe', 'sHaber', 'activo', 'pasivo', 'perdidas', 'ganancias']

export function pdfSumasSaldos({ ss, contribuyente, anio, firmantes }) {
  const doc = nuevoPdf('landscape', LISO)
  let y = encabezadoAnexo(doc, { anexo: 'Balance Impositivo', titulo: 'Balance de Sumas y Saldos', contribuyente, firmantes, periodos: [periodoDe(anio, contribuyente)], empresa: true })
  const cols = [
    { t: 'Código', w: 1.05 },
    { t: 'Descripción', w: 3.4 },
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
