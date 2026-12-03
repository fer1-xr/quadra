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

const estilo = (c, { size = 8, bold = false, color = XL.tinta, fill, borde, h, v = 'middle', wrap = false, indent, numFmt } = {}) => {
  c.font = { name: 'Arial', size, bold, color: { argb: color } }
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
function cabecera(ws, n, { anexo, titulo, aviso, contribuyente, firmantes = {}, periodos, sinFirmantes }) {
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
  let r = cabecera(ws, n, { anexo: 'Balance de sumas y saldos', titulo: 'Balance Impositivo', contribuyente, firmantes, periodos: [periodoDe(anio, contribuyente)] })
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
  await descargarLibro(wb, `Balance impositivo ${contribuyente.ruc || ''} ${anio}`)
}

/* ── Anexos 1 y 2 ───────────────────────────────────────────── */

/**
 * Cuerpo del anexo: código en A, rubro en B:F y un año por columna desde G.
 * Devuelve Map(código → fila) para referenciar el resultado desde la otra hoja.
 */
function cuerpo12(ws, r0, { filas, ejercicios, refResultado, estado }) {
  const filaDe = new Map()
  let r = r0
  filas.forEach((f) => { if (f.tipo === 'rubro') filaDe.set(f.codigo, r); r++ })
  r = r0
  const n = 6 + ejercicios.length
  filas.forEach((f) => {
    if (f.tipo === 'texto') celda(ws, r, 2, f.texto, { bold: true, color: XL.tinta2 }, 6)
    else if (f.tipo === 'rubro') {
      const total = f.codigo === '20' || (estado === 'balance' && ['01', '02', '03'].includes(f.codigo))
      const fondo = total ? XL.cabecera : f.nivel === 1 ? XL.grupo : undefined
      const borde = total ? XL.bordeTotal : undefined
      celda(ws, r, 1, f.codigo, { bold: f.negrita, fill: fondo, borde, numFmt: '@' })
      celda(ws, r, 2, f.nombre, { bold: f.negrita, fill: fondo, borde, indent: Math.max(0, f.nivel - 1) }, 6)
      ejercicios.forEach((ej, i) => {
        const L = col(7 + i)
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
        celda(ws, r, 7 + i, v, { bold: f.negrita, fill: fondo, borde, numFmt: NUM, h: 'right' })
      })
    }
    ws.getRow(r).height = f.tipo === 'blanco' ? 6 : 12.5
    r++
  })
  return { filaDe, siguiente: r, n }
}

const ANEXO_12 = {
  balance: { hoja: 'Anexo 1 - Balance General', anexo: 'Anexo Nº 1', titulo: 'Balance General' },
  resultados: { hoja: 'Anexo 2 - Estado de Resultados', anexo: 'Anexo Nº 2', titulo: 'Estado de Resultados' }
}

function hojaAnexo12(wb, { estado, filas, ejercicios, contribuyente, firmantes, refResultado, inicio }) {
  const { hoja, anexo, titulo } = ANEXO_12[estado]
  const n = 6 + ejercicios.length
  const ws = nuevaHoja(wb, hoja, { horizontal: ejercicios.length > 3, n })
  ws.columns = [12, 11, 9, 9, 9, 9, ...ejercicios.map(() => 16)].map((width) => ({ width }))
  const anios = ejercicios.map((e) => e.anio)
  const aviso = ejercicios.length <= 2 && !ejercicios[0].cerrado ? `Falta el cierre para el ejercicio (${ejercicios[0].anio}).` : ''
  const r = cabecera(ws, n, { anexo, titulo, aviso, contribuyente, firmantes, periodos: periodosDe(anios, contribuyente) })
  titulos(ws, r, [{ t: 'Código', desde: 1, hasta: 1 }, { t: 'Rubro', desde: 2, hasta: 6, h: 'left' }, ...anios.map((a, i) => ({ t: String(a), desde: 7 + i, hasta: 7 + i, h: 'right' }))], 15)
  ws.views = [{ state: 'frozen', ySplit: r, showGridLines: false }]
  if (inicio && inicio !== r + 1) throw new Error('La fila de inicio de los anexos no coincide')
  const { filaDe, siguiente } = cuerpo12(ws, r + 1, { filas, ejercicios, refResultado, estado })
  let fin = siguiente
  if (estado === 'balance') {
    fin++
    celda(ws, fin, 2, { formula: `IF(SUMPRODUCT(ABS(${col(7)}${fin}:${col(n)}${fin}))<>0,"DIFERENCIA  [ACTIVO - PASIVO - PATRIMONIO NETO]","Control: Activo = Pasivo + Patrimonio neto")`, result: '' }, { size: 7.5, color: XL.tinta3 }, 6)
    ejercicios.forEach((ej, i) => {
      const L = col(7 + i)
      const dif = redondo((ej.tot.get('01') || 0) - (ej.tot.get('02') || 0) - (ej.tot.get('03') || 0))
      celda(ws, fin, 7 + i, { formula: `${L}${filaDe.get('01')}-${L}${filaDe.get('02')}-${L}${filaDe.get('03')}`, result: dif }, { size: 7.5, color: XL.tinta3, numFmt: NUM, h: 'right' })
    })
  }
  fin = firmas(ws, fin + 1, n, firmantes)
  pie(ws, fin, n)
  return { ws, filaDe, primera: r + 1 }
}

/** fila donde empieza el cuerpo de un anexo 1/2: se arma la cabecera en un libro de prueba */
const filaInicio = (wb, { ejercicios, contribuyente, firmantes }) => {
  const prueba = new wb.constructor().addWorksheet('x')
  const aviso = ejercicios.length <= 2 && !ejercicios[0].cerrado ? 'aviso' : ''
  return cabecera(prueba, 6 + ejercicios.length, { anexo: '', titulo: '', aviso, contribuyente, firmantes, periodos: periodosDe(ejercicios.map((e) => e.anio), contribuyente) }) + 1
}

/**
 * Anexo 1 y Anexo 2 en el libro. `ejercicios`: el primero es el que se presenta.
 */
export function armarAnexos(wb, { ejercicios, filasBalance, filasResultados, contribuyente, firmantes }) {
  const inicio = filaInicio(wb, { ejercicios, contribuyente, firmantes })
  let r = inicio
  const filaRes = new Map()
  filasResultados.forEach((f) => { if (f.tipo === 'rubro') filaRes.set(f.codigo, r); r++ })
  hojaAnexo12(wb, { estado: 'balance', filas: filasBalance, ejercicios, contribuyente, firmantes, refResultado: { hoja: ANEXO_12.resultados.hoja, fila: filaRes.get('20') }, inicio })
  hojaAnexo12(wb, { estado: 'resultados', filas: filasResultados, ejercicios, contribuyente, firmantes, inicio })
  return wb
}

export async function excelAnexos({ nombre, ...datos }) {
  const wb = await nuevoLibroExcel()
  armarAnexos(wb, datos)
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
