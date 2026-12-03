/**
 * Formulario 145 (declaración jurada rectificativa) y su Planilla Electrónica de Cálculo.
 * Fuente: Instructivo de llenado del Formulario Nº 145 y de la Planilla Electrónica de Cálculo (DNIT).
 *
 * Las facturas, notas de crédito y notas de débito cargadas como «rectificativa» sustentan la
 * diferencia y van en la hoja Compras o Ventas de la planilla. La hoja Retenciones y la hoja
 * Otros Tipos de Ajustes se generan con sus encabezados para completar a mano.
 */
import { TIPOS, totalesDe } from './contabilidad'
import { nombreReporte } from './nombreArchivo.js'

/* motivos del instructivo (sección 2, «Definición de los Motivos») */
export const MOTIVOS_INCLUSION = [
  'AJUSTE DE INFORMACIÓN COMPLEMENTARIA',
  'AJUSTE DE MONTO DE GASTO NO DEDUCIBLE',
  'ERROR EN DECLARACIÓN DE CASILLA',
  'ERROR EN MONTO ACUMULADO',
  'OPERACIÓN NO DECLARADA',
  'SITUACIONES NO CONTEMPLADAS'
]

export const MOTIVOS_EXCLUSION = [
  'AJUSTE DE INFORMACIÓN COMPLEMENTARIA',
  'AJUSTE DE MONTO DE GASTO NO DEDUCIBLE',
  'ANULACIÓN DE OPERACIONES',
  'CORRESPONDE A OTRO PERIODO FISCAL',
  'DOCUMENTOS QUE NO REUNEN LOS REQUISITOS FORMALES',
  'ERROR EN DECLARACIÓN DE CASILLA',
  'ERROR EN EL MONTO ACUMULADO',
  'EROGACIONES NO RELACIONADAS A LA ACTIVIDAD',
  'OPERACIONES SIN RESPALDO DOCUMENTAL',
  'SITUACIONES NO CONTEMPLADAS'
]

export const INCLUSION_EXCLUSION = ['Inclusión', 'Exclusión']

/** el carácter lo guarda la carga de comprobantes (y, en notas de crédito, Formulario 145) */
export const esRectificativa = (d) => (d.caracter || d.formulario145) === 'rectificativa'

/** datos del 145 que el usuario completa por documento (se guardan en el propio comprobante) */
export const datos145 = (d) => ({ inclusion: '', motivo: '', descripcion: '', casilla: '', ...(d.f145 || {}) })

/** falta algún dato que exige el instructivo */
export const incompleta = (d) => {
  const f = datos145(d)
  return !f.inclusion || !f.motivo || !String(f.descripcion || '').trim() || !String(f.casilla || '').trim()
}

/* columnas de las hojas Compras y Ventas (instructivo, sección 2) */
export const COLUMNAS_PLANILLA = [
  { h: 'RUC', w: 14 },
  { h: 'Nombre', w: 32 },
  { h: 'Número de documento', w: 20 },
  { h: 'Número de timbrado', w: 14 },
  { h: 'Tipo de documento', w: 22 },
  { h: 'Fecha de documento', w: 14 },
  { h: 'Base imponible (10%)', w: 18 },
  { h: 'IVA 10%', w: 14 },
  { h: 'Base imponible (5%)', w: 18 },
  { h: 'IVA 5%', w: 14 },
  { h: 'Monto no gravado', w: 16 },
  { h: 'Monto total', w: 16 },
  { h: 'Inclusión / Exclusión', w: 18 },
  { h: 'Motivo de la inclusión / exclusión', w: 44 },
  { h: 'Descripción detallada del motivo', w: 60 },
  { h: 'N° de casilla rectificada', w: 16 }
]

const COLUMNAS_NUMERICAS = [6, 7, 8, 9, 10, 11] // índices 0-based de las columnas de importes

/** una fila de la planilla para un comprobante; los importes siguen el signo del tipo (las NC restan) */
export const filaPlanilla = (d) => {
  const t = TIPOS[d.tipo] || {}
  const s = t.signo || 1
  const x = totalesDe(d)
  const f = datos145(d)
  const base10 = s * x.base10
  const base5 = s * x.base5
  const noGravado = s * x.ex
  return [
    d.personaRuc || '',
    d.personaNombre || '',
    d.numero || '',
    d.timbrado || '',
    t.label || d.tipo,
    d.fecha ? new Date(`${d.fecha}T12:00:00`) : '',
    base10,
    s * x.iva10,
    base5,
    s * x.iva5,
    noGravado,
    base10 + base5 + noGravado,
    f.inclusion || '',
    f.motivo || '',
    f.descripcion || (d.asociado ? `Rectifica la factura ${d.asociado}` : ''),
    f.casilla || ''
  ]
}

/** descarga la planilla: hojas Compras, Ventas, Retenciones y Otros Tipos de Ajustes */
export async function descargarPlanilla145({ docs, contribuyente, periodo }) {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Quadra'
  const compras = docs.filter((d) => TIPOS[d.tipo]?.lado === 'compra')
  const ventas = docs.filter((d) => TIPOS[d.tipo]?.lado === 'venta')

  const hojaDeDatos = (nombre, lista) => {
    const ws = wb.addWorksheet(nombre)
    ws.addRow([`${contribuyente.razonSocial} · RUC ${contribuyente.ruc} · ${periodo}`])
    ws.addRow([])
    const cab = ws.addRow(COLUMNAS_PLANILLA.map((c) => c.h))
    cab.font = { bold: true }
    cab.alignment = { wrapText: true, vertical: 'middle' }
    COLUMNAS_PLANILLA.forEach((c, i) => { ws.getColumn(i + 1).width = c.w })
    const primera = cab.number + 1
    lista.forEach((d) => {
      const r = ws.addRow(filaPlanilla(d))
      r.getCell(6).numFmt = 'dd/mm/yyyy'
      COLUMNAS_NUMERICAS.forEach((i) => { r.getCell(i + 1).numFmt = '#,##0;-#,##0' })
    })
    const ultima = ws.rowCount
    const tot = ws.addRow(['TOTALES'])
    tot.font = { bold: true }
    COLUMNAS_NUMERICAS.forEach((i) => {
      const col = ws.getColumn(i + 1).letter
      const cell = tot.getCell(i + 1)
      cell.value = lista.length ? { formula: `SUM(${col}${primera}:${col}${ultima})` } : 0
      cell.numFmt = '#,##0;-#,##0'
    })
    ws.views = [{ state: 'frozen', ySplit: cab.number }]
  }

  hojaDeDatos('Compras', compras)
  hojaDeDatos('Ventas', ventas)

  const retenciones = wb.addWorksheet('Retenciones')
  retenciones.addRow(['RUC del retenido', 'Nombre del retenido', 'Fecha del comprobante de venta', 'Número del comprobante de venta', 'Fecha del comprobante de retención', 'Número del comprobante de retención', 'Base imponible renta', 'Retención renta', 'Base imponible IVA', 'Retención IVA', 'Monto total', 'Inclusión / Exclusión', 'Motivo', 'Descripción', 'N° de casilla rectificada'])
    .font = { bold: true }

  const ajustes = wb.addWorksheet('Otros Tipos de Ajustes')
  ajustes.addRow(['Número de casilla', 'Monto / cantidad de la variación', 'Aumento / Disminución', 'Descripción detallada del motivo del aumento / disminución']).font = { bold: true }
  ;[44, 30, 22, 70].forEach((w, i) => { ajustes.getColumn(i + 1).width = w })

  const buf = await wb.xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${nombreReporte('Planilla', '145', contribuyente, periodo)}.xlsx`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
