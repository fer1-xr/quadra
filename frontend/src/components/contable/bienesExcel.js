/**
 * Excel del registro de bienes del activo fijo (clientes de IVA, IRP e IRP-RGC):
 * encabezado con los datos del cliente, un bloque por tipo de activo con su subtotal
 * y el total general, con el valor de cada bien según su depreciación (el mismo cálculo
 * del cuadro de IRE). Una segunda hoja muestra la depreciación año por año.
 * Los importes llevan fórmulas para poder corregirlos en Excel.
 */
import { GRUPOS_ACTIVO, tipoActivoDe, depreciacionDe } from '../../services/tiposActivo'
import { faltaVfn2019, fechaCorta, n0 } from '../../services/contabilidad'
import { nombreReporte } from '../../services/nombreArchivo'

const solido = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } })
const AZUL = solido('FF12326B')
const AZUL_MEDIO = solido('FF2F5597')
const CELESTE = solido('FFD9E4F5')
const CEBRA = solido('FFF3F7FC')
const BLANCO = solido('FFFFFFFF')
const LINEA = { style: 'thin', color: { argb: 'FF9DB2D3' } }
const FUERTE = { style: 'medium', color: { argb: 'FF12326B' } }
const BORDES = { top: LINEA, left: LINEA, bottom: LINEA, right: LINEA }
const GS = '#,##0;[Red]-#,##0'
const VERDE = solido('FFE3F4EC')
const AMARILLO = solido('FFFFF2CC')

const columnas = (ejercicio) => [
  ['N.º', 6], ['Tipo de activo', 34], ['Descripción', 30], ['Identificación', 16], ['Ubicación', 22],
  ['Fecha de adquisición', 13], ['Valor de adquisición (Gs.)', 17], ['Vida útil (años)', 9], ['Años restantes', 10], ['% valor residual', 9],
  ['Valor residual (Gs.)', 16], [`Depreciación ${ejercicio} (Gs.)`, 16], ['Depreciación acumulada (Gs.)', 17], [`VALOR AL 31/12/${ejercicio} (Gs.)`, 18],
  ['Factura o escritura', 18], ['Estado', 10], ['Fecha de baja', 12], ['Observaciones', 26]
]
const N = 18
// columnas con importe: adquisición, residual, depreciación del ejercicio, acumulada y valor al cierre
const IMPORTES = [[7, 'G'], [11, 'K'], [12, 'L'], [13, 'M'], [14, 'N']]
const ACTUAL = 14
const ESTADO = 16
const CABECERA = 8

const fechaExcel = (iso) => {
  if (!iso) return null
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1))
}

/** hoja con título y datos del cliente, y las funciones para pintarla */
function nuevaHoja(wb, { nombre, titulo, cols, medio, contribuyente, ejercicio, filtro, hoy, congelar = 0 }) {
  const N = cols.length
  const ws = wb.addWorksheet(nombre, {
    pageSetup: {
      paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true,
      printTitlesRow: `${CABECERA}:${CABECERA}`, margins: { left: 0.3, right: 0.3, top: 0.4, bottom: 0.5, header: 0.2, footer: 0.2 }
    },
    headerFooter: { oddFooter: '&L&8Generado con Quadra&R&8Página &P de &N' },
    views: [{ state: 'frozen', xSplit: congelar, ySplit: CABECERA, showGridLines: false }]
  })
  ws.columns = cols.map(([, width]) => ({ width }))

  // estilo de las celdas c1..c2 de la fila r
  const pintar = (r, c1, c2, { fill, font, alignment, border = BORDES }) => {
    for (let c = c1; c <= c2; c++) {
      const x = ws.getCell(r, c)
      if (fill) x.fill = fill
      x.font = { name: 'Calibri', size: 10, ...font }
      x.alignment = { vertical: 'middle', wrapText: true, ...alignment }
      if (border) x.border = border
    }
  }
  const unir = (r, c1, c2, valor, estilo) => {
    ws.mergeCells(r, c1, r, c2)
    ws.getCell(r, c1).value = valor
    pintar(r, c1, c2, estilo)
  }
  const importe = (r, c, valor, numFmt = GS) => {
    const x = ws.getCell(r, c)
    x.value = valor
    x.numFmt = numFmt
    x.alignment = { vertical: 'middle', horizontal: 'right' }
  }

  // título
  unir(1, 1, N, titulo, { fill: AZUL, font: { size: 16, bold: true, color: { argb: 'FFFFFFFF' } }, alignment: { horizontal: 'center' } })
  ws.getRow(1).height = 32
  unir(2, 1, N, `Ejercicio fiscal ${ejercicio}${filtro ? ` · ${filtro}` : ''}`, { fill: AZUL_MEDIO, font: { size: 11, color: { argb: 'FFFFFFFF' } }, alignment: { horizontal: 'center' } })
  ws.getRow(2).height = 20

  // datos del cliente
  unir(3, 1, N, 'DATOS DEL CLIENTE', { fill: CELESTE, font: { bold: true, color: { argb: 'FF12326B' } }, alignment: { indent: 1 } })
  ws.getRow(3).height = 18
  const rotulo = { fill: CEBRA, font: { bold: true, size: 9, color: { argb: 'FF44546A' } }, alignment: { indent: 1 } }
  const dato = { fill: BLANCO, font: { bold: true }, alignment: { indent: 1, horizontal: 'left' } }
  ;[
    ['Razón social', contribuyente.razonSocial, 'RUC', contribuyente.ruc],
    ['Impuestos', contribuyente.impuestosLabel, 'Sucursal', contribuyente.sucursalLabel],
    ['Período', [contribuyente.apertura, contribuyente.cierre].filter(Boolean).map(fechaCorta).join(' al '), 'Fecha de emisión', hoy.toLocaleDateString('es-PY')]
  ].forEach(([t1, v1, t2, v2], i) => {
    const r = 4 + i
    unir(r, 1, 2, t1, rotulo)
    unir(r, 3, medio, v1 || '—', dato)
    unir(r, medio + 1, medio + 2, t2, rotulo)
    unir(r, medio + 3, N, v2 || '—', dato)
    ws.getRow(r).height = 19
  })
  ws.getRow(7).height = 8

  // encabezado de la tabla
  cols.forEach(([t], i) => { ws.getCell(CABECERA, i + 1).value = t })
  pintar(CABECERA, 1, N, { fill: AZUL, font: { bold: true, color: { argb: 'FFFFFFFF' } }, alignment: { horizontal: 'center' } })
  ws.getRow(CABECERA).height = 46
  return { ws, pintar, unir, importe }
}

/** hoja principal: cada bien con su valor al cierre del ejercicio */
function hojaBienes(wb, datos) {
  const { bienes, ejercicio } = datos
  const cols = columnas(ejercicio)
  const { ws, pintar, unir, importe } = nuevaHoja(wb, { ...datos, nombre: 'Bienes del activo fijo', titulo: 'REGISTRO DE BIENES DEL ACTIVO FIJO', cols, medio: 6, congelar: 3 })
  const lista = bienes.map((a) => ({ a, d: depreciacionDe(a, ejercicio) }))
  // importes de un bien, en el orden de IMPORTES
  const montos = ({ a, d }) => [n0(a.valorOrigen), d.ultima?.residual || 0, d.fila?.cuota || 0, d.ultima?.depCierre || 0, d.valor || 0]
  const sumas = (l) => l.map(montos).reduce((s, m) => s.map((x, i) => x + m[i]), [0, 0, 0, 0, 0])

  // un bloque por tipo de activo
  let r = CABECERA + 1
  let n = 0
  const subtotales = []
  GRUPOS_ACTIVO.forEach((g) => {
    const filas = lista.filter(({ a }) => tipoActivoDe(a).grupo === g.id)
    if (!filas.length) return
    unir(r, 1, N, g.label.toUpperCase(), { fill: AZUL_MEDIO, font: { bold: true, color: { argb: 'FFFFFFFF' } }, alignment: { indent: 1 } })
    ws.getRow(r).height = 20
    r++
    const desde = r
    filas.forEach((x, i) => {
      const { a, d } = x
      n++
      const sinDep = !d.vida
      const valores = [
        n, tipoActivoDe(a).label, a.descripcion, a.identificacion || '', a.ubicacion || '', fechaExcel(a.fechaAlta), null,
        sinDep ? 'No aplica' : d.vida, sinDep ? 'No aplica' : (d.fila ? d.fila.restantes : '—'), sinDep ? 'No aplica' : d.residualPct, null, null, null, null,
        a.comprobante || '', a.fechaBaja ? 'De baja' : 'Vigente', fechaExcel(a.fechaBaja), a.observaciones || ''
      ]
      valores.forEach((v, c) => { ws.getCell(r, c + 1).value = v })
      pintar(r, 1, N, { fill: i % 2 ? CEBRA : BLANCO })
      ;[1, 6, 8, 9, 10, ESTADO, 17].forEach((c) => { ws.getCell(r, c).alignment = { vertical: 'middle', horizontal: 'center', wrapText: true } })
      const m = montos(x)
      IMPORTES.forEach(([c], k) => importe(r, c, m[k]))
      if (!d.ultima) [11, 12, 13, ACTUAL].forEach((c) => importe(r, c, '—')) // adquirido después del ejercicio
      // valor = adquisición − depreciación acumulada (si no hubo revalúo ni baja)
      else if (!d.enBaja && m[0] - m[3] === m[4]) importe(r, ACTUAL, { formula: `G${r}-M${r}`, result: m[4] })
      ws.getCell(r, ACTUAL).fill = VERDE
      ws.getCell(r, ACTUAL).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0B5D43' } }
      ws.getCell(r, 6).numFmt = 'dd/mm/yyyy'
      ws.getCell(r, 10).numFmt = '0%'
      ws.getCell(r, 17).numFmt = 'dd/mm/yyyy'
      ws.getCell(r, ESTADO).font = { name: 'Calibri', size: 10, bold: true, color: { argb: a.fechaBaja ? 'FFB4372B' : 'FF0B8A63' } }
      // alto según el texto más largo de la fila
      const lineas = [1, 2, 3, 4, 14, 17].map((c) => Math.ceil(String(valores[c]).length / (cols[c][1] - 2)))
      ws.getRow(r).height = Math.max(20, Math.max(...lineas) * 14 + 4)
      r++
    })
    unir(r, 1, 6, `Subtotal ${g.label}`, { fill: CELESTE, font: { bold: true }, alignment: { horizontal: 'right', indent: 1 } })
    pintar(r, 7, N, { fill: CELESTE, font: { bold: true } })
    const st = sumas(filas)
    IMPORTES.forEach(([c, l], k) => importe(r, c, { formula: `SUM(${l}${desde}:${l}${r - 1})`, result: st[k] }))
    ws.getRow(r).height = 20
    subtotales.push(r)
    r++
  })

  // totales
  const ultima = r - 1
  const total = (texto, formula, results) => {
    const estilo = { fill: AZUL, font: { size: 11, bold: true, color: { argb: 'FFFFFFFF' } }, border: { ...BORDES, top: FUERTE, bottom: FUERTE } }
    unir(r, 1, 6, texto, { ...estilo, alignment: { horizontal: 'right', indent: 1 } })
    pintar(r, 7, N, estilo)
    IMPORTES.forEach(([c, l], k) => importe(r, c, { formula: formula(l), result: results[k] }, '#,##0'))
    ws.getRow(r).height = 24
    r++
  }
  const activos = (x) => `${x} ${x === 1 ? 'activo' : 'activos'}`
  const vigentes = lista.filter(({ a }) => !a.fechaBaja)
  total(`TOTAL GENERAL · ${activos(lista.length)}`, (l) => subtotales.map((x) => `${l}${x}`).join('+') || '0', sumas(lista))
  if (vigentes.length !== lista.length) {
    const rango = (l) => `${l}${CABECERA + 1}:${l}${ultima}`
    total(`TOTAL VIGENTE · ${activos(vigentes.length)}`, (l) => `SUMIF(${rango('P')},"Vigente",${rango(l)})`, sumas(vigentes))
  }

  r++
  const nota = (texto) => { unir(r, 1, N, texto, { font: { size: 8, italic: true, color: { argb: 'FF5B6B82' } }, border: null }); r++ }
  nota('Tipos de activo, vida útil y valor residual según el art. 31 del Anexo al Decreto 3182/2019, modificado por el Decreto 6105/2021. Los terrenos no se deprecian.')
  nota('Depreciación en línea recta con el método del cuadro de la RG 77/20: (valor − valor residual) ÷ vida útil, cuota entera desde el año de compra y proporcional a los meses en el año de baja. Es un valor fiscal de referencia, no una tasación de mercado.')
  if (lista.some(({ a, d }) => d.vida && faltaVfn2019(a))) nota('Los activos comprados antes de 2020 se deprecian desde su valor de adquisición, porque no tienen cargado el valor fiscal neto al 31/12/2019.')
  if (lista.some(({ d }) => d.enBaja)) nota('Los activos dados de baja figuran con valor 0 al cierre; su valor a la fecha de baja está en la hoja «Depreciación por año».')
}

/** hoja «Depreciación por año»: cada bien desde su compra hasta el fin de su vida útil */
function hojaPorAnio(wb, datos) {
  const { bienes, ejercicio } = datos
  const cols = [
    ['Ejercicio', 12], ['Años restantes', 12], ['Valor al inicio (Gs.)', 22], ['Valor residual (Gs.)', 20], ['Importe a depreciar (Gs.)', 22],
    ['Depreciación del año (Gs.)', 22], ['Depreciación acumulada (Gs.)', 22], ['VALOR AL CIERRE (Gs.)', 22], ['Situación', 26]
  ]
  const C = cols.length
  const { ws, pintar, unir, importe } = nuevaHoja(wb, { ...datos, nombre: 'Depreciación por año', titulo: 'DEPRECIACIÓN DE LOS BIENES AÑO POR AÑO', cols, medio: 4 })
  let r = CABECERA + 1
  GRUPOS_ACTIVO.forEach((g) => bienes.filter((a) => tipoActivoDe(a).grupo === g.id).forEach((a) => {
    const { filas, vida, residualPct } = depreciacionDe(a, ejercicio)
    const detalle = vida ? `${vida} años · residual ${Math.round(residualPct * 100)}%` : 'no se deprecia'
    unir(r, 1, C, `${a.descripcion}${a.identificacion ? ` (${a.identificacion})` : ''} · ${tipoActivoDe(a).label} · ${detalle} · adquirido el ${fechaCorta(a.fechaAlta)}`, { fill: AZUL_MEDIO, font: { bold: true, color: { argb: 'FFFFFFFF' } }, alignment: { indent: 1 } })
    ws.getRow(r).height = 22
    r++
    const primera = r
    filas.forEach((f, i) => {
      const actual = f.anio === ejercicio
      const situacion = f.baja ? `Baja el ${fechaCorta(a.fechaBaja)}` : actual ? 'Ejercicio del informe' : f.anio > ejercicio ? 'Proyectado' : !vida || f.cuota ? '' : 'Vida útil cumplida'
      pintar(r, 1, C, { fill: actual ? AMARILLO : i % 2 ? CEBRA : BLANCO, font: { bold: actual, ...(f.anio > ejercicio ? { italic: true, color: { argb: 'FF5B6B82' } } : {}) } })
      ws.getCell(r, 1).value = f.anio
      ws.getCell(r, 2).value = vida ? f.restantes : 'No aplica'
      ws.getCell(r, 9).value = situacion
      ;[1, 2, 9].forEach((c) => { ws.getCell(r, c).alignment = { vertical: 'middle', horizontal: 'center' } })
      // la fila anterior es el ejercicio inmediato anterior: se enlaza con fórmula
      const sigue = r > primera && filas[i - 1].anio === f.anio - 1
      importe(r, 3, sigue ? { formula: `H${r - 1}`, result: f.vfnAnterior } : f.vfnAnterior)
      importe(r, 4, f.residual)
      importe(r, 5, !vida ? 'No aplica' : f.conRevaluo ? f.base : { formula: `C${r}-D${r}`, result: f.base })
      importe(r, 6, f.cuota && f.proporcion === 1 ? { formula: `ROUND(E${r}/(B${r}+1),0)`, result: f.cuota } : f.cuota)
      importe(r, 7, sigue ? { formula: `G${r - 1}+F${r}`, result: f.depCierre } : { formula: `${f.depAnterior}+F${r}`, result: f.depCierre })
      importe(r, 8, vida ? { formula: `E${r}+D${r}-F${r}`, result: f.neto } : f.neto)
      if (!actual) ws.getCell(r, 8).fill = VERDE
      ws.getCell(r, 8).font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FF0B5D43' } }
      ws.getRow(r).height = 18
      r++
    })
    r++
  }))
}

export function armarBienes(ExcelJS, datos) {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Quadra'
  wb.calcProperties.fullCalcOnLoad = true
  const completo = { hoy: new Date(), ...datos }
  hojaBienes(wb, completo)
  hojaPorAnio(wb, completo)
  return wb
}

export async function excelBienes(datos) {
  const { default: ExcelJS } = await import('exceljs')
  const buf = await armarBienes(ExcelJS, datos).xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${nombreReporte('Activo fijo', 'Bienes del activo fijo', datos.contribuyente, String(datos.ejercicio))}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
