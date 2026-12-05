/**
 * QUADRA · revisión de compras por CDC.
 * Lee los CDC de cualquier archivo que baje el contador (registro de comprobantes de
 * Marangatu en Excel o CSV, la página guardada como HTML, un PDF o los XML de las facturas),
 * los decodifica y arma el informe de proveedor, concepto y deducibilidad.
 */
import * as XLSX from 'xlsx'
import { excelHojas } from '../components/contable/estiloExcel'
import { nombreReporte, fechaArchivo } from './nombreArchivo'
import { VEREDICTOS } from './deducibilidad'

/* ── CDC ───────────────────────────────────────────────────── */

/** módulo 11 de la DNIT (el mismo del RUC y del CDC) */
const dv11 = (texto) => {
  let total = 0
  let k = 2
  for (let i = texto.length - 1; i >= 0; i--) {
    if (k > 11) k = 2
    total += Number(texto[i]) * k++
  }
  const r = total % 11
  return r > 1 ? 11 - r : 0
}

const TIPOS_DE = { '01': 'factura', '04': 'autofactura', '05': 'nota-credito', '06': 'nota-debito', '07': 'remision' }
export const TIPO_LABEL = { factura: 'Factura', autofactura: 'Autofactura', 'nota-credito': 'Nota de crédito', 'nota-debito': 'Nota de débito', remision: 'Nota de remisión' }

export const cdcValido = (cdc) => /^\d{44}$/.test(cdc) && TIPOS_DE[cdc.slice(0, 2)] !== undefined && dv11(cdc.slice(0, 43)) === Number(cdc[43])

const fechaOk = (s) => /^20\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])$/.test(s)

/** lo que dice el CDC sin consultar a nadie: tipo, emisor, número y fecha */
export function decodificarCdc(cdc) {
  const f = cdc.slice(25, 33)
  return {
    cdc,
    tipoDoc: TIPOS_DE[cdc.slice(0, 2)],
    emisorRuc: `${cdc.slice(2, 10).replace(/^0+/, '')}-${cdc[10]}`,
    numero: `${cdc.slice(11, 14)}-${cdc.slice(14, 17)}-${cdc.slice(17, 24)}`,
    fecha: `${f.slice(0, 4)}-${f.slice(4, 6)}-${f.slice(6, 8)}`
  }
}

/**
 * Todos los CDC válidos de un texto, en orden y sin repetir. Acepta el CDC con espacios
 * (como en el KuDE, de a 4 dígitos) y descarta números largos que no verifican.
 */
export function cdcsEnTexto(texto) {
  const vistos = new Set()
  const out = []
  const tramos = String(texto || '').match(/\d[\d  .-]{42,}\d/g) || []
  tramos.forEach((t) => {
    const d = t.replace(/\D/g, '')
    if (d.length < 44) return
    for (let i = 0; i + 44 <= d.length; i++) {
      const c = d.slice(i, i + 44)
      if (cdcValido(c) && fechaOk(c.slice(25, 33)) && !vistos.has(c)) {
        vistos.add(c)
        out.push(c)
        i += 43
      }
    }
  })
  return out
}

/* ── archivos ──────────────────────────────────────────────── */

const nh = (v) => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

const toNum = (v) => {
  if (typeof v === 'number') return v
  let s = String(v ?? '').replace(/[^\d.,-]/g, '')
  if (!s) return null
  if (s.includes('.') && s.includes(',')) s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '')
  else if (/^-?\d{1,3}(,\d{3})+$/.test(s)) s = s.replace(/,/g, '')
  else s = s.replace(',', '.')
  const n = Number(s)
  return Number.isFinite(n) ? n : null
}

/** columnas útiles del registro de Marangatu (o de cualquier planilla con CDC) */
const columnas = (hs) => {
  const busca = (...tests) => {
    for (const t of tests) {
      const i = hs.findIndex(t)
      if (i >= 0) return i
    }
    return -1
  }
  return {
    ruc: busca((h) => h.includes('identificacion del informado'), (h) => h === 'ruc', (h) => h.startsWith('ruc ') && !h.includes('informante')),
    nombre: busca((h) => h.includes('razon social del informado'), (h) => h.includes('razon social'), (h) => h.includes('nombre'), (h) => h === 'proveedor' || h === 'emisor'),
    total: busca((h) => h === 'total comprobante', (h) => h.includes('monto total'), (h) => h === 'total' || h === 'importe'),
    registro: busca((h) => h === 'tipo de registro')
  }
}

/**
 * Filas de un libro de Excel/CSV/HTML con el CDC y lo que la planilla diga del proveedor.
 * `out.ventas` guarda los CDC de ventas e ingresos, que no se revisan.
 */
const filasDeLibro = (wb) => {
  const out = []
  out.ventas = new Set()
  wb.SheetNames.forEach((name) => {
    const filas = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: false })
    let c = null
    filas.forEach((f) => {
      const cdcs = cdcsEnTexto(f.join(' | '))
      if (!cdcs.length) {
        const hs = f.map(nh)
        if (hs.filter(Boolean).length >= 2 && hs.some((h) => h.includes('cdc') || h === 'ruc' || h.includes('razon social'))) c = columnas(hs)
        return
      }
      // en el registro RG 90, solo las compras y los egresos
      if (c?.registro >= 0 && /^venta|^ingreso/.test(nh(f[c.registro]))) { cdcs.forEach((x) => out.ventas.add(x)); return }
      cdcs.forEach((cdc) => out.push({
        cdc,
        fuente: c ? {
          ruc: c.ruc >= 0 ? String(f[c.ruc] || '').trim() : '',
          nombre: c.nombre >= 0 ? String(f[c.nombre] || '').trim() : '',
          total: c.total >= 0 ? toNum(f[c.total]) : null
        } : {}
      }))
    })
  })
  return out
}

const textoDelPdf = async (file) => {
  const pdfjs = await import('pdfjs-dist')
  const { default: workerUrl } = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
  const partes = []
  for (let p = 1; p <= doc.numPages; p++) {
    const { items } = await (await doc.getPage(p)).getTextContent()
    partes.push(items.map((it) => it.str).join(' '))
  }
  return partes.join('\n')
}

/* ── XML del DE, leído en el navegador ─────────────────────── */

const hijos = (nodo, nombre) => (nodo ? Array.from(nodo.getElementsByTagNameNS('*', nombre)) : [])
const uno = (nodo, nombre) => hijos(nodo, nombre)[0] || null
const val = (nodo, nombre) => (uno(nodo, nombre)?.textContent || '').trim()
const num = (nodo, nombre) => {
  const s = val(nodo, nombre)
  const n = Number(s)
  return s !== '' && Number.isFinite(n) ? n : null
}
const rucCon = (ruc, dv) => (ruc ? `${String(ruc).replace(/^0+/, '')}-${dv}` : '')

/**
 * Datos de un XML de factura electrónica, o null si no es un DE.
 * El XML se toma tal cual: no prueba que la DNIT lo haya aprobado ni que siga vigente.
 */
export function leerXmlDe(texto) {
  const doc = new DOMParser().parseFromString(String(texto || '').replace(/^﻿/, ''), 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) return null
  return hijos(doc, 'DE').map((de) => {
    const cdc = String(de.getAttribute('Id') || '').replace(/\D/g, '')
    if (!cdcValido(cdc)) return null
    const emis = uno(de, 'gEmis')
    const rec = uno(de, 'gDatRec')
    const tot = uno(de, 'gTotSub')
    return {
      ...decodificarCdc(cdc),
      emisor: { ruc: rucCon(val(emis, 'dRucEm'), val(emis, 'dDVEmi')), nombre: val(emis, 'dNomEmi') },
      receptor: { ruc: rucCon(val(rec, 'dRucRec'), val(rec, 'dDVRec')), nombre: val(rec, 'dNomRec') },
      moneda: val(de, 'cMoneOpe') || 'PYG',
      total: num(tot, 'dTotOpe') ?? num(tot, 'dTotGralOpe'),
      items: hijos(de, 'gCamItem').map((i) => ({ descripcion: val(i, 'dDesProSer'), cantidad: num(i, 'dCantProSer'), total: num(i, 'dTotOpeItem') })).filter((i) => i.descripcion),
      cancelado: false,
      origen: 'xml'
    }
  }).filter(Boolean)
}

const ext = (file) => (file.name.split('.').pop() || '').toLowerCase()

/**
 * Lee un archivo y devuelve { filas: [{ cdc, fuente }], facturas: [datos de XML] }.
 * Acepta xlsx, xls, csv, html/htm (página guardada), txt, pdf y xml.
 */
export async function leerArchivoCdc(file) {
  const e = ext(file)
  if (['xlsx', 'xls', 'xlsm', 'ods'].includes(e)) {
    return { filas: filasDeLibro(XLSX.read(await file.arrayBuffer(), { cellDates: false })), facturas: [] }
  }
  if (e === 'pdf') return { filas: cdcsEnTexto(await textoDelPdf(file)).map((cdc) => ({ cdc, fuente: {} })), facturas: [] }
  const texto = await file.text()
  if (e === 'xml' || /^\s*(<\?xml|<rDE|<rRetEnviDe|<env:Envelope)/.test(texto)) {
    const facturas = leerXmlDe(texto) || []
    return { filas: facturas.map((f) => ({ cdc: f.cdc, fuente: {} })), facturas }
  }
  if (['csv', 'html', 'htm', 'txt'].includes(e) || /<table/i.test(texto)) {
    // la página guardada de Marangatu y los CSV se leen como tabla; si no hay tabla, el texto entero
    let filas = []
    try { filas = filasDeLibro(XLSX.read(texto, { type: 'string', raw: true })) } catch { filas = [] }
    const vistos = new Set([...filas.map((f) => f.cdc), ...(filas.ventas || [])])
    const sueltos = cdcsEnTexto(texto.replace(/<[^>]+>/g, ' ')).filter((c) => !vistos.has(c))
    return { filas: [...filas, ...sueltos.map((cdc) => ({ cdc, fuente: {} }))], facturas: [] }
  }
  return { filas: cdcsEnTexto(texto).map((cdc) => ({ cdc, fuente: {} })), facturas: [] }
}

/* ── Excel ─────────────────────────────────────────────────── */

const etiqueta = (x) => (x ? VEREDICTOS[x.v]?.label || '' : '')
const fechaDdmm = (iso) => fechaArchivo(iso).replace(/-/g, '/')

export const ESTADO_LABEL = {
  pendiente: 'Sin consultar',
  sifen: 'SIFEN',
  xml: 'XML',
  marangatu: 'Marangatu',
  error: 'Error'
}

/** informe en Excel: una fila por factura y una hoja con el detalle de ítems */
export async function descargarRevisionExcel({ filas, contribuyente, reg, periodo }) {
  const titulo = [
    ['Revisión de compras por CDC'],
    [`Contribuyente: ${contribuyente?.razonSocial || contribuyente?.nombre || ''}   RUC: ${contribuyente?.ruc || ''}`],
    ['Clasificación orientativa según el concepto de cada factura (Ley 6380/2019). El contador confirma cada caso.'],
    []
  ]
  const cab = ['Fecha', 'Tipo', 'Número', 'RUC proveedor', 'Proveedor', 'Concepto de compra', 'Total']
  if (reg.ire) cab.push('IRE', 'Motivo IRE')
  if (reg.irp) cab.push('IRP', 'Casilla 515', 'Motivo IRP')
  cab.push('Nota del contador', 'Fuente de datos', 'CDC')

  const resumen = filas.map((f) => {
    const fila = [fechaDdmm(f.fecha), TIPO_LABEL[f.tipoDoc] || '', f.numero, f.proveedorRuc, f.proveedor, f.concepto, f.total ?? '']
    if (reg.ire) fila.push(etiqueta(f.ire), f.ire?.motivo || '')
    if (reg.irp) fila.push(etiqueta(f.irp), f.irp?.casilla ?? '', f.irp?.motivo || '')
    fila.push(f.nota || '', f.error ? `${ESTADO_LABEL[f.estado]}: ${f.error}` : ESTADO_LABEL[f.estado], f.cdc)
    return fila
  })
  const total = filas.reduce((s, f) => s + (Number(f.total) || 0), 0)
  const sumaPor = (k, v) => filas.filter((f) => f[k]?.v === v).reduce((s, f) => s + (Number(f.total) || 0), 0)
  const totales = [['Total general', '', '', '', '', `${filas.length} comprobantes`, total]]
  ;['ire', 'irp'].filter((k) => reg[k]).forEach((k) => {
    Object.entries(VEREDICTOS).forEach(([v, { label }]) => {
      const n = filas.filter((f) => f[k]?.v === v).length
      if (n) totales.push([`Total ${k.toUpperCase()} · ${label}`, '', '', '', '', `${n} comprobantes`, sumaPor(k, v)])
    })
  })

  const detalle = [
    ['Detalle de ítems'],
    [`Contribuyente: ${contribuyente?.razonSocial || contribuyente?.nombre || ''}`],
    [],
    ['Fecha', 'Número', 'Proveedor', 'Descripción del ítem', 'Cantidad', 'Total ítem', 'CDC']
  ]
  filas.forEach((f) => (f.items || []).forEach((i) => detalle.push([fechaDdmm(f.fecha), f.numero, f.proveedor, i.descripcion, i.cantidad ?? '', i.total ?? '', f.cdc])))

  await excelHojas(nombreReporte('Revision', 'Compras por CDC', contribuyente, periodo), [
    { hoja: 'Revisión', filas: [...titulo, cab, ...resumen, ...totales] },
    { hoja: 'Ítems', filas: detalle }
  ])
}
