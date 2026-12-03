/**
 * QUADRA · estilo común de los informes en Excel: la misma paleta que los PDF
 * (tinta azul noche, cabecera verde agua, filas de grupo y totales con doble línea).
 * Lo usan los balances (balancesExcel.js) y todas las planillas sueltas (exportarHojas).
 */
import { PAPEL } from './libroPdf'

const argb = (hex) => `FF${hex.replace('#', '').toUpperCase()}`

const fino = { style: 'thin', color: { argb: argb(PAPEL.regla) } }
const medio = { style: 'medium', color: { argb: argb(PAPEL.tinta) } }

export const XL = {
  tinta: argb(PAPEL.tinta),
  tinta2: argb(PAPEL.tinta2),
  tinta3: argb(PAPEL.tinta3),
  cabecera: argb(PAPEL.cabecera),
  grupo: argb(PAPEL.grupo),
  cebra: 'FFFAFCFB',
  aviso: 'FFFDF1DC',
  avisoTexto: 'FF8A4B00',
  fino,
  medio,
  doble: { style: 'double', color: { argb: argb(PAPEL.tinta) } },
  bordes: { top: fino, left: fino, bottom: fino, right: fino },
  bordeTotal: { top: { style: 'thin', color: { argb: argb(PAPEL.tinta) } }, bottom: { style: 'double', color: { argb: argb(PAPEL.tinta) } } }
}

export const nuevoLibroExcel = async () => {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Quadra'
  wb.calcProperties.fullCalcOnLoad = true
  return wb
}

export const nombreArchivo = (nombre) => nombre.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()

export async function descargarLibro(wb, nombre) {
  const buf = await wb.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${nombreArchivo(nombre)}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/* ── planillas sueltas con el estilo de los informes ────────── */

// columnas que son números pero no importes (no llevan separador de miles)
const NO_MONTO = /timbrado|ruc|n[uú]mero|nro|c[oó]digo|a[nñ]o|cdc|asiento|folio|cantidad|casilla|orden|d[ií]as|porcentaje|\(%\)|coef|tasa|mes\b/i
const TOTAL = /^(totales?|total general|diferencia|saldo|resultado)/i
const vacia = (f) => !f || f.every((v) => v === '' || v == null)
const textos = (f) => (f || []).filter((v) => typeof v === 'string' && v.trim()).length

/**
 * Hoja a partir de filas (arrays): las primeras filas hasta la primera vacía son el
 * encabezado (título y datos del contribuyente); la siguiente fila con dos o más textos
 * es la cabecera de columnas; las filas con «Total…» o «Diferencia» van como totales.
 */
export function hojaEstilo(wb, nombre, filas) {
  const ws = wb.addWorksheet(nombre.replace(/[\\/?*[\]:]/g, ' ').slice(0, 31) || 'Hoja', {
    pageSetup: { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
    views: [{ showGridLines: false }]
  })
  const nCols = Math.max(1, ...filas.map((f) => (f || []).length))
  const primeraVacia = filas.findIndex(vacia)
  const conTitulo = primeraVacia > 0 && primeraVacia <= 4 && textos(filas[0]) === 1
  const desde = conTitulo ? primeraVacia + 1 : 0
  let cab = -1
  for (let i = desde; i < Math.min(filas.length, desde + 3); i++) if (textos(filas[i]) >= 2) { cab = i; break }
  const cabecera = cab >= 0 ? filas[cab] : []
  const esMonto = cabecera.map((t) => !NO_MONTO.test(String(t || '')))
  const anchos = Array(nCols).fill(8)

  filas.forEach((f, i) => {
    const row = ws.getRow(i + 1)
    ;(f || []).forEach((v, k) => {
      const c = row.getCell(k + 1)
      c.value = v === undefined ? null : v
      c.font = { name: 'Arial', size: 9, color: { argb: XL.tinta } }
      if (typeof v === 'number') {
        if (cab < 0 || i > cab ? esMonto[k] !== false : false) c.numFmt = '#,##0;[Red]\\-#,##0'
        c.alignment = { horizontal: 'right' }
      }
      if (i !== 0 || !conTitulo) anchos[k] = Math.max(anchos[k], Math.min(48, String(typeof v === 'number' ? Math.round(v).toLocaleString('es-PY') : v ?? '').length + 2))
    })
    if (conTitulo && i < primeraVacia) {
      row.getCell(1).font = { name: 'Arial', size: i === 0 ? 13 : 9, bold: i === 0, color: { argb: i === 0 ? XL.tinta : XL.tinta2 } }
      row.height = i === 0 ? 20 : 14
    }
    if (i === cab) {
      for (let k = 1; k <= nCols; k++) {
        const c = row.getCell(k)
        c.font = { name: 'Arial', size: 8.5, bold: true, color: { argb: XL.tinta } }
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XL.cabecera } }
        c.border = { top: XL.medio, bottom: XL.fino }
        c.alignment = { vertical: 'middle', wrapText: true, horizontal: typeof filas[cab + 1]?.[k - 1] === 'number' ? 'right' : 'left' }
      }
      row.height = 18
    } else if (cab >= 0 && i > cab && (f || []).some((v) => typeof v === 'string' && TOTAL.test(v.trim()))) {
      for (let k = 1; k <= nCols; k++) {
        const c = row.getCell(k)
        c.font = { ...c.font, name: 'Arial', size: 9, bold: true, color: { argb: XL.tinta } }
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XL.grupo } }
        c.border = XL.bordeTotal
      }
    } else if (cab >= 0 && i > cab && textos(f) === 1 && (f || []).filter((v) => v !== '' && v != null).length === 1 && typeof f[0] === 'string') {
      // rótulo de grupo (una sola celda con texto)
      for (let k = 1; k <= nCols; k++) row.getCell(k).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: XL.grupo } }
      row.getCell(1).font = { name: 'Arial', size: 9, bold: true, color: { argb: XL.tinta } }
    }
  })
  anchos.forEach((w, k) => { ws.getColumn(k + 1).width = w || 10 })
  if (cab >= 0) ws.views = [{ state: 'frozen', ySplit: cab + 1, showGridLines: false }]
  return ws
}

/** libro con varias hojas [{ hoja, filas }] y la misma apariencia que el resto de los informes */
export async function excelHojas(nombre, hojas) {
  const wb = await nuevoLibroExcel()
  hojas.forEach(({ hoja, filas }) => hojaEstilo(wb, hoja, filas))
  await descargarLibro(wb, nombre)
}
