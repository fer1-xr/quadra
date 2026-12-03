/**
 * Balances en Excel con el formato del modelo de la RG 49/14 (Anexos 1 a 6), mejorado:
 * la misma cabecera de identificación en todas las hojas, la paleta de los demás informes,
 * fórmulas SUM en los rubros que agrupan y líneas de firma al pie.
 *  - Balance Impositivo: sumas y saldos con pase a inventario y resultados (hoja horizontal).
 *  - Anexos 1 y 2: comparativo con el ejercicio anterior o a 5 años o más.
 *  - Balance RG 49/14 completo: Anexos 1 a 6 en un solo libro.
 */
import { SUBTOTALES, periodoDe } from '../../services/balances'
import { COLUMNAS_ANEXO4, COLUMNAS_ANEXO6 } from '../../services/anexosRG49'
import { XL, descargarLibro, nuevoLibroExcel } from './estiloExcel'
import { nombreReporte } from '../../services/nombreArchivo'

const NUM = '#,##0;[Red]\\-#,##0;"-"'
const PIE = 'Generado con Quadra'

const col = (n) => {
  let s = ''
  let x = n
  while (x > 0) { const m = (x - 1) % 26; s = String.fromCharCode(65 + m) + s; x = Math.floor((x - 1) / 26) }
  return s
}
const redondo = (v) => Math.round(Number(v) || 0)

/* ── piezas de hoja ─────────────────────────────────────────── */

const estilo = (c, { size = 8, bold = false, italic = false, color = XL.tinta, fill, borde, h, v = 'middle', wrap = false, indent, numFmt } = {}) => {
  c.font = { name: 'Times New Roman', size, bold, italic, color: { argb: color } }
  if (fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fill } }
  if (borde) c.border = borde === true ? XL.bordes : borde
  c.alignment = { vertical: v, wrapText: wrap, ...(h ? { horizontal: h } : {}), ...(indent ? { indent } : {}) }
  if (numFmt) c.numFmt = numFmt
  return c
}

/** escribe y da estilo; si `hasta` es otra columna, une el rango de la fila */
const celda = (ws, r, c1, valor, est = {}, hasta = c1, filaHasta = r) => {
  if (hasta !== c1 || filaHasta !== r) ws.mergeCells(r, c1, filaHasta, hasta)
  const c = ws.getCell(r, c1)
  c.value = valor
  estilo(c, est)
  if (est.borde) for (let rr = r; rr <= filaHasta; rr++) for (let k = c1; k <= hasta; k++) ws.getCell(rr, k).border = est.borde === true ? XL.bordes : est.borde
  if (est.fill) for (let rr = r; rr <= filaHasta; rr++) for (let k = c1; k <= hasta; k++) ws.getCell(rr, k).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: est.fill } }
  return c
}

const tramos = (n, partes) => {
  const out = []
  let desde = 1
  partes.forEach((p, i) => {
    const hasta = i === partes.length - 1 ? n : Math.max(desde, desde + Math.round(n * p) - 1)
    out.push([desde, hasta])
    desde = hasta + 1
  })
  return out
}

/**
 * Cabecera del anexo, como en el modelo: título, recuadros 1 (contribuyente) y 2 (ejercicio),
 * y 3, 4 y 5 (representante, contador y auditor). Devuelve la primera fila libre.
 */
function cabecera(ws, n, { anexo, titulo, aviso, contribuyente, firmantes = {}, periodos, sinFirmantes, empresa }) {
  celda(ws, 1, 1, anexo.toUpperCase(), { size: 9, bold: true, color: XL.tinta3, h: 'center' }, n)
  celda(ws, 2, 1, titulo.toUpperCase(), { size: 13, bold: true, h: 'center', borde: { bottom: XL.doble } }, n)
  for (let k = 1; k <= n; k++) ws.getCell(2, k).border = { bottom: XL.doble }
  ws.getRow(1).height = 14
  ws.getRow(2).height = 22
  let r = 3
  if (aviso) {
    celda(ws, r, 1, aviso, { size: 8.5, bold: true, color: XL.avisoTexto, fill: XL.aviso, h: 'center' }, n)
    r++
  }
  r++
  // 1 y 2
  const [[i1, f1], [i2, f2]] = tramos(n, [0.62, 0.38])
  const rotulo = (rr, a, b, t) => celda(ws, rr, a, t.toUpperCase(), { size: 7, bold: true, color: XL.tinta3 }, b)
  const cab = (rr, a, b, t) => celda(ws, rr, a, t.toUpperCase(), { size: 7, bold: true, color: XL.tinta2, fill: XL.cabecera, borde: true, h: 'center', wrap: true }, b)
  const val = (rr, a, b, t, filaHasta = rr) => celda(ws, rr, a, t, { size: 8.5, borde: true, h: 'center', wrap: true }, b, filaHasta)
  rotulo(r, i1, f1, '1 - Identificación del contribuyente')
  rotulo(r, i2, f2, '2 - Ejercicio fiscal')
  r++
  cab(r, i1, f1 - 1, 'Razón social o nombres y apellidos')
  cab(r, f1, f1, 'Identificador RUC')
  const medio = i2 + Math.max(0, Math.floor((f2 - i2 + 1) / 2) - 1)
  cab(r, i2, medio, 'Desde')
  cab(r, medio + 1, f2, 'Hasta')
  r++
  const filasP = Math.max(1, periodos.length)
  val(r, i1, f1 - 1, contribuyente.razonSocial || '', r + filasP - 1)
  val(r, f1, f1, contribuyente.ruc || '', r + filasP - 1)
  periodos.forEach((p, k) => { val(r + k, i2, medio, p.desde); val(r + k, medio + 1, f2, p.hasta) })
  r += filasP + 1
  // 3, 4 y 5
  if (!sinFirmantes) {
    const [[a1, b1], [a2, b2], [a3, b3]] = tramos(n, [1 / 3, 1 / 3, 1 / 3])
    rotulo(r, a1, b1, '3 - Representante legal')
    rotulo(r, a2, b2, '4 - Identificación del contador')
    rotulo(r, a3, b3, '5 - Identificación del auditor')
    r++
    cab(r, a1, b1, 'Apellidos / nombres')
    cab(r, a2, b2 - 1, 'Apellidos / nombres'); cab(r, b2, b2, 'RUC')
    cab(r, a3, b3 - 1, 'Apellidos / nombres'); cab(r, b3, b3, 'RUC')
    r++
    const f = firmantes || {}
    val(r, a1, b1, f.representante || '')
    val(r, a2, b2 - 1, f.contador || ''); val(r, b2, b2, f.contadorRuc || '')
    val(r, a3, b3 - 1, f.auditor || ''); val(r, b3, b3, f.auditorRuc || '')
    r += 2
  }
  // 6: datos de la empresa
  if (empresa) {
    const f = firmantes || {}
    const [[e1, g1], [e2, g2], [e3, g3]] = tramos(n, [0.24, 0.34, 0.42])
    rotulo(r, 1, n, '6 - Datos de la empresa')
    r++
    cab(r, e1, g1, 'Tipo de sociedad'); cab(r, e2, g2, 'Actividad económica'); cab(r, e3, g3, 'Domicilio fiscal')
    r++
    val(r, e1, g1, f.tipoSociedad || ''); val(r, e2, g2, f.actividad || ''); val(r, e3, g3, f.domicilio || '')
    r += 2
  }
  return r
}

/** fila de títulos de la tabla: [{ t, desde, hasta }] */
const titulos = (ws, r, items, alto = 18) => {
  items.forEach(({ t, desde, hasta, h }) => celda(ws, r, desde, t.toUpperCase(), { size: 7.5, bold: true, fill: XL.cabecera, borde: true, h: h || 'center', wrap: true }, hasta))
  ws.getRow(r).height = alto
}

/** líneas de firma al pie: representante, contador y auditor */
function firmas(ws, r, n, f = {}) {
  const lista = [
    [f.representante, 'Representante legal'],
    [f.contador, `Contador/a${f.contadorRuc ? ` · RUC ${f.contadorRuc}` : ''}`],
    ...(f.auditor ? [[f.auditor, `Auditor/a${f.auditorRuc ? ` · RUC ${f.auditorRuc}` : ''}`]] : [])
  ]
  const partes = tramos(n, lista.map(() => 1 / lista.length))
  r += 3
  lista.forEach(([nombre, rol], i) => {
    const [a, b] = partes[i]
    celda(ws, r, a, nombre || ' ', { size: 8, bold: true, h: 'center', borde: { top: XL.fino } }, b)
    for (let k = a; k <= b; k++) ws.getCell(r, k).border = { top: XL.fino }
    celda(ws, r + 1, a, rol, { size: 7.5, color: XL.tinta2, h: 'center' }, b)
  })
  return r + 2
}

const pie = (ws, r, n) => celda(ws, r + 1, 1, PIE, { size: 7, color: XL.tinta3, h: 'right' }, n)

const nuevaHoja = (wb, nombre, { horizontal = false }) => {
  const ws = wb.addWorksheet(nombre, {
    pageSetup: { paperSize: 9, orientation: horizontal ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 } },
    views: [{ showGridLines: false }]
  })
  ws.headerFooter = { oddFooter: `&L&8${PIE}&R&8Página &P de &N` }
  return ws
}

const periodosDe = (anios, contribuyente) => (anios.length > 2
  ? [{ desde: periodoDe(anios[anios.length - 1], contribuyente).desde, hasta: periodoDe(anios[0], contribuyente).hasta }]
  : anios.map((a) => periodoDe(a, contribuyente)))

/* ── Balance Impositivo (sumas y saldos) ────────────────────── */

const CAMPOS_SS = ['debe', 'haber', 'sDebe', 'sHaber', 'activo', 'pasivo', 'perdidas', 'ganancias']

export function hojaSumasSaldos(wb, { ss, contribuyente, anio, firmantes }) {
  const n = 10
  const ws = nuevaHoja(wb, 'BALANCE IMPOSITIVO', { horizontal: true, n })
  ws.columns = [13, 40, 15, 15, 15, 15, 15, 15, 15, 15].map((width) => ({ width }))
  let r = cabecera(ws, n, { anexo: 'Balance Impositivo', titulo: 'Balance de Sumas y Saldos', contribuyente, firmantes, periodos: [periodoDe(anio, contribuyente)], empresa: true })
  titulos(ws, r, [
    { t: 'Código', desde: 1, hasta: 1 }, { t: 'Descripción', desde: 2, hasta: 2 },
    { t: 'Sumas', desde: 3, hasta: 4 }, { t: 'Saldos', desde: 5, hasta: 6 }, { t: 'Inventario', desde: 7, hasta: 8 }, { t: 'Resultados', desde: 9, hasta: 10 }
  ], 14)
  ws.mergeCells(r, 1, r + 1, 1)
  ws.mergeCells(r, 2, r + 1, 2)
  titulos(ws, r + 1, ['Debe', 'Haber', 'Debe', 'Haber', 'Activo', 'Pasivo', 'Pérdidas', 'Ganancias'].map((t, i) => ({ t, desde: 3 + i, hasta: 3 + i })), 14)
  const cabFila = r + 1
  ws.views = [{ state: 'frozen', ySplit: cabFila, showGridLines: false }]
  r += 2
  const primera = r
  ss.filas.forEach((f, i) => {
    const fondo = f.resultado ? XL.grupo : i % 2 ? XL.cebra : undefined
    celda(ws, r, 1, f.codigo, { fill: fondo, numFmt: '@' })
    celda(ws, r, 2, f.nombre, { fill: fondo, bold: !!f.resultado })
    CAMPOS_SS.forEach((k, j) => celda(ws, r, 3 + j, redondo(f[k]), { fill: fondo, numFmt: NUM, h: 'right', bold: !!f.resultado }))
    r++
  })
  celda(ws, r, 1, 'TOTALES', { bold: true, fill: XL.cabecera, borde: XL.bordeTotal }, 2)
  CAMPOS_SS.forEach((k, i) => {
    const L = col(3 + i)
    celda(ws, r, 3 + i, { formula: `SUM(${L}${primera}:${L}${r - 1})`, result: redondo(ss.total[k]) }, { bold: true, fill: XL.cabecera, borde: XL.bordeTotal, numFmt: NUM, h: 'right' })
  })
  r = firmas(ws, r + 1, n, firmantes)
  pie(ws, r, n)
  return ws
}

export async function excelSumasSaldos({ ss, contribuyente, anio, firmantes }) {
  const wb = await nuevoLibroExcel()
  hojaSumasSaldos(wb, { ss, contribuyente, anio, firmantes })
  await descargarLibro(wb, nombreReporte('Balance', 'Sumas y Saldos', contribuyente, String(anio)))
}

/* ── Anexos 1 y 2: el mismo diseño que el PDF ───────────────── */

/*
 * La hoja se arma sobre una rejilla en milímetros con las medidas del PDF
 * (A4, márgenes de 14 mm): los recuadros 1 a 5 con su separación, la tabla con
 * las mismas proporciones de columnas y las firmas centradas. Cada elemento
 * ocupa las columnas que caen entre sus bordes (celdas combinadas).
 */
const MM_POR_ANCHO = 1.9
const SEP = 4
const LETRA = 'Times New Roman'
const LINEA_FILA = { style: 'thin', color: { argb: 'FFDCE5F0' } }
const FILETE = { style: 'thin', color: { argb: XL.tinta } }
const FILETE_GRUESO = { style: 'medium', color: { argb: XL.tinta } }
const ROJO = 'FFD9534F'
const NUM12 = '#,##0;[Red]\-#,##0;0'

/** cortes en mm → columnas de Excel; rango(x0, x1) = [primera, última] */
function rejilla(W, cortes) {
  const xs = [...new Set([0, W, ...cortes.map((c) => Math.round(c * 10) / 10)])].filter((x) => x >= 0 && x <= W).sort((a, b) => a - b)
  const limpios = []
  xs.forEach((x) => {
    const ult = limpios[limpios.length - 1]
    if (ult === undefined || x - ult >= 1.5) limpios.push(x)
    else if (x === W && limpios.length > 1) limpios[limpios.length - 1] = W
  })
  const cerca = (x) => limpios.reduce((mejor, v, i) => (Math.abs(v - x) < Math.abs(limpios[mejor] - x) ? i : mejor), 0)
  return {
    n: limpios.length - 1,
    anchos: limpios.slice(1).map((x, i) => (x - limpios[i]) / MM_POR_ANCHO),
    rango: (x0, x1) => { const a = cerca(x0) + 1; return [a, Math.max(a, cerca(x1))] }
  }
}

const listaFirmas = (f = {}) => [
  { nombre: f.representante, rol: 'Representante legal' },
  { nombre: f.contador, rol: `Contador/a${f.contadorRuc ? ` · RUC ${f.contadorRuc}` : ''}` },
  ...(f.auditor ? [{ nombre: f.auditor, rol: `Auditor/a${f.auditorRuc ? ` · RUC ${f.auditorRuc}` : ''}` }] : [])
]

/** posiciones (mm) de los recuadros, de las columnas de la tabla y de las firmas */
function geometria({ horizontal, pesos, firmantes }) {
  const W = (horizontal ? 297 : 210) - 28
  const w1 = W * 0.6
  const caja1 = [0, (w1 * 3) / 4.15, w1]
  const caja2 = [w1 + SEP, (w1 + SEP + W) / 2, W]
  const w3 = (W - SEP * 2) / 3
  const conRuc = (x0) => [x0, x0 + (w3 * 1.7) / 2.7, x0 + w3]
  const caja3 = [0, w3]
  const caja4 = conRuc(w3 + SEP)
  const caja5 = conRuc(2 * (w3 + SEP))
  const suma = pesos.reduce((s, p) => s + p, 0)
  const cuerpo = [0]
  pesos.forEach((p) => cuerpo.push(cuerpo[cuerpo.length - 1] + (p / suma) * W))
  const lista = listaFirmas(firmantes)
  const wf = W / lista.length
  const firmas = lista.map((f, i) => {
    const cx = wf * i + wf / 2
    const h = Math.min(30, wf / 2 - 6)
    return { ...f, x: [cx - h, cx + h] }
  })
  const R = rejilla(W, [...caja1, ...caja2, ...caja3, ...caja4, ...caja5, ...cuerpo, ...firmas.flatMap((f) => f.x)])
  const columna = (i) => R.rango(cuerpo[i], cuerpo[i + 1])
  return { W, R, caja1, caja2, caja3, caja4, caja5, firmas, columna, n: R.n }
}

const fecha = () => new Date().toLocaleDateString('es-PY')

const hojaComoPdf = (wb, nombre, G, { horizontal, pie: textoPie, alto }) => {
  const ws = wb.addWorksheet(nombre, {
    pageSetup: {
      paperSize: 9, orientation: horizontal ? 'landscape' : 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: alto ? 1 : 0, horizontalCentered: true,
      margins: { left: 0.55, right: 0.55, top: 0.39, bottom: 0.6, header: 0.2, footer: 0.3 }
    },
    views: [{ showGridLines: false }]
  })
  const txt = String(textoPie).replace(/&/g, '&&')
  ws.headerFooter = { oddFooter: `&L&"${LETRA},Italic"&8&K6B7A90${txt} · Emitido el ${fecha()} con Quadra&R&"${LETRA},Italic"&8&K6B7A90Página &P de &N` }
  ws.columns = G.R.anchos.map((width) => ({ width }))
  return ws
}

/** fila con un filete (línea) a lo ancho, en el borde de abajo */
const filete = (ws, r, n, borde, alto) => {
  for (let k = 1; k <= n; k++) ws.getCell(r, k).border = { bottom: borde }
  ws.getRow(r).height = alto
}

/**
 * Título y recuadros 1 a 5 como en el PDF. Devuelve la primera fila libre.
 * periodos: [{ desde, hasta }]; sinFirmantes: solo los recuadros 1 y 2.
 */
function cabeceraComoPdf(ws, G, { anexo, titulo, aviso, contribuyente, firmantes = {}, periodos, sinFirmantes }) {
  const { n } = G
  const at = (x0, x1) => G.R.rango(x0, x1)
  filete(ws, 1, n, FILETE_GRUESO, 4)
  filete(ws, 2, n, FILETE, 2.4)
  celda(ws, 3, 1, anexo.toUpperCase(), { size: 9, bold: true, color: XL.tinta3, h: 'center', v: 'bottom' }, n)
  ws.getRow(3).height = 15
  celda(ws, 4, 1, titulo.toUpperCase(), { size: 15, bold: true, h: 'center' }, n)
  ws.getRow(4).height = 21
  let r = 5
  if (aviso) {
    ws.getRow(r).height = 3
    r++
    celda(ws, r, 1, aviso, { size: 8.5, bold: true, color: XL.avisoTexto, fill: XL.aviso, h: 'center' }, n)
    ws.getRow(r).height = 17
    r++
  }
  ws.getRow(r).height = 4
  r++
  const rotulo = (rr, [x0, x1], t) => { const [a, b] = at(x0, x1); celda(ws, rr, a, t.toUpperCase(), { size: 7, bold: true, color: XL.tinta3, v: 'bottom' }, b) }
  const cab = (rr, x0, x1, t) => { const [a, b] = at(x0, x1); celda(ws, rr, a, t.toUpperCase(), { size: 6.6, bold: true, color: XL.tinta2, fill: XL.cabecera, borde: true, h: 'center' }, b) }
  const val = (rr, x0, x1, t, hasta = rr) => { const [a, b] = at(x0, x1); celda(ws, rr, a, t, { size: 8.6, borde: true, h: 'center' }, b, hasta) }
  const pers = periodos.length ? periodos : [{ desde: '', hasta: '' }]
  const { caja1: c1, caja2: c2 } = G
  rotulo(r, [c1[0], c1[2]], '1 - Identificación del contribuyente')
  rotulo(r, [c2[0], c2[2]], '2 - Ejercicio fiscal')
  ws.getRow(r).height = 11
  r++
  cab(r, c1[0], c1[1], 'Razón social o nombres y apellidos')
  cab(r, c1[1], c1[2], 'Identificador RUC')
  cab(r, c2[0], c2[1], 'Desde')
  cab(r, c2[1], c2[2], 'Hasta')
  ws.getRow(r).height = 13
  r++
  val(r, c1[0], c1[1], contribuyente.razonSocial || '', r + pers.length - 1)
  val(r, c1[1], c1[2], contribuyente.ruc || '', r + pers.length - 1)
  pers.forEach((p, k) => { val(r + k, c2[0], c2[1], p.desde); val(r + k, c2[1], c2[2], p.hasta); ws.getRow(r + k).height = 17 })
  r += pers.length
  ws.getRow(r).height = 5
  r++
  if (!sinFirmantes) {
    const { caja3: c3, caja4: c4, caja5: c5 } = G
    const f = firmantes || {}
    rotulo(r, [c3[0], c3[1]], '3 - Representante legal')
    rotulo(r, [c4[0], c4[2]], '4 - Identificación del contador')
    rotulo(r, [c5[0], c5[2]], '5 - Identificación del auditor')
    ws.getRow(r).height = 11
    r++
    cab(r, c3[0], c3[1], 'Apellidos / nombres')
    cab(r, c4[0], c4[1], 'Apellidos / nombres'); cab(r, c4[1], c4[2], 'RUC')
    cab(r, c5[0], c5[1], 'Apellidos / nombres'); cab(r, c5[1], c5[2], 'RUC')
    ws.getRow(r).height = 13
    r++
    val(r, c3[0], c3[1], f.representante || '')
    val(r, c4[0], c4[1], f.contador || ''); val(r, c4[1], c4[2], f.contadorRuc || '')
    val(r, c5[0], c5[1], f.auditor || ''); val(r, c5[1], c5[2], f.auditorRuc || '')
    ws.getRow(r).height = 17
    r++
    ws.getRow(r).height = 5
    r++
  }
  filete(ws, r, n, FILETE, 3)
  filete(ws, r + 1, n, FILETE_GRUESO, 2.4)
  ws.getRow(r + 2).height = 10
  return r + 3
}

/** encabezado de la tabla: [{ t, i (columna de la geometría), der }] */
function titulosComoPdf(ws, G, r, items) {
  items.forEach(({ t, i, der }) => {
    const [a, b] = G.columna(i)
    celda(ws, r, a, t.toUpperCase(), { size: 7.6, bold: true, fill: XL.cabecera, h: der ? 'right' : 'left' }, b)
  })
  for (let k = 1; k <= G.n; k++) {
    const c = ws.getCell(r, k)
    c.border = { top: FILETE, bottom: XL.doble }
    c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XL.cabecera } }
  }
  ws.getRow(r).height = 18
}

/** estilo de una fila del cuerpo: fondo, negrita, líneas */
function filaComoPdf(ws, G, r, { fondo, total, alto = 15.5 }) {
  for (let k = 1; k <= G.n; k++) {
    const c = ws.getCell(r, k)
    if (fondo) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fondo } }
    c.border = total ? { top: FILETE, bottom: XL.doble } : { bottom: LINEA_FILA }
  }
  ws.getRow(r).height = alto
}

/** firmas como en el PDF: línea de 60 mm centrada, nombre y cargo debajo */
function firmasComoPdf(ws, G, r) {
  ws.getRow(r).height = 34
  G.firmas.forEach((f) => {
    const [a, b] = G.R.rango(f.x[0], f.x[1])
    for (let k = a; k <= b; k++) ws.getCell(r, k).border = { bottom: FILETE }
    celda(ws, r + 1, a, f.nombre || ' ', { size: 8.6, bold: true, h: 'center' }, b)
    celda(ws, r + 2, a, f.rol, { size: 7.8, color: XL.tinta2, h: 'center' }, b)
  })
  ws.getRow(r + 1).height = 13
  ws.getRow(r + 2).height = 12
  return r + 3
}

const ANEXO_12 = {
  balance: { hoja: 'Anexo 1 - Balance General', anexo: 'Anexo Nº 1', titulo: 'Balance General' },
  resultados: { hoja: 'Anexo 2 - Estado de Resultados', anexo: 'Anexo Nº 2', titulo: 'Estado de Resultados' }
}

const pesos12 = (ejercicios) => [1.15, ejercicios.length > 4 ? 3.6 : 4.4, ...ejercicios.map(() => 1.3)]
const horizontal12 = (ejercicios) => ejercicios.length > 3
const aviso12 = (ejercicios) => (ejercicios.length <= 2 && !ejercicios[0].cerrado ? `Falta el cierre para el ejercicio (${ejercicios[0].anio}).` : '')
const pieBalance = (contribuyente) => `Balance RG 49/14 · ${contribuyente.razonSocial || ''} · RUC ${contribuyente.ruc || ''}`

/**
 * Cuerpo del anexo con las filas de filasRG49. Devuelve Map(código → fila)
 * y la columna de cada ejercicio, para las fórmulas entre hojas.
 */
function cuerpo12(ws, G, r0, { filas, ejercicios, refResultado, estado }) {
  const filaDe = new Map()
  let r = r0
  filas.forEach((f) => { if (f.tipo === 'rubro') filaDe.set(f.codigo, r); r++ })
  r = r0
  const colAnio = (i) => col(G.columna(2 + i)[0])
  const muchos = ejercicios.length > 4
  const letra = muchos ? 7.2 : 8.2
  filas.forEach((f) => {
    if (f.tipo === 'blanco') { ws.getRow(r).height = 4.5; r++; return }
    if (f.tipo === 'texto') {
      const [a, b] = G.columna(1)
      celda(ws, r, a, f.texto, { size: letra, bold: true, color: XL.tinta2 }, b)
      filaComoPdf(ws, G, r, {})
      r++
      return
    }
    const total = f.codigo === '20' || (estado === 'balance' && ['01', '02', '03'].includes(f.codigo))
    const fondo = total ? (f.codigo === '20' ? XL.cabecera : XL.grupo) : f.nivel === 1 ? XL.grupo : undefined
    const negrita = total || f.negrita
    const tam = total ? letra + 0.4 : letra
    const [c0, c0b] = G.columna(0)
    const [c1, c1b] = G.columna(1)
    celda(ws, r, c0, f.codigo, { size: tam, bold: negrita, numFmt: '@' }, c0b)
    celda(ws, r, c1, f.nombre, { size: tam, bold: negrita, indent: total ? 0 : Math.max(0, f.nivel - 1) * 1.5 }, c1b)
    ejercicios.forEach((ej, i) => {
      const [a, b] = G.columna(2 + i)
      const L = colAnio(i)
      const valor = redondo(f.valores[i])
      const directo = redondo(ej.directo.get(f.codigo))
      let v = valor
      if (f.calculado) {
        v = { formula: SUBTOTALES[f.codigo].map(([s, cod], k) => `${k === 0 && s === '+' ? '' : s}${L}${filaDe.get(cod)}`).join(''), result: valor }
      } else if (f.codigo === '03.03.02' && refResultado) {
        v = { formula: `${directo ? `${directo}+` : ''}'${refResultado.hoja}'!${L}${refResultado.fila}`, result: valor }
      } else if (f.hijos.length) {
        const suma = `SUM(${f.hijos.map((h) => `${L}${filaDe.get(h)}`).join(',')})`
        v = { formula: directo ? `${suma}+${directo}` : suma, result: valor }
      }
      celda(ws, r, a, v, { size: tam, bold: negrita, numFmt: NUM12, h: 'right' }, b)
    })
    filaComoPdf(ws, G, r, { fondo, total })
    r++
  })
  return { filaDe, siguiente: r, colAnio }
}

function hojaAnexo12(wb, { estado, filas, ejercicios, contribuyente, firmantes, refResultado, inicio }) {
  const { hoja, anexo, titulo } = ANEXO_12[estado]
  const horizontal = horizontal12(ejercicios)
  const G = geometria({ horizontal, pesos: pesos12(ejercicios), firmantes })
  const ws = hojaComoPdf(wb, hoja, G, { horizontal, pie: pieBalance(contribuyente), alto: filas.length < 75 })
  const anios = ejercicios.map((e) => e.anio)
  const r = cabeceraComoPdf(ws, G, { anexo, titulo, aviso: aviso12(ejercicios), contribuyente, firmantes, periodos: periodosDe(anios, contribuyente) })
  titulosComoPdf(ws, G, r, [{ t: 'Código', i: 0 }, { t: 'Rubro', i: 1 }, ...anios.map((a, i) => ({ t: String(a), i: 2 + i, der: true }))])
  ws.views = [{ state: 'frozen', ySplit: r, showGridLines: false }]
  if (inicio && inicio !== r + 1) throw new Error('La fila de inicio de los anexos no coincide')
  const { filaDe, siguiente, colAnio } = cuerpo12(ws, G, r + 1, { filas, ejercicios, refResultado, estado })
  let fin = siguiente + 1
  if (estado === 'balance') {
    const difs = ejercicios.map((e) => redondo((e.tot.get('01') || 0) - (e.tot.get('02') || 0) - (e.tot.get('03') || 0)))
    if (difs.some(Boolean)) {
      celda(ws, fin, 1, `Diferencia Activo - Pasivo - Patrimonio neto: ${ejercicios.map((e, i) => `${e.anio}: ${difs[i].toLocaleString('es-PY')}`).join(' · ')}.`, { size: 8.4, color: XL.tinta2 }, G.n)
      ws.getCell(fin, 1).font = { name: LETRA, size: 8.4, italic: true, color: { argb: XL.tinta2 } }
      fin += 1
    }
  }
  firmasComoPdf(ws, G, fin)
  return { ws, filaDe, colAnio, primera: r + 1 }
}

/** fila donde empieza el cuerpo de un anexo 1/2: se arma la cabecera en un libro de prueba */
const filaInicio = (wb, { ejercicios, contribuyente, firmantes }) => {
  const prueba = new wb.constructor().addWorksheet('x')
  const G = geometria({ horizontal: horizontal12(ejercicios), pesos: pesos12(ejercicios), firmantes })
  return cabeceraComoPdf(prueba, G, { anexo: '', titulo: '', aviso: aviso12(ejercicios), contribuyente, firmantes, periodos: periodosDe(ejercicios.map((e) => e.anio), contribuyente) }) + 1
}

/**
 * Anexo 1 y Anexo 2 en el libro. `ejercicios`: el primero es el que se presenta.
 * Devuelve dónde quedó cada rubro del Anexo 2, para la hoja de liquidación.
 */
export function armarAnexos(wb, { ejercicios, filasBalance, filasResultados, contribuyente, firmantes }) {
  const inicio = filaInicio(wb, { ejercicios, contribuyente, firmantes })
  let r = inicio
  const filaRes = new Map()
  filasResultados.forEach((f) => { if (f.tipo === 'rubro') filaRes.set(f.codigo, r); r++ })
  hojaAnexo12(wb, { estado: 'balance', filas: filasBalance, ejercicios, contribuyente, firmantes, refResultado: { hoja: ANEXO_12.resultados.hoja, fila: filaRes.get('20') }, inicio })
  const res = hojaAnexo12(wb, { estado: 'resultados', filas: filasResultados, ejercicios, contribuyente, firmantes, inicio })
  return { hoja: ANEXO_12.resultados.hoja, filaDe: res.filaDe, colAnio: res.colAnio }
}

/* ── liquidación del IRE y destino del resultado ────────────── */

const PCT = '0.00%'

/**
 * Hoja «Liquidación IRE» con fórmulas: cada renglón se calcula desde los de arriba,
 * igual que el F500. Si una fórmula no reproduce el importe de Quadra (casillas poco
 * comunes: renta presunta, beneficios especiales, impuesto del exterior), va el importe.
 */
export function hojaLiquidacion(wb, { liq, anio, contribuyente, firmantes, refAnexo2 }) {
  const G = geometria({ horizontal: false, pesos: [1.3, 5.2, 1.5], firmantes })
  const ws = hojaComoPdf(wb, 'Liquidación IRE', G, { horizontal: false, pie: pieBalance(contribuyente), alto: true })
  let r = cabeceraComoPdf(ws, G, {
    anexo: 'Anexo al Estado de Resultados', titulo: 'Liquidación del IRE y destino del resultado',
    contribuyente, firmantes, periodos: [periodoDe(anio, contribuyente)]
  })
  const celdaDe = new Map()
  const [ci, cf] = G.columna(2)
  const L = col(ci)
  const ref = (id) => `${L}${celdaDe.get(id)}`
  const v = liq.valores

  const FORMULAS = {
    'liq.contable': () => (refAnexo2 ? [`'${refAnexo2.hoja}'!${refAnexo2.celda}`, v.contable] : null),
    'liq.fiscal': () => [`${ref('liq.contable')}+${ref('liq.ajustes')}`, v.contable + v.ajustes],
    'liq.compensada': () => [`-MIN(${ref('liq.perdidaAnterior')},MAX(ROUND(${ref('liq.fiscal')}*20%,0),0))`, -Math.min(v.perdidaAnterior, Math.max(Math.round(v.fiscal * 0.2), 0))],
    'liq.saldoPerdida': () => [`${ref('liq.perdidaAnterior')}+${ref('liq.compensada')}`, v.perdidaAnterior - v.compensada],
    'liq.renta': () => {
      const partes = [ref('liq.fiscal'), ref('liq.compensada'), celdaDe.has('liq.beneficios') && ref('liq.beneficios')].filter(Boolean)
      return [`MAX(${partes.join('+')},0)`, Math.max(v.fiscal - v.compensada - (liq.liquidacion.find((f) => f.id === 'beneficios') ? -liq.liquidacion.find((f) => f.id === 'beneficios').valor : 0), 0)]
    },
    'liq.impuesto': () => {
      const presunta = celdaDe.has('liq.presunta') ? `+${ref('liq.presunta')}` : ''
      const pres = liq.liquidacion.find((f) => f.id === 'presunta')?.valor || 0
      return [`ROUND((${ref('liq.renta')}${presunta})*10%,0)`, Math.round((v.renta + pres) * 0.1)]
    },
    'liq.saldo': () => {
      const ids = ['favorAnterior', 'retenciones', 'percepciones', 'anticipos', 'multa'].map((k) => `liq.${k}`).filter((k) => celdaDe.has(k))
      const neto = `${ref('liq.impuesto')}${ids.map((k) => `+${ref(k)}`).join('')}`
      const valor = liq.liquidacion.filter((f) => ['impuesto', 'favorAnterior', 'retenciones', 'percepciones', 'anticipos', 'multa'].includes(f.id)).reduce((s, f) => s + f.valor, 0)
      return v.aFavor > 0 ? [`MAX(-(${neto}),0)`, Math.max(-valor, 0)] : [`MAX(${neto},0)`, Math.max(valor, 0)]
    },
    'des.contable': () => [ref('liq.contable'), v.contable],
    'des.impuesto': () => [`-${ref('liq.impuesto')}`, -v.impuesto],
    'des.neto': () => [`${ref('des.contable')}+${ref('des.impuesto')}`, v.contable - v.impuesto],
    'des.reserva': () => [`-IF(${ref('des.neto')}>0,MIN(ROUND(${ref('des.neto')}*5%,0),${ref('des.topeReserva')}),0)`, -(v.neto > 0 ? Math.min(Math.round(v.neto * 0.05), v.topeReserva) : 0)],
    'des.distribuible': () => [`MAX(${ref('des.neto')}+${ref('des.reserva')},0)`, Math.max(v.neto - v.reserva, 0)]
  }

  const [r0a, r0b] = G.columna(0)
  const [r1a, r1b] = G.columna(1)
  titulosComoPdf(ws, G, r, [{ t: 'Ref.', i: 0 }, { t: 'Concepto', i: 1 }, { t: `Importe ${anio}`, i: 2, der: true }])
  r++
  const grupo = (t) => {
    celda(ws, r, 1, t.toUpperCase(), { size: 8.4, bold: true }, G.n)
    filaComoPdf(ws, G, r, { fondo: XL.grupo })
    r++
  }
  const renglon = (prefijo, f, extra = {}) => {
    const id = `${prefijo}.${f.id}`
    celdaDe.set(id, r)
    const total = f.tipo === 'total'
    const negrita = total || f.tipo === 'subtotal'
    const info = f.tipo === 'info'
    const color = info ? XL.tinta3 : XL.tinta
    const tam = total ? 8.6 : 8.2
    celda(ws, r, r0a, extra.ref ?? f.ref, { size: tam, bold: negrita, color, numFmt: extra.refFmt, h: 'left' }, r0b)
    celda(ws, r, r1a, f.texto, { size: tam, bold: negrita, color, wrap: true }, r1b)
    let valor = redondo(f.valor)
    const fx = extra.formula || FORMULAS[id]?.()
    if (fx && redondo(fx[1]) === valor) valor = { formula: fx[0], result: valor }
    celda(ws, r, ci, valor, { size: tam, bold: negrita, color, numFmt: NUM12, h: 'right' }, cf)
    filaComoPdf(ws, G, r, { fondo: f.tipo === 'subtotal' ? XL.grupo : total ? XL.cabecera : undefined, total, alto: f.texto.length > 70 ? 24 : 15.5 })
    r++
  }

  grupo(`Liquidación del Impuesto a la Renta Empresarial · ejercicio ${anio}`)
  liq.liquidacion.forEach((f) => renglon('liq', f))
  ws.getRow(r).height = 8
  r++
  grupo('Destino del resultado')
  liq.destino.forEach((f) => renglon('des', f))
  if (liq.distribucion.length) {
    ws.getRow(r).height = 8
    r++
    grupo('Distribución entre socios o accionistas')
    const ultimo = liq.distribucion.length - 1
    const cierra = Math.abs(liq.distribucion.reduce((s, d) => s + d.pct, 0) - 1) < 0.00001
    liq.distribucion.forEach((d, i) => {
      const primera = r - i
      const formula = cierra && i === ultimo && i > 0
        ? [`${ref('des.distribuible')}-SUM(${L}${primera}:${L}${r - 1})`, d.valor]
        : [`ROUND(${ref('des.distribuible')}*${col(r0a)}${r},0)`, Math.round(v.distribuible * d.pct)]
      renglon('soc', d, { ref: d.pct, refFmt: PCT, formula })
    })
  }
  if (liq.avisos.length) {
    r++
    liq.avisos.forEach((a) => {
      celda(ws, r, 1, a, { size: 8.4, color: XL.tinta2, wrap: true }, G.n)
      ws.getCell(r, 1).font = { name: LETRA, size: 8.4, italic: true, color: { argb: XL.tinta2 } }
      ws.getRow(r).height = a.length > 110 ? 24 : 13
      r++
    })
  }
  firmasComoPdf(ws, G, r + 1)
  return ws
}

export async function excelAnexos({ nombre, liquidacion, ...datos }) {
  const wb = await nuevoLibroExcel()
  const a2 = armarAnexos(wb, datos)
  if (liquidacion) {
    const fila = a2.filaDe.get('18')
    hojaLiquidacion(wb, {
      liq: liquidacion, anio: datos.ejercicios[0].anio, contribuyente: datos.contribuyente, firmantes: datos.firmantes,
      refAnexo2: fila ? { hoja: a2.hoja, celda: `${a2.colAnio(0)}${fila}` } : null
    })
  }
  await descargarLibro(wb, nombre)
}

/* ── Anexo 3: flujo de efectivo ─────────────────────────────── */

function hojaAnexo3(wb, { anexo3, ejercicios, contribuyente, firmantes }) {
  const anios = ejercicios.slice(0, 2).map((e) => e.anio)
  const n = 6 + anios.length
  const ws = nuevaHoja(wb, 'Anexo 3 - Flujo de Efectivo', { n })
  ws.columns = [12, 11, 9, 9, 9, 9, ...anios.map(() => 16)].map((width) => ({ width }))
  let r = cabecera(ws, n, { anexo: 'Anexo Nº 3', titulo: 'Estado de Flujo de Efectivo', contribuyente, firmantes, periodos: periodosDe(anios, contribuyente) })
  titulos(ws, r, [{ t: 'Concepto', desde: 1, hasta: 6, h: 'left' }, ...anios.map((a, i) => ({ t: String(a), desde: 7 + i, hasta: 7 + i, h: 'right' }))], 15)
  r++
  anexo3.filas.forEach((f) => {
    if (f.tipo === 'grupo') celda(ws, r, 1, f.texto, { bold: true, fill: XL.grupo }, n)
    else {
      const fuerte = f.tipo !== 'linea'
      const fondo = f.tipo === 'total' ? XL.cabecera : undefined
      const borde = f.tipo === 'total' ? XL.bordeTotal : f.tipo === 'subtotal' ? { top: XL.fino } : undefined
      celda(ws, r, 1, f.texto, { bold: fuerte, fill: fondo, borde, indent: fuerte ? 0 : 1 }, 6)
      f.valores.slice(0, anios.length).forEach((v, i) => celda(ws, r, 7 + i, redondo(v), { bold: fuerte, fill: fondo, borde, numFmt: NUM, h: 'right' }))
    }
    ws.getRow(r).height = 13
    r++
  })
  r = firmas(ws, r, n, firmantes)
  pie(ws, r, n)
}

/* ── Anexo 4: cambios del patrimonio neto ───────────────────── */

function hojaAnexo4(wb, { anexo4, ejercicios, contribuyente, firmantes }) {
  const anios = ejercicios.slice(0, 2).map((e) => e.anio)
  const n = 1 + COLUMNAS_ANEXO4.length
  const ws = nuevaHoja(wb, 'Anexo 4 - Cambios del PN', { horizontal: true, n })
  ws.columns = [46, ...COLUMNAS_ANEXO4.map(() => 16)].map((width) => ({ width }))
  let r = cabecera(ws, n, { anexo: 'Anexo Nº 4', titulo: 'Estado de Cambios del Patrimonio Neto', contribuyente, firmantes, periodos: periodosDe(anios, contribuyente) })
  titulos(ws, r, [
    { t: 'Cuentas', desde: 1, hasta: 1, h: 'left' }, { t: 'Capital', desde: 2, hasta: 2 }, { t: 'Reservas', desde: 3, hasta: 5 },
    { t: 'Resultados', desde: 6, hasta: 7 }, { t: 'Patrimonio neto', desde: 8, hasta: 8 }
  ], 14)
  ws.mergeCells(r, 1, r + 1, 1)
  titulos(ws, r + 1, COLUMNAS_ANEXO4.map((c, i) => ({ t: c.t, desde: 2 + i, hasta: 2 + i })), 14)
  r += 2
  anexo4.filas.forEach((f) => {
    if (f.tipo === 'grupo') celda(ws, r, 1, f.texto.toUpperCase(), { bold: true, fill: XL.grupo }, n)
    else {
      const fuerte = f.tipo !== 'linea'
      const fondo = f.tipo === 'total' ? XL.cabecera : f.tipo === 'saldo' ? XL.grupo : undefined
      const borde = f.tipo === 'total' ? XL.bordeTotal : undefined
      celda(ws, r, 1, f.texto, { bold: fuerte, fill: fondo, borde, indent: fuerte ? 0 : 1, wrap: true })
      COLUMNAS_ANEXO4.forEach((c, i) => celda(ws, r, 2 + i, redondo(f.valores[c.id]), { bold: fuerte || c.id === 'total', fill: fondo, borde, numFmt: NUM, h: 'right' }))
    }
    ws.getRow(r).height = 13
    r++
  })
  r = firmas(ws, r, n, firmantes)
  pie(ws, r, n)
}

/* ── Anexo 5: notas ─────────────────────────────────────────── */

const ANCHO_NOTAS = [12, 14, 14, 14, 14, 14, 14, 14]
const CARACTERES_FILA = 125

function hojaAnexo5(wb, { anexo5, ejercicios, contribuyente, firmantes }) {
  const anios = ejercicios.slice(0, 2).map((e) => e.anio)
  const n = ANCHO_NOTAS.length
  const ws = nuevaHoja(wb, 'Anexo 5 - Notas', { n })
  ws.columns = ANCHO_NOTAS.map((width) => ({ width }))
  let r = cabecera(ws, n, { anexo: 'Anexo Nº 5', titulo: 'Notas a los Estados Financieros', contribuyente, firmantes, periodos: periodosDe(anios, contribuyente) })
  const alto = (texto, chars = CARACTERES_FILA, size = 8) => Math.max(1, Math.ceil(String(texto || '').length / chars)) * (size + 4.5)
  let portada = true
  anexo5.bloques.forEach((b) => {
    if (portada) { if (b.t === 'salto') portada = false; return }
    switch (b.t) {
      case 'h1': r++; celda(ws, r, 1, b.text, { size: 10.5, bold: true, fill: XL.cabecera, borde: { bottom: XL.medio } }, n); ws.getRow(r).height = 18; r++; break
      case 'h2': celda(ws, r, 1, b.text, { size: 9.5, bold: true, color: XL.tinta2 }, n); ws.getRow(r).height = 15; r++; break
      case 'h3': celda(ws, r, 1, b.text, { size: 8.5, bold: true }, n); ws.getRow(r).height = alto(b.text, CARACTERES_FILA, 8.5); r++; break
      case 'p': celda(ws, r, 1, b.text, { bold: b.bold, wrap: true, v: 'top', h: b.align === 'center' ? 'center' : b.align === 'right' ? 'right' : 'justify' }, n); ws.getRow(r).height = alto(b.text); r++; break
      case 'espacio': case 'salto': r++; break
      case 'kv':
        b.filas.forEach(([k, v]) => {
          celda(ws, r, 1, k, { bold: true, fill: XL.grupo, borde: true }, 3)
          celda(ws, r, 4, v, { borde: true, wrap: true }, n)
          r++
        })
        r++
        break
      case 'tabla': {
        const suma = b.cols.reduce((s, c) => s + c.w, 0)
        let acc = 0
        let previo = 0
        const spans = b.cols.map((c, i) => {
          const desde = previo + 1
          acc += c.w
          const resto = b.cols.length - 1 - i
          const hasta = i === b.cols.length - 1 ? n : Math.min(n - resto, Math.max(desde, Math.round((acc / suma) * n)))
          previo = hasta
          return [desde, hasta]
        })
        const fila = (celdas, est) => {
          let alta = 1
          celdas.forEach((t, i) => {
            const [a, z] = spans[i]
            const num = b.cols[i].der && /^-?[\d.]+$/.test(String(t)) ? Number(String(t).replace(/\./g, '')) : null
            celda(ws, r, a, num ?? t, { ...est, borde: true, wrap: true, h: b.cols[i].der ? 'right' : 'left', ...(num != null ? { numFmt: NUM } : {}) }, z)
            alta = Math.max(alta, Math.ceil(String(t || '').length / ((z - a + 1) * 15)))
          })
          ws.getRow(r).height = alta * 12.5
          r++
        }
        if (b.cabecera) fila(b.cabecera.map((c) => String(c).toUpperCase()), { bold: true, fill: XL.cabecera, size: 7.5 })
        b.filas.forEach((f) => fila(f.celdas || f, { bold: !!f.negrita }))
        r++
        break
      }
      case 'firma':
        r += 2
        b.lineas.forEach((l, i) => { celda(ws, r, 3, l, { bold: i === 0, h: 'center', ...(i === 0 ? { borde: { top: XL.fino } } : {}) }, 6); r++ })
        break
      default:
    }
  })
  pie(ws, r, n)
}

/* ── Anexo 6: revalúo y depreciación ────────────────────────── */

function hojaAnexo6(wb, { anexo6, ejercicios, contribuyente, firmantes }) {
  const n = COLUMNAS_ANEXO6.length
  const ws = nuevaHoja(wb, 'Anexo 6 - Cuadro de Revalúo', { horizontal: true, n })
  ws.columns = COLUMNAS_ANEXO6.map((c) => ({ width: c.k === 'descripcion' ? 34 : c.monto ? 14 : 10 }))
  let r = cabecera(ws, n, { anexo: 'Anexo Nº 6', titulo: 'Cuadro de Revalúo y Depreciación de Bienes del Activo Fijo', contribuyente, firmantes, periodos: [periodoDe(ejercicios[0].anio, contribuyente)] })
  titulos(ws, r, COLUMNAS_ANEXO6.map((c, i) => ({ t: c.t, desde: 1 + i, hasta: 1 + i })), 48)
  ws.views = [{ state: 'frozen', ySplit: r, xSplit: 1, showGridLines: false }]
  r++
  const primera = r
  anexo6.filas.forEach((f, k) => {
    const fondo = k % 2 ? XL.cebra : undefined
    COLUMNAS_ANEXO6.forEach((c, i) => celda(ws, r, 1 + i, c.monto ? redondo(f[c.k]) : f[c.k], { fill: fondo, wrap: c.k === 'descripcion', numFmt: c.monto ? NUM : undefined, h: c.monto || c.der ? 'right' : undefined }))
    r++
  })
  if (!anexo6.filas.length) { celda(ws, r, 1, `Sin bienes del activo fijo cargados para el ejercicio ${ejercicios[0].anio}.`, { color: XL.tinta3 }, n); r++ }
  COLUMNAS_ANEXO6.forEach((c, i) => {
    const L = col(1 + i)
    const v = i === 0 ? 'TOTALES' : c.monto ? { formula: `SUM(${L}${primera}:${L}${Math.max(primera, r - 1)})`, result: redondo(anexo6.total[c.k]) } : ''
    celda(ws, r, 1 + i, v, { bold: true, fill: XL.cabecera, borde: XL.bordeTotal, numFmt: c.monto ? NUM : undefined, h: c.monto ? 'right' : undefined })
  })
  r = firmas(ws, r + 1, n, firmantes)
  pie(ws, r, n)
}

/* ── Balance RG 49/14 completo ──────────────────────────────── */

/** los seis anexos en un libro (una hoja por anexo, en el orden del modelo) */
export async function excelBalanceCompleto({ nombre, ...datos }) {
  const wb = await nuevoLibroExcel()
  armarAnexos(wb, datos)
  hojaAnexo3(wb, datos)
  hojaAnexo4(wb, datos)
  hojaAnexo5(wb, datos)
  hojaAnexo6(wb, datos)
  await descargarLibro(wb, nombre)
}
