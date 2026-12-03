/**
 * QUADRA · piezas comunes de los reportes en PDF (jsPDF, en milímetros):
 * encabezado, tarjetas de cifras, tablas con salto de página,
 * gráfico de líneas vectorial y pie con número de página.
 */
import jsPDF from 'jspdf'
import { gs } from '../../services/contabilidad'
import { papelCuadriculado, PAPEL } from './libroPdf'

export const TINTA = '#0b1b33'
export const TINTA_2 = '#3a4a63'
export const TINTA_3 = '#6b7a90'
const LINEA = '#dce5f0'
const GRILLA = '#e9edf2'
const MARGEN = 14

/** hoja A4 sobre papel cuadriculado (cada hoja nueva trae el mismo fondo) */
export const nuevoPdf = (orientacion = 'portrait', { cuadricula = true, blancoYNegro = false } = {}) => {
  const doc = new jsPDF({ orientation: orientacion, unit: 'mm', format: 'a4' })
  if (blancoYNegro) {
    // documento sobrio (balances): letra Helvetica, tinta y líneas negras, sin rellenos.
    // Se aplica acá para que las piezas comunes (tablas, firmas, pie) no cambien.
    const { setFont, setTextColor, setDrawColor, setFillColor } = doc
    doc.setFont = (fuente, ...resto) => setFont.call(doc, fuente === 'times' ? 'helvetica' : fuente, ...resto)
    doc.setTextColor = () => setTextColor.call(doc, 0, 0, 0)
    doc.setDrawColor = () => setDrawColor.call(doc, 0, 0, 0)
    doc.setFillColor = () => setFillColor.call(doc, 255, 255, 255)
  }
  if (cuadricula) {
    papelCuadriculado(doc, { margenRojo: MARGEN - 3 })
    doc.internal.events.subscribe('addPage', () => papelCuadriculado(doc, { margenRojo: MARGEN - 3 }))
  }
  return doc
}

const ancho = (doc) => doc.internal.pageSize.getWidth()
const alto = (doc) => doc.internal.pageSize.getHeight()

/** título, contribuyente y período; devuelve la y donde sigue el contenido */
export const encabezadoPdf = (doc, { titulo, lineas = [] }) => {
  const W = ancho(doc)
  // título de libro: entre reglas dobles, en serif
  doc.setDrawColor(TINTA)
  doc.setLineWidth(0.45)
  doc.line(MARGEN, 10, W - MARGEN, 10)
  doc.setLineWidth(0.15)
  doc.line(MARGEN, 10.9, W - MARGEN, 10.9)
  doc.setFont('times', 'bold')
  doc.setFontSize(16)
  doc.setTextColor(TINTA)
  doc.text(titulo, MARGEN, 18.5)
  doc.setFont('times', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(TINTA_2)
  lineas.forEach((l, i) => doc.text(l, MARGEN, 24.5 + i * 4.6))
  const y = 24.5 + lineas.length * 4.6
  doc.setDrawColor(TINTA)
  doc.setLineWidth(0.15)
  doc.line(MARGEN, y - 0.9, W - MARGEN, y - 0.9)
  doc.setLineWidth(0.45)
  doc.line(MARGEN, y, W - MARGEN, y)
  return y + 7
}

/** fila de tarjetas { label, valor, nota } */
export const cifrasPdf = (doc, y, items) => {
  const w = (ancho(doc) - MARGEN * 2 - (items.length - 1) * 4) / items.length
  items.forEach((it, i) => {
    const x = MARGEN + i * (w + 4)
    doc.setFillColor('#ffffff')
    doc.setDrawColor(PAPEL.regla)
    doc.setLineWidth(0.2)
    doc.rect(x, y, w, 20, 'FD')
    doc.setDrawColor(TINTA)
    doc.setLineWidth(0.15)
    doc.line(x + 3, y + 18.2, x + w - 3, y + 18.2)
    doc.line(x + 3, y + 18.8, x + w - 3, y + 18.8)
    doc.setFont('times', 'bold')
    doc.setFontSize(7.5)
    doc.setTextColor(TINTA_3)
    doc.text(it.label.toUpperCase(), x + 4, y + 6)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(TINTA)
    doc.text(it.valor, x + 4, y + 12.5)
    if (it.nota) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(7.5)
      doc.setTextColor(TINTA_2)
      doc.text(doc.splitTextToSize(it.nota, w - 8)[0], x + 4, y + 17)
    }
  })
  return y + 26
}

export const subtituloPdf = (doc, y, texto, nota) => {
  doc.setFont('times', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(TINTA)
  doc.text(texto, MARGEN, y)
  if (nota) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(TINTA_3)
    doc.text(nota, MARGEN, y + 4.5)
    return y + 9
  }
  return y + 5
}

/** si no entra `necesita` mm, salta de página */
export const asegurar = (doc, y, necesita) => {
  if (y + necesita <= alto(doc) - 16) return y
  paginaNueva(doc)
  return 18
}

/** hoja nueva del mismo tamaño y orientación que la actual */
export const paginaNueva = (doc, orientacion) => {
  const w = ancho(doc)
  const h = alto(doc)
  const apaisada = orientacion ? orientacion === 'landscape' : w > h
  doc.addPage('a4', apaisada ? 'landscape' : 'portrait')
}

/**
 * Tabla del estilo de los informes. cols: [{ t, w (proporción), der, sangria }];
 * filas: arrays de texto; estilos por fila: { tipo: 'grupo' | 'subtotal' | 'total' | 'blanco',
 * tono, nota (segunda línea chica bajo la primera columna), sangria (mm, en la columna con
 * `sangria`), fondo (color de la fila) }.
 * op: { supra: [{ t, span }] fila de grupos sobre la cabecera, letra (tamaño base),
 *       mayusculas (cabecera en mayúsculas, por defecto sí) }.
 */
export const tablaPdf = (doc, y, { cols, filas, estilos = [], supra, letra = 8.4, mayusculas = true }) => {
  const total = ancho(doc) - MARGEN * 2
  const suma = cols.reduce((s, c) => s + (c.w || 1), 0)
  const xs = []
  let acc = MARGEN
  cols.forEach((c) => { xs.push(acc); acc += ((c.w || 1) / suma) * total })
  const anchoCol = (i) => ((cols[i].w || 1) / suma) * total
  const ALTO = letra * 0.667
  const letraCab = Math.min(7.6, letra - 0.6)

  const cabecera = () => {
    doc.setFont('times', 'bold')
    doc.setFontSize(letraCab)
    const partes = cols.map((c, i) => doc.splitTextToSize(mayusculas ? c.t.toUpperCase() : c.t, anchoCol(i) - 2.4))
    const lineas = Math.max(1, ...partes.map((p) => p.length))
    const hSupra = supra ? 5 : 0
    const h = 2.4 + lineas * letraCab * 0.42
    doc.setFillColor(PAPEL.cabecera)
    doc.rect(MARGEN, y - 0.6, total, hSupra + h + 0.6, 'F')
    doc.setDrawColor(TINTA)
    doc.setLineWidth(0.35)
    doc.line(MARGEN, y - 0.6, MARGEN + total, y - 0.6)
    doc.setTextColor(TINTA)
    if (supra) {
      let k = 0
      supra.forEach((g) => {
        const x0 = xs[k]
        const x1 = xs[k + g.span - 1] + anchoCol(k + g.span - 1)
        if (g.t) {
          doc.text(g.t.toUpperCase(), (x0 + x1) / 2, y + 3, { align: 'center' })
          doc.setDrawColor(PAPEL.regla)
          doc.setLineWidth(0.15)
          doc.line(x0 + 1, y + 4.2, x1 - 1, y + 4.2)
        }
        k += g.span
      })
    }
    const y0 = y + hSupra
    partes.forEach((p, i) => p.forEach((l, k) => {
      const ty = y0 + 3.1 + k * letraCab * 0.42 + (lineas - p.length) * letraCab * 0.42
      doc.text(l, cols[i].der ? xs[i] + anchoCol(i) - 1.5 : xs[i] + 1.5, ty, cols[i].der ? { align: 'right' } : undefined)
    }))
    doc.setDrawColor(TINTA)
    doc.setLineWidth(0.15)
    doc.line(MARGEN, y0 + h - 0.7, MARGEN + total, y0 + h - 0.7)
    doc.setLineWidth(0.35)
    doc.line(MARGEN, y0 + h, MARGEN + total, y0 + h)
    y = y0 + h + 1
  }
  cabecera()

  filas.forEach((fila, n) => {
    const e = estilos[n] || {}
    if (e.tipo === 'blanco') { y += 1.6; return }
    // los textos largos parten en hasta 3 renglones; los importes quedan en el primero
    doc.setFont('times', e.tipo || e.negrita ? 'bold' : 'normal')
    doc.setFontSize(e.tipo === 'total' ? letra + 0.4 : letra)
    const partes = e.tipo === 'grupo' ? [] : fila.map((v, i) => (v === '' || v == null ? [] : cols[i].der
      ? [String(v)]
      : doc.splitTextToSize(String(v), anchoCol(i) - 3 - (cols[i].sangria ? e.sangria || 0 : 0)).slice(0, 3)))
    const extra = Math.max(0, ...partes.map((p) => p.length - 1)) * letra * 0.4
    const alturaFila = (e.nota ? ALTO + 3.8 : ALTO) + extra
    if (y + alturaFila > alto(doc) - 16) { paginaNueva(doc); y = 18; cabecera() }
    if (e.tipo === 'grupo') {
      doc.setFillColor(e.fondo || PAPEL.grupo)
      doc.rect(MARGEN, y - 0.6, total, alturaFila, 'F')
      doc.setFont('times', 'bold')
      doc.setFontSize(letra + 0.2)
      doc.setTextColor(TINTA)
      doc.text(String(fila[0] ?? ''), MARGEN + 1.5, y + letra * 0.4)
      y += alturaFila
      return
    }
    if (e.fondo) {
      doc.setFillColor(e.fondo)
      doc.rect(MARGEN, y - 0.6, total, alturaFila, 'F')
    }
    doc.setFont('times', e.tipo || e.negrita ? 'bold' : 'normal')
    doc.setFontSize(e.tipo === 'total' ? letra + 0.4 : letra)
    doc.setTextColor(e.tono || TINTA)
    fila.forEach((v, i) => {
      if (v === '' || v == null) return
      const sang = cols[i].sangria ? e.sangria || 0 : 0
      const ty = y + (e.nota && cols[i].der ? letra * 0.64 : letra * 0.43)
      const negativo = cols[i].der && /^-/.test(String(v)) && !e.tono
      if (negativo) doc.setTextColor(PAPEL.margen)
      if (cols[i].der) doc.text(partes[i][0], xs[i] + anchoCol(i) - 1.5, ty, { align: 'right' })
      else partes[i].forEach((l, k) => doc.text(l, xs[i] + 1.5 + sang, ty + k * letra * 0.4))
      if (negativo) doc.setTextColor(e.tono || TINTA)
    })
    if (e.nota) {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(6.8)
      doc.setTextColor(TINTA_3)
      doc.text(doc.splitTextToSize(String(e.nota), anchoCol(0) - 3)[0], xs[0] + 1.5, y + extra + letra * 0.88)
    }
    doc.setDrawColor(e.tipo === 'total' ? TINTA : LINEA)
    doc.setLineWidth(e.tipo === 'total' ? 0.3 : 0.15)
    if (e.tipo === 'total') {
      doc.line(MARGEN, y - 0.6, MARGEN + total, y - 0.6)
      doc.line(MARGEN, y + alturaFila - 1.1, MARGEN + total, y + alturaFila - 1.1)
    }
    doc.line(MARGEN, y + alturaFila - 0.4, MARGEN + total, y + alturaFila - 0.4)
    y += alturaFila
  })
  return y + 4
}

/** líneas de firma repartidas a lo ancho: [{ nombre, rol, ruc }] */
export const firmasPdf = (doc, y, firmas) => {
  const lista = firmas.filter((f) => f && (f.nombre || f.rol))
  if (!lista.length) return y
  // las firmas pueden llegar hasta cerca del pie (la última línea queda 22 mm abajo de y)
  if (y + 22 > alto(doc) - 13) { paginaNueva(doc); y = 18 }
  const W = ancho(doc) - MARGEN * 2
  const w = W / lista.length
  const yl = y + 14
  lista.forEach((f, i) => {
    const cx = MARGEN + w * i + w / 2
    doc.setDrawColor(TINTA)
    doc.setLineWidth(0.25)
    doc.line(cx - Math.min(30, w / 2 - 6), yl, cx + Math.min(30, w / 2 - 6), yl)
    doc.setFont('times', 'bold')
    doc.setFontSize(8.6)
    doc.setTextColor(TINTA)
    doc.text(f.nombre || ' ', cx, yl + 4, { align: 'center' })
    doc.setFont('times', 'normal')
    doc.setFontSize(7.8)
    doc.setTextColor(TINTA_2)
    doc.text([f.rol, f.ruc ? `RUC ${f.ruc}` : ''].filter(Boolean).join(' · '), cx, yl + 8, { align: 'center' })
  })
  return yl + 14
}

/* ── gráfico de líneas ──────────────────────────────────────── */

const pasoLindo = (bruto) => {
  if (bruto <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(bruto))
  const f = bruto / p
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p
}

/** 1.250.000 → "1,3 M"; 350.000 → "350 mil" */
export const abreviar = (n) => {
  const a = Math.abs(n)
  if (a >= 1e9) return `${(n / 1e9).toLocaleString('es-PY', { maximumFractionDigits: 1 })} mil M`
  if (a >= 1e6) return `${(n / 1e6).toLocaleString('es-PY', { maximumFractionDigits: 1 })} M`
  if (a >= 1e3) return `${Math.round(n / 1e3).toLocaleString('es-PY')} mil`
  return gs(n)
}

/** escala del eje Y con ~4 marcas, incluye el cero */
export const escalaY = (todos) => {
  const valores = todos.filter((v) => v != null)
  const max = Math.max(0, ...valores)
  const min = Math.min(0, ...valores)
  const paso = pasoLindo((max - min || 1) / 4)
  const hi = Math.ceil(max / paso) * paso || paso
  const lo = Math.floor(min / paso) * paso
  const marcas = []
  for (let v = lo; v <= hi + paso / 2; v += paso) marcas.push(v)
  return { lo, hi, marcas }
}

/**
 * Gráfico de líneas. etiquetas: textos del eje X; series: [{ nombre, color, valores }];
 * destacados: [{ serie, indice, texto }] (punto grande con rótulo).
 * Devuelve la y debajo del gráfico.
 */
export const graficoLineasPdf = (doc, y, { etiquetas, series, destacados = [], alto: h = 62 }) => {
  const x0 = MARGEN + 16
  const x1 = ancho(doc) - MARGEN
  // leyenda: una muestra de línea + nombre por serie, siempre visible
  doc.setFontSize(8)
  let lx = MARGEN
  series.forEach((s) => {
    doc.setDrawColor(s.color)
    doc.setLineWidth(0.7)
    doc.line(lx, y - 1, lx + 6, y - 1)
    doc.setFillColor(s.color)
    doc.circle(lx + 3, y - 1, 0.8, 'F')
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(TINTA_2)
    doc.text(s.nombre, lx + 8, y)
    lx += 8 + doc.getTextWidth(s.nombre) + 7
  })
  const top = y + 5
  const bottom = top + h
  const { lo, hi, marcas } = escalaY(series.flatMap((s) => s.valores))
  const yDe = (v) => bottom - ((v - lo) / (hi - lo || 1)) * h
  const n = etiquetas.length
  const xDe = (i) => (n <= 1 ? (x0 + x1) / 2 : x0 + 4 + (i / (n - 1)) * (x1 - x0 - 8))

  // grilla recesiva y eje
  doc.setFontSize(6.8)
  doc.setFont('helvetica', 'normal')
  marcas.forEach((v) => {
    doc.setDrawColor(v === 0 ? '#9fb0c6' : GRILLA)
    doc.setLineWidth(v === 0 ? 0.25 : 0.15)
    doc.line(x0, yDe(v), x1, yDe(v))
    doc.setTextColor(TINTA_3)
    doc.text(abreviar(v), x0 - 2, yDe(v) + 1, { align: 'right' })
  })
  const cada = n > 24 ? Math.ceil(n / 12) : n > 12 ? 2 : 1
  etiquetas.forEach((e, i) => { if (i % cada === 0 || i === n - 1) doc.text(e, xDe(i), bottom + 4.2, { align: 'center' }) })

  // líneas (2px ≈ 0,6 mm) con marcadores y anillo del color de fondo
  series.forEach((s) => {
    doc.setDrawColor(s.color)
    doc.setLineWidth(0.6)
    for (let i = 1; i < s.valores.length; i++) {
      if (s.valores[i - 1] != null && s.valores[i] != null) doc.line(xDe(i - 1), yDe(s.valores[i - 1]), xDe(i), yDe(s.valores[i]))
    }
    if (s.valores.length <= 24) {
      s.valores.forEach((v, i) => {
        if (v == null) return
        doc.setFillColor('#ffffff')
        doc.circle(xDe(i), yDe(v), 1.05, 'F')
        doc.setFillColor(s.color)
        doc.circle(xDe(i), yDe(v), 0.75, 'F')
      })
    }
  })

  // destacados: punto grande y rótulo en tinta (no en el color de la serie)
  destacados.forEach((d) => {
    const s = series[d.serie]
    if (!s) return
    const px = xDe(d.indice)
    const py = yDe(s.valores[d.indice])
    doc.setFillColor('#ffffff')
    doc.circle(px, py, 1.9, 'F')
    doc.setFillColor(s.color)
    doc.circle(px, py, 1.4, 'F')
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(7.2)
    doc.setTextColor(TINTA)
    // si otra serie queda más arriba en ese mes, el rótulo va debajo del punto
    const otraArriba = series.some((o, k) => k !== d.serie && o.valores[d.indice] != null && o.valores[d.indice] > s.valores[d.indice])
    const arriba = !otraArriba && py - top > 8
    const align = px > x1 - 30 ? 'right' : px < x0 + 30 ? 'left' : 'center'
    doc.text(d.texto, px, arriba ? py - 3 : py + 5, { align })
  })
  return bottom + 10
}

/** número de página y fecha de emisión en cada hoja */
export const piePdf = (doc, texto) => {
  const total = doc.getNumberOfPages()
  const emitido = new Date().toLocaleDateString('es-PY')
  for (let i = 1; i <= total; i++) {
    doc.setPage(i)
    doc.setDrawColor(TINTA)
    doc.setLineWidth(0.2)
    doc.line(MARGEN, alto(doc) - 11.5, ancho(doc) - MARGEN, alto(doc) - 11.5)
    doc.setFont('times', 'italic')
    doc.setFontSize(8)
    doc.setTextColor(TINTA_3)
    doc.text(`${texto} · Emitido el ${emitido} con Quadra`, MARGEN, alto(doc) - 8)
    doc.text(`Página ${i} de ${total}`, ancho(doc) - MARGEN, alto(doc) - 8, { align: 'right' })
  }
}
