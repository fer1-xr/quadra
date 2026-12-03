/**
 * QUADRA · Informe de la venta de un inmueble o vehículo, en PDF y en Excel.
 * Los dos salen del mismo modelo (`informeVenta`): datos de la operación, cómo se
 * documenta, cómo se completa la factura, el IVA, el impuesto a la renta, lo que le
 * queda al vendedor y las normas aplicadas.
 */
import { jsPDF } from 'jspdf'
import { nombreReporte } from '../services/nombreArchivo'

const n0 = (v) => Math.round(Number(v) || 0)
const gs = (n) => n0(n).toLocaleString('es-PY')

const REGIMEN = {
  'no-contribuyente': 'No contribuyente',
  'prestador-servicios': 'Contribuyente de IVA o IRP (persona física)',
  'ire-resimple': 'IRE Resimple',
  'ire-simple': 'IRE Simple',
  'ire-general': 'IRE General',
  'playa-vehiculos': 'Playa de vehículos'
}
const ESTADO = { usado: 'Usado', nuevo: '0 km', importado: 'Usado importado, primera venta' }

/** modelo común del informe */
export const informeVenta = (f, r) => {
  const inmueble = f.tipoBien === 'inmueble'
  const empresa = f.tipoContribuyente === 'ire-simple' || f.tipoContribuyente === 'ire-general'
  const incluido = f.ivaIncluido !== false
  const renta = r.renta
  const impuestoRenta = renta.nota ? null : n0(renta.monto)
  const gastos = n0(f.gastos)
  const bien = inmueble ? 'Inmueble' : `Vehículo ${(ESTADO[f.estadoVehiculo] || '').toLowerCase()}`

  const datos = [
    ['Bien que se vende', inmueble ? 'Inmueble (casa, terreno, departamento)' : `Vehículo · ${ESTADO[f.estadoVehiculo] || ''}`],
    ['Régimen del vendedor', REGIMEN[f.tipoContribuyente] || f.tipoContribuyente],
    ...(empresa ? [['Condición del bien', f.esActivoEmpresa === 'si' ? 'Activo de la empresa' : 'Bien del dueño, fuera del activo']] : []),
    ...(f.tipoContribuyente === 'prestador-servicios' && !inmueble ? [['IVA de la compra', f.usoCredito ? 'Se usó como crédito fiscal' : 'No se usó como crédito fiscal']] : []),
    ['Precio de venta', `Gs. ${gs(f.monto)}`],
    ...(r.tasa ? [['Precio e IVA', incluido ? 'El precio ya incluye el IVA' : 'El IVA se suma al precio']] : []),
    ...(r.proporcion === 0.3 && incluido ? [['Base del 30 %', f.metodoIva === 'precio' ? 'Sobre el precio con IVA' : 'Sobre el precio sin IVA (factura electrónica)']] : []),
    ...(!renta.nota && n0(f.costo) ? [[renta.tasa === 8 ? 'Costo de compra' : 'Valor fiscal neto', `Gs. ${gs(f.costo)}`]] : []),
    ...(!renta.nota && gastos ? [['Gastos de venta', `Gs. ${gs(gastos)}`]] : []),
    ...(renta.tasa === 8 && n0(f.costo) ? [['Respaldo del costo', f.documentado ? 'Documentado' : 'Sin respaldo o ya deducido en el IRP']] : []),
    ...(renta.tasa === 8 && !inmueble && n0(f.otrasVentas) ? [['Otros bienes muebles vendidos en el año', `Gs. ${gs(f.otrasVentas)}`]] : [])
  ]

  const iva = r.debeFacturar ? [
    { concepto: 'Precio sin IVA', importe: r.sinIva },
    { concepto: 'Parte exenta', importe: r.exenta },
    { concepto: `Base gravada${r.tasa ? ` al ${r.tasa} %` : ''}`, importe: r.base },
    { concepto: r.tasa ? `IVA ${r.tasa} %` : 'IVA (exento)', importe: r.iva, destacar: true },
    { concepto: 'Total de la factura', importe: r.total, total: true }
  ] : []

  let rentaFilas = []
  let rentaTexto = ''
  if (renta.nota) rentaTexto = renta.nota
  else if (renta.exonerada) rentaTexto = 'Exonerada: las ventas de bienes muebles del año no superan Gs. 20.000.000 (Ley 6380, art. 56 num. 3).'
  else {
    rentaFilas = [
      ...(renta.presunta != null ? [{ concepto: 'Renta presunta', nota: `30 % del precio sin IVA (Gs. ${gs(r.sinIva)})`, importe: renta.presunta }] : []),
      ...(renta.real != null ? [{ concepto: 'Renta real', nota: 'Precio sin IVA menos costo y gastos', importe: renta.real }] : []),
      { concepto: 'Renta neta imponible', nota: renta.presunta != null && renta.real != null ? 'La menor de las dos, nunca negativa' : 'Base del impuesto', importe: renta.neta },
      { concepto: `${renta.impuesto} · ${renta.tasa} %`, nota: `${renta.tasa} % de Gs. ${gs(renta.neta)}`, importe: renta.monto, total: true }
    ]
    if (renta.real != null && renta.real < 0) rentaTexto = 'La venta da pérdida: no genera impuesto a la renta.'
  }

  const neto = r.sinIva - (impuestoRenta || 0) - gastos
  return {
    titulo: `Venta de ${bien.toLowerCase()}`,
    subtitulo: `Vende: ${REGIMEN[f.tipoContribuyente] || ''}`,
    bien,
    debeFacturar: r.debeFacturar,
    veredicto: r.debeFacturar ? 'Debe emitir factura' : 'El vendedor no emite factura',
    modo: r.modo,
    cifras: [
      { label: r.debeFacturar ? 'Total de la factura' : 'Precio de venta', valor: r.total },
      { label: r.tasa ? `IVA ${r.tasa} %` : 'IVA', valor: r.iva, texto: r.tasa ? null : 'Exento' },
      { label: renta.impuesto, valor: impuestoRenta, texto: renta.nota ? 'En la liquidación anual' : renta.exonerada ? 'Exonerada' : null },
      { label: 'Neto para el vendedor', valor: neto, nota: renta.nota ? 'Antes del IRE anual' : 'Sin IVA, impuesto ni gastos' }
    ],
    datos,
    factura: r.debeFacturar ? { exentas: r.exenta, cinco: r.tasa === 5 ? r.gravada : null, diez: r.tasa === 10 ? r.gravada : null, iva: r.iva, tasa: r.tasa } : null,
    iva,
    renta: { impuesto: renta.impuesto, filas: rentaFilas, texto: rentaTexto },
    resumen: [
      { concepto: 'Precio sin IVA', importe: r.sinIva },
      ...(impuestoRenta ? [{ concepto: `Menos: ${renta.impuesto}`, importe: -impuestoRenta }] : []),
      ...(gastos ? [{ concepto: 'Menos: gastos de venta', importe: -gastos }] : []),
      { concepto: 'Neto estimado para el vendedor', importe: neto, total: true }
    ],
    normas: r.normas,
    fuentes: r.fuentes,
    aviso: 'Información orientativa. Las consultas de la DNIT responden a un caso puntual: antes de la operación, confirmá el tuyo con un asesor tributario.'
  }
}

const nombreArchivo = (inf, f, ext) => `${nombreReporte('Cálculo', `Venta de ${inf.bien.toLowerCase()}`, '', `Gs ${gs(f.monto)}`)}.${ext}`

/* ── PDF ────────────────────────────────────────────────────── */

const AZUL = '#12326b'
const AZUL_2 = '#2f5597'
const CELESTE = '#e8eef8'
const TINTA = '#0b1b33'
const TINTA_2 = '#3a4a63'
const TINTA_3 = '#6b7a90'
const LINEA = '#dce5f0'
const VERDE = '#0e8a63'
const VERDE_BG = '#e3f4ec'
const AMBAR = '#9a6700'
const AMBAR_BG = '#fff4d6'
const M = 16

// la fuente estándar del PDF no trae el guaraní ni algunos signos
const limpio = (t) => String(t ?? '').replace(/₲\s?/g, 'Gs. ').replace(/−/g, '-').replace(/≤/g, '<=').replace(/≥/g, '>=')

export function armarPdfVenta(f, r) {
  const inf = informeVenta(f, r)
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const ancho = W - M * 2
  const txt = (t, x, y, o) => doc.text(limpio(t), x, y, o)
  const fuente = (size, estilo = 'normal', color = TINTA) => { doc.setFont('helvetica', estilo); doc.setFontSize(size); doc.setTextColor(color) }
  let y

  const banda = () => {
    doc.setFillColor(AZUL)
    doc.rect(0, 0, W, 30, 'F')
    doc.setFillColor(AZUL_2)
    doc.rect(0, 30, W, 1.4, 'F')
    fuente(8, 'bold', '#9fb6e0')
    txt('QUADRA · CÁLCULO TRIBUTARIO', M, 10)
    fuente(17, 'bold', '#ffffff')
    txt(inf.titulo, M, 19)
    fuente(9, 'normal', '#d6e1f5')
    txt(doc.splitTextToSize(limpio(inf.subtitulo), ancho - 40)[0], M, 25.5)
    fuente(8, 'normal', '#d6e1f5')
    txt(`Emitido el ${new Date().toLocaleDateString('es-PY')}`, W - M, 10, { align: 'right' })
  }
  const asegurar = (necesita) => { if (y + necesita > H - 18) { doc.addPage(); y = 18 } }
  const seccion = (titulo) => {
    y += 1.5
    asegurar(16)
    doc.setFillColor(AZUL_2)
    doc.rect(M, y - 3.6, 1.2, 5, 'F')
    fuente(10.5, 'bold', AZUL)
    txt(titulo, M + 3.5, y)
    y += 5
  }
  /** tabla concepto / importe, con nota chica bajo el concepto */
  const tablaImportes = (filas) => {
    asegurar(filas.reduce((s, x) => s + (x.nota ? 9 : 6.6), 0))
    filas.forEach((fila, i) => {
      const alto = fila.nota ? 9 : 6.6
      asegurar(alto)
      if (fila.total) { doc.setFillColor(CELESTE); doc.rect(M, y, ancho, alto, 'F') } else if (i % 2) { doc.setFillColor('#f7f9fc'); doc.rect(M, y, ancho, alto, 'F') }
      fuente(9, fila.total || fila.destacar ? 'bold' : 'normal', fila.total ? AZUL : TINTA)
      txt(fila.concepto, M + 3, y + 4.4)
      if (fila.nota) { fuente(7.2, 'normal', TINTA_3); txt(fila.nota, M + 3, y + 7.7) }
      fuente(9.5, fila.total || fila.destacar ? 'bold' : 'normal', Number(fila.importe) < 0 ? '#b42318' : fila.total ? AZUL : TINTA)
      txt(`Gs. ${gs(fila.importe)}`, W - M - 3, y + (fila.nota ? 5.6 : 4.6), { align: 'right' })
      doc.setDrawColor(fila.total ? AZUL : LINEA)
      doc.setLineWidth(fila.total ? 0.4 : 0.15)
      doc.line(M, y + alto, W - M, y + alto)
      y += alto
    })
    y += 5
  }
  const parrafo = (t, { color = TINTA_2, size = 8.6, sangria = 0, vineta = false } = {}) => {
    fuente(size, 'normal', color)
    const lineas = doc.splitTextToSize(limpio(t), ancho - sangria - (vineta ? 4 : 0))
    asegurar(lineas.length * 4 + 1)
    if (vineta) { doc.setFillColor(AZUL_2); doc.circle(M + sangria + 1, y - 1.1, 0.7, 'F') }
    doc.text(lineas, M + sangria + (vineta ? 4 : 0), y)
    y += lineas.length * 4 + 1.6
  }

  banda()
  y = 40

  // veredicto
  const ok = inf.debeFacturar
  doc.setFillColor(ok ? VERDE_BG : AMBAR_BG)
  doc.roundedRect(M, y, ancho, 13, 2, 2, 'F')
  doc.setFillColor(ok ? VERDE : AMBAR)
  doc.roundedRect(M, y, 2.2, 13, 1, 1, 'F')
  fuente(11, 'bold', ok ? VERDE : AMBAR)
  txt(inf.veredicto, M + 6, y + 5.6)
  fuente(8.6, 'normal', TINTA_2)
  txt(inf.modo, M + 6, y + 10.2)
  y += 19

  // tarjetas
  const wT = (ancho - 3 * 3.5) / 4
  inf.cifras.forEach((c, i) => {
    const x = M + i * (wT + 3.5)
    const ultimo = i === inf.cifras.length - 1
    doc.setFillColor(ultimo ? AZUL : '#f4f6f9')
    doc.roundedRect(x, y, wT, 22, 2, 2, 'F')
    fuente(6.8, 'bold', ultimo ? '#9fb6e0' : TINTA_3)
    txt(doc.splitTextToSize(limpio(c.label.toUpperCase()), wT - 7)[0], x + 3.5, y + 6)
    fuente(c.texto ? 9.5 : 12, 'bold', ultimo ? '#ffffff' : TINTA)
    txt(c.texto || `Gs. ${gs(c.valor)}`, x + 3.5, y + 13.5)
    if (c.nota) { fuente(6.6, 'normal', ultimo ? '#d6e1f5' : TINTA_3); txt(c.nota, x + 3.5, y + 18.5) }
  })
  y += 27

  // datos
  seccion('Datos de la operación')
  inf.datos.forEach(([k, v], i) => {
    asegurar(6.2)
    if (i % 2 === 0) { doc.setFillColor('#f7f9fc'); doc.rect(M, y, ancho, 6.2, 'F') }
    fuente(8.6, 'normal', TINTA_3)
    txt(k, M + 3, y + 4.2)
    fuente(8.8, 'bold', TINTA)
    txt(doc.splitTextToSize(limpio(v), ancho * 0.58)[0], M + ancho * 0.4, y + 4.2)
    y += 6.2
  })
  y += 6

  // factura
  if (inf.factura) {
    seccion('Cómo completar la factura')
    asegurar(24)
    const cols = [['Exentas', inf.factura.exentas], ['Gravadas 5 %', inf.factura.cinco], ['Gravadas 10 %', inf.factura.diez]]
    const wc = ancho / 3
    doc.setDrawColor(AZUL_2)
    doc.setLineWidth(0.3)
    doc.roundedRect(M, y, ancho, 19, 1.6, 1.6, 'S')
    doc.setFillColor(CELESTE)
    doc.rect(M + 0.15, y + 0.15, ancho - 0.3, 6.5, 'F')
    cols.forEach(([t, v], i) => {
      const cx = M + wc * i + wc / 2
      if (i) { doc.setDrawColor(LINEA); doc.line(M + wc * i, y, M + wc * i, y + 19) }
      fuente(7.6, 'bold', AZUL)
      txt(t.toUpperCase(), cx, y + 4.6, { align: 'center' })
      fuente(11, 'bold', v == null ? TINTA_3 : TINTA)
      txt(v == null ? '—' : gs(v), cx, y + 14, { align: 'center' })
    })
    y += 23
    if (inf.factura.tasa) { fuente(8.8, 'normal', TINTA_2); txt(`Liquidación del IVA (${inf.factura.tasa} %): Gs. ${gs(inf.factura.iva)}`, M, y); y += 7 }
  }

  if (inf.iva.length) { seccion('Cálculo del IVA'); tablaImportes(inf.iva) }

  seccion(inf.renta.impuesto)
  if (inf.renta.filas.length) tablaImportes(inf.renta.filas)
  if (inf.renta.texto) { parrafo(inf.renta.texto); y += 4 }

  seccion('Lo que queda al vendedor')
  tablaImportes(inf.resumen)

  seccion('Normas aplicadas')
  inf.normas.forEach((n) => parrafo(n, { vineta: true }))
  y += 2
  if (inf.fuentes.length) {
    fuente(8, 'bold', TINTA_3)
    asegurar(6)
    txt('Fuentes', M, y)
    y += 4.5
    inf.fuentes.forEach((s) => {
      asegurar(5)
      fuente(8, 'normal', AZUL_2)
      doc.textWithLink(limpio(s.texto), M + 4, y, { url: s.url })
      y += 4.4
    })
  }
  y += 2
  const lineasAviso = doc.splitTextToSize(inf.aviso, ancho - 8)
  // el aviso puede usar el espacio justo arriba del pie
  if (y + lineasAviso.length * 3.8 + 5 > H - 14) { doc.addPage(); y = 18 }
  doc.setFillColor(AMBAR_BG)
  doc.roundedRect(M, y, ancho, lineasAviso.length * 3.8 + 5, 1.6, 1.6, 'F')
  fuente(7.8, 'normal', AMBAR)
  doc.text(lineasAviso, M + 4, y + 5)

  const paginas = doc.getNumberOfPages()
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i)
    doc.setDrawColor(LINEA)
    doc.setLineWidth(0.2)
    doc.line(M, H - 12, W - M, H - 12)
    fuente(7.2, 'normal', TINTA_3)
    txt(`${inf.titulo} · Gs. ${gs(f.monto)} · Generado con Quadra`, M, H - 7.5)
    txt(`Página ${i} de ${paginas}`, W - M, H - 7.5, { align: 'right' })
  }
  return doc
}

export function pdfVenta(f, r) {
  armarPdfVenta(f, r).save(nombreArchivo(informeVenta(f, r), f, 'pdf'))
}

/* ── Excel ──────────────────────────────────────────────────── */

const solido = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } })
const X = {
  azul: solido('FF12326B'), azul2: solido('FF2F5597'), celeste: solido('FFD9E4F5'), cebra: solido('FFF3F7FC'),
  verde: solido('FFE3F4EC'), ambar: solido('FFFFF4D6'), gris: solido('FFF4F6F9')
}
const LIN = { style: 'thin', color: { argb: 'FFC9D6EA' } }
const BORDES = { top: LIN, left: LIN, bottom: LIN, right: LIN }
const GS = '"Gs." #,##0;[Red]"Gs." -#,##0'

export function armarExcelVenta(ExcelJS, f, r) {
  const inf = informeVenta(f, r)
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Quadra'
  const ws = wb.addWorksheet('Cálculo', {
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.2, footer: 0.2 } },
    headerFooter: { oddFooter: '&L&8Generado con Quadra&R&8Página &P de &N' },
    views: [{ showGridLines: false }]
  })
  ws.columns = [{ width: 2 }, { width: 34 }, { width: 22 }, { width: 22 }, { width: 22 }, { width: 2 }]
  let fila = 1
  const celda = (c, v, estilo = {}) => {
    const x = ws.getCell(fila, c)
    x.value = v
    x.font = { name: 'Calibri', size: 10, color: { argb: 'FF0B1B33' }, ...estilo.font }
    x.alignment = { vertical: 'middle', wrapText: true, ...estilo.alignment }
    if (estilo.fill) x.fill = estilo.fill
    if (estilo.border) x.border = estilo.border
    if (estilo.numFmt) x.numFmt = estilo.numFmt
    return x
  }
  const unir = (c1, c2, v, estilo) => { ws.mergeCells(fila, c1, fila, c2); celda(c1, v, estilo); for (let c = c1 + 1; c <= c2; c++) { if (estilo.fill) ws.getCell(fila, c).fill = estilo.fill; if (estilo.border) ws.getCell(fila, c).border = estilo.border } }
  const alto = (h) => { ws.getRow(fila).height = h }
  const seccion = (t) => {
    fila++
    unir(2, 5, t.toUpperCase(), { font: { bold: true, size: 11, color: { argb: 'FFFFFFFF' } }, fill: X.azul2, alignment: { indent: 1 } })
    alto(22)
    fila++
  }
  const importes = (filas) => {
    const desde = fila
    filas.forEach((x, i) => {
      const estilo = { border: BORDES, fill: x.total ? X.celeste : i % 2 ? X.cebra : undefined, font: { bold: Boolean(x.total || x.destacar), color: { argb: x.total ? 'FF12326B' : 'FF0B1B33' } } }
      unir(2, 3, x.concepto, { ...estilo, alignment: { indent: 1 } })
      celda(4, x.nota || '', { ...estilo, font: { size: 9, italic: true, color: { argb: 'FF6B7A90' } } })
      celda(5, x.importe, { ...estilo, numFmt: GS, alignment: { horizontal: 'right' } })
      alto(20)
      fila++
    })
    return desde
  }

  // encabezado
  unir(1, 6, 'QUADRA · CÁLCULO TRIBUTARIO', { fill: X.azul, font: { bold: true, size: 9, color: { argb: 'FF9FB6E0' } }, alignment: { indent: 1 } })
  alto(18); fila++
  unir(1, 6, inf.titulo, { fill: X.azul, font: { bold: true, size: 18, color: { argb: 'FFFFFFFF' } }, alignment: { indent: 1 } })
  alto(32); fila++
  unir(1, 6, `${inf.subtitulo} · Emitido el ${new Date().toLocaleDateString('es-PY')}`, { fill: X.azul, font: { size: 10, color: { argb: 'FFD6E1F5' } }, alignment: { indent: 1 } })
  alto(20); fila += 2

  // veredicto
  unir(2, 5, `${inf.debeFacturar ? '✔' : 'ℹ'}  ${inf.veredicto} — ${inf.modo}`, { fill: inf.debeFacturar ? X.verde : X.ambar, font: { bold: true, size: 11, color: { argb: inf.debeFacturar ? 'FF0E8A63' : 'FF9A6700' } }, alignment: { indent: 1 } })
  alto(26); fila += 2

  // tarjetas: rótulo arriba, importe abajo
  inf.cifras.forEach((c, i) => celda(2 + i, c.label.toUpperCase(), { fill: i === 3 ? X.azul : X.gris, font: { bold: true, size: 8, color: { argb: i === 3 ? 'FF9FB6E0' : 'FF6B7A90' } }, alignment: { horizontal: 'center' } }))
  alto(20); fila++
  inf.cifras.forEach((c, i) => celda(2 + i, c.texto || c.valor, { fill: i === 3 ? X.azul : X.gris, numFmt: c.texto ? undefined : GS, font: { bold: true, size: 13, color: { argb: i === 3 ? 'FFFFFFFF' : 'FF0B1B33' } }, alignment: { horizontal: 'center' } }))
  alto(28); fila++
  inf.cifras.forEach((c, i) => celda(2 + i, c.nota || '', { fill: i === 3 ? X.azul : X.gris, font: { size: 8, color: { argb: i === 3 ? 'FFD6E1F5' : 'FF6B7A90' } }, alignment: { horizontal: 'center' } }))
  alto(16); fila++

  seccion('Datos de la operación')
  inf.datos.forEach(([k, v], i) => {
    const fill = i % 2 ? undefined : X.cebra
    celda(2, k, { border: BORDES, fill, font: { color: { argb: 'FF3A4A63' } }, alignment: { indent: 1 } })
    unir(3, 5, v, { border: BORDES, fill, font: { bold: true } })
    alto(19)
    fila++
  })

  if (inf.factura) {
    seccion('Cómo completar la factura')
    ;['', 'Exentas', 'Gravadas 5 %', 'Gravadas 10 %'].forEach((t, i) => celda(2 + i, t, { fill: X.celeste, border: BORDES, font: { bold: true, color: { argb: 'FF12326B' } }, alignment: { horizontal: 'center' } }))
    alto(20); fila++
    celda(2, 'Importe a consignar', { border: BORDES, alignment: { indent: 1 } })
    ;[inf.factura.exentas, inf.factura.cinco, inf.factura.diez].forEach((v, i) => celda(3 + i, v == null ? '—' : v, { border: BORDES, numFmt: GS, font: { bold: true, size: 11 }, alignment: { horizontal: 'center' } }))
    alto(24); fila++
    if (inf.factura.tasa) {
      celda(2, `Liquidación del IVA (${inf.factura.tasa} %)`, { border: BORDES, alignment: { indent: 1 } })
      unir(3, 5, inf.factura.iva, { border: BORDES, numFmt: GS, font: { bold: true }, alignment: { horizontal: 'center' } })
      alto(20); fila++
    }
  }

  if (inf.iva.length) {
    seccion('Cálculo del IVA')
    const d = importes(inf.iva)
    // el total de la factura como fórmula: exenta + base + IVA
    ws.getCell(d + 4, 5).value = { formula: `E${d + 1}+E${d + 2}+E${d + 3}`, result: inf.iva[4].importe }
  }

  seccion(inf.renta.impuesto)
  if (inf.renta.filas.length) importes(inf.renta.filas)
  if (inf.renta.texto) { unir(2, 5, inf.renta.texto, { fill: X.gris, alignment: { indent: 1 } }); alto(30); fila++ }

  seccion('Lo que queda al vendedor')
  const d = importes(inf.resumen)
  const n = inf.resumen.length
  ws.getCell(d + n - 1, 5).value = { formula: `SUM(E${d}:E${d + n - 2})`, result: inf.resumen[n - 1].importe }

  seccion('Normas aplicadas')
  inf.normas.forEach((t) => {
    unir(2, 5, `•  ${t}`, { alignment: { indent: 1 }, font: { color: { argb: 'FF3A4A63' } } })
    alto(Math.max(18, Math.ceil(t.length / 95) * 15))
    fila++
  })
  fila++
  inf.fuentes.forEach((s) => {
    ws.mergeCells(fila, 2, fila, 5)
    const x = ws.getCell(fila, 2)
    x.value = { text: s.texto, hyperlink: s.url }
    x.font = { name: 'Calibri', size: 10, underline: true, color: { argb: 'FF2F5597' } }
    x.alignment = { indent: 1 }
    fila++
  })
  fila++
  unir(2, 5, inf.aviso, { fill: X.ambar, font: { size: 9, italic: true, color: { argb: 'FF9A6700' } }, alignment: { indent: 1 } })
  alto(30)
  return wb
}

export async function excelVenta(f, r) {
  const { default: ExcelJS } = await import('exceljs')
  const inf = informeVenta(f, r)
  const buf = await armarExcelVenta(ExcelJS, f, r).xlsx.writeBuffer()
  const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
  const a = document.createElement('a')
  a.href = url
  a.download = nombreArchivo(inf, f, 'xlsx')
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
