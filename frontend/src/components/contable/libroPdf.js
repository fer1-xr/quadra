/**
 * QUADRA · libros en PDF, estilo contabilidad clásica
 * Hoja cuadriculada de 5 mm, doble línea roja de margen, encabezado con el folio,
 * la rúbrica estampada en cada hoja y transporte de totales (Vienen / Van).
 * Las filas miden 5 mm: caen justo sobre la cuadrícula.
 */
import jsPDF from 'jspdf'
import { gs, fechaCorta, compararCodigos, MESES } from '../../services/contabilidad'
import { ingresosEgresos, filasEstado, resultadoDe, detallesInventario } from '../../services/informes'
import { TIPOS, TIPOS_FISCALES, totalesDe } from '../../services/contabilidad'
import { enLibroIva } from '../../services/irp'

/* ── paleta del papel ───────────────────────────────────────── */
export const PAPEL = {
  fondo: '#fffefa',
  grilla: '#d3e5e4',
  grillaFuerte: '#b9d4d3',
  margen: '#d9534f',
  tinta: '#0b1b33',
  tinta2: '#3a4a63',
  tinta3: '#6b7a90',
  regla: '#6f8ea0',
  cabecera: '#e9f2ef',
  grupo: '#f2f7f4'
}

const CELDA = 5
const FILA = 5

/** fondo cuadriculado de toda la hoja + doble margen rojo */
export const papelCuadriculado = (doc, { margenRojo = 14 } = {}) => {
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  doc.setFillColor(PAPEL.fondo)
  doc.rect(0, 0, W, H, 'F')
  for (let x = 0; x <= W; x += CELDA) {
    const fuerte = Math.round(x / CELDA) % 5 === 0
    doc.setDrawColor(fuerte ? PAPEL.grillaFuerte : PAPEL.grilla)
    doc.setLineWidth(fuerte ? 0.12 : 0.07)
    doc.line(x, 0, x, H)
  }
  for (let y = 0; y <= H; y += CELDA) {
    const fuerte = Math.round(y / CELDA) % 5 === 0
    doc.setDrawColor(fuerte ? PAPEL.grillaFuerte : PAPEL.grilla)
    doc.setLineWidth(fuerte ? 0.12 : 0.07)
    doc.line(0, y, W, y)
  }
  if (margenRojo) {
    doc.setDrawColor(PAPEL.margen)
    doc.setLineWidth(0.25)
    doc.line(margenRojo - 1.2, 0, margenRojo - 1.2, H)
    doc.line(margenRojo - 0.4, 0, margenRojo - 0.4, H)
  }
}

const recortar = (doc, txt, w) => {
  const s = String(txt ?? '')
  if (!s) return ''
  if (doc.getTextWidth(s) <= w) return s
  let t = s
  while (t.length > 1 && doc.getTextWidth(`${t}…`) > w) t = t.slice(0, -1)
  return `${t}…`
}

const fmtMonto = (v) => (v === '' || v == null ? '' : gs(v))

/** medidas de la rúbrica en mm (respeta la proporción, alto máximo 24 mm) */
const medidaRubrica = (r) => {
  if (!r?.imagen) return null
  const ancho = Math.max(18, Math.min(60, Number(r.anchoMm) || 36))
  const prop = r.imagenAncho && r.imagenAlto ? r.imagenAlto / r.imagenAncho : 0.6
  let w = ancho
  let h = w * prop
  if (h > 24) { h = 24; w = h / prop }
  return { w, h }
}

const estampar = (doc, rubrica, x, y, w, h) => {
  try {
    const op = Math.max(0.3, Math.min(1, Number(rubrica.opacidad) || 0.92))
    if (doc.GState && op < 1) doc.setGState(new doc.GState({ opacity: op }))
    doc.addImage(rubrica.imagen, rubrica.imagenTipo || (rubrica.imagen.startsWith('data:image/png') ? 'PNG' : 'JPEG'), x, y, w, h, undefined, 'FAST')
    if (doc.GState && op < 1) doc.setGState(new doc.GState({ opacity: 1 }))
  } catch (e) {
    console.error('No se pudo estampar la rúbrica:', e)
  }
}

/**
 * Libro en PDF.
 * cols:   [{ t, w (proporción), der, monto (clave en m), mono }]
 * lineas: { tipo: 'fila', c: [celdas], m: { clave: número } }
 *         { tipo: 'grupo', texto } · { tipo: 'glosa', texto, col } · { tipo: 'subtotal', texto, m }
 * op:     { titulo, contribuyente, periodo, folioInicial, rubrica, conRubrica, cuadricula,
 *           transporte, totales, orientacion, folioTexto }
 * Devuelve { doc, hojas }.
 */
export function libroPdf({ cols, lineas }, op) {
  const doc = new jsPDF({ orientation: op.orientacion || 'portrait', unit: 'mm', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const IZQ = 18
  const DER = 10
  const total = W - IZQ - DER
  const suma = cols.reduce((s, c) => s + (c.w || 1), 0)
  const xs = []
  let acc = IZQ
  cols.forEach((c) => { xs.push(acc); acc += ((c.w || 1) / suma) * total })
  const anchoCol = (i) => ((cols[i].w || 1) / suma) * total
  const montos = cols.map((c, i) => [c, i]).filter(([c]) => c.monto)
  const conMontos = montos.length > 0
  const folio0 = Math.max(1, Number(op.folioInicial) || 1)
  const rub = op.conRubrica && op.rubrica?.imagen ? op.rubrica : null
  const med = medidaRubrica(rub)
  const pos = rub?.posicion || 'sup-der'
  const abajo = med && pos.startsWith('inf')
  const limite = H - 14 - (abajo ? med.h + 2 : 0)
  const emitido = new Date().toLocaleDateString('es-PY')

  let pagina = 0
  let y = 0
  let topeTabla = 0
  const acumulado = {}
  montos.forEach(([c]) => { acumulado[c.monto] = 0 })

  const encabezado = () => {
    const folio = folio0 + pagina
    if (op.cuadricula !== false) papelCuadriculado(doc, { margenRojo: IZQ - 2 })
    // rúbrica arriba: deja lugar al texto del contribuyente
    let textoX = IZQ
    let textoW = W - IZQ - DER - 38
    if (med && pos === 'sup-izq') { textoX = IZQ + med.w + 4; textoW -= med.w + 4 }
    if (med && pos === 'sup-der') textoW -= med.w + 4

    doc.setTextColor(PAPEL.tinta)
    doc.setFont('times', 'bold')
    doc.setFontSize(12)
    doc.text(recortar(doc, op.contribuyente.razonSocial, textoW), textoX, 12)
    doc.setFont('times', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(PAPEL.tinta2)
    doc.text(recortar(doc, `RUC ${op.contribuyente.ruc || '—'}  ·  Ejercicio ${op.ejercicio}`, textoW), textoX, 16.6)
    if (op.periodo) doc.text(recortar(doc, op.periodo, textoW), textoX, 20.6)

    // casilla del folio
    const fw = 32
    const fx = W - DER - fw
    doc.setDrawColor(PAPEL.tinta)
    doc.setLineWidth(0.35)
    doc.setFillColor('#ffffff')
    doc.rect(fx, 6, fw, 15, 'FD')
    doc.setLineWidth(0.15)
    doc.rect(fx + 0.8, 6.8, fw - 1.6, 13.4)
    doc.setFont('times', 'bold')
    doc.setFontSize(6.5)
    doc.setTextColor(PAPEL.tinta3)
    doc.text(op.folioTexto === false ? 'PÁGINA' : 'FOLIO Nº', fx + fw / 2, 10.4, { align: 'center' })
    doc.setFont('courier', 'bold')
    doc.setFontSize(14)
    doc.setTextColor(PAPEL.tinta)
    doc.text(String(folio).padStart(4, '0'), fx + fw / 2, 17.4, { align: 'center' })

    // título entre dos reglas dobles
    const ty = 25
    doc.setDrawColor(PAPEL.tinta)
    doc.setLineWidth(0.45)
    doc.line(IZQ, ty, W - DER, ty)
    doc.setLineWidth(0.15)
    doc.line(IZQ, ty + 0.9, W - DER, ty + 0.9)
    doc.setFont('times', 'bold')
    doc.setFontSize(12.5)
    doc.setTextColor(PAPEL.tinta)
    doc.setCharSpace(0.9)
    doc.text(op.titulo.toUpperCase(), W / 2, ty + 6.4, { align: 'center' })
    doc.setCharSpace(0)
    doc.setLineWidth(0.15)
    doc.line(IZQ, ty + 8.6, W - DER, ty + 8.6)
    doc.setLineWidth(0.45)
    doc.line(IZQ, ty + 9.5, W - DER, ty + 9.5)

    // rúbrica
    if (med) {
      const rx = pos.endsWith('der') ? (pos === 'sup-der' ? fx - med.w - 3 : W - DER - med.w) : IZQ
      const ry = pos.startsWith('sup') ? Math.max(3, 23 - med.h) : H - 13 - med.h
      estampar(doc, rub, rx, ry, med.w, med.h)
    }

    // cabecera de la tabla: 2 celdas de alto, alineada a la grilla
    y = Math.ceil((ty + 12) / CELDA) * CELDA
    topeTabla = y
    doc.setFillColor(PAPEL.cabecera)
    doc.rect(IZQ, y, total, FILA * 2, 'F')
    doc.setFont('times', 'bold')
    doc.setFontSize(7.6)
    doc.setTextColor(PAPEL.tinta)
    cols.forEach((c, i) => {
      const lineasTit = doc.splitTextToSize(c.t.toUpperCase(), anchoCol(i) - 2).slice(0, 2)
      const y0 = y + (lineasTit.length > 1 ? 4 : 6.1)
      lineasTit.forEach((l, k) => doc.text(l, xs[i] + anchoCol(i) / 2, y0 + k * 3.2, { align: 'center' }))
    })
    doc.setDrawColor(PAPEL.tinta)
    doc.setLineWidth(0.4)
    doc.line(IZQ, y, W - DER, y)
    doc.setLineWidth(0.15)
    doc.line(IZQ, y + FILA * 2 - 0.7, W - DER, y + FILA * 2 - 0.7)
    doc.setLineWidth(0.4)
    doc.line(IZQ, y + FILA * 2, W - DER, y + FILA * 2)
    y += FILA * 2
  }

  const filaMontos = (texto, m, estilo) => {
    const fijas = montos.length ? montos[0][1] : cols.length
    if (estilo === 'transporte') {
      doc.setFillColor('#f6f3e8')
      doc.rect(IZQ, y, total, FILA, 'F')
    }
    doc.setFont('times', estilo === 'transporte' ? 'italic' : 'bold')
    doc.setFontSize(8)
    doc.setTextColor(estilo === 'transporte' ? PAPEL.tinta2 : PAPEL.tinta)
    const xt = fijas > 0 ? xs[fijas - 1] + anchoCol(fijas - 1) - 1.6 : IZQ + 1.6
    doc.text(texto, xt, y + 3.5, fijas > 0 ? { align: 'right' } : undefined)
    doc.setFont('courier', 'bold')
    doc.setFontSize(7.8)
    montos.forEach(([c, i]) => doc.text(fmtMonto(m[c.monto] || 0), xs[i] + anchoCol(i) - 1.4, y + 3.5, { align: 'right' }))
    doc.setDrawColor(PAPEL.tinta)
    doc.setLineWidth(0.3)
    doc.line(IZQ, y, W - DER, y)
    if (estilo === 'total') {
      doc.setLineWidth(0.3)
      doc.line(IZQ, y + FILA - 0.8, W - DER, y + FILA - 0.8)
      doc.line(IZQ, y + FILA, W - DER, y + FILA)
    }
    y += FILA
  }

  const cerrarHoja = (ultima) => {
    if (!ultima && op.transporte !== false && conMontos) filaMontos('Van', acumulado, 'transporte')
    // reglas verticales y marco de la tabla
    doc.setDrawColor(PAPEL.regla)
    doc.setLineWidth(0.15)
    xs.slice(1).forEach((x) => doc.line(x, topeTabla, x, y))
    doc.setDrawColor(PAPEL.tinta)
    doc.setLineWidth(0.4)
    doc.rect(IZQ, topeTabla, total, y - topeTabla)
    // pie
    doc.setFont('times', 'italic')
    doc.setFontSize(7.5)
    doc.setTextColor(PAPEL.tinta3)
    doc.text(recortar(doc, `${op.titulo} · ${op.contribuyente.razonSocial}`, total / 2), IZQ, H - 7)
    doc.text(`Emitido el ${emitido} con Quadra`, W / 2, H - 7, { align: 'center' })
    doc.setFont('times', 'bold')
    doc.setTextColor(PAPEL.tinta)
    doc.text(`${op.folioTexto === false ? 'Página' : 'Folio'} ${folio0 + pagina}`, W - DER, H - 7, { align: 'right' })
  }

  const nuevaHoja = () => {
    cerrarHoja(false)
    doc.addPage()
    pagina += 1
    encabezado()
    if (pagina > 0 && op.transporte !== false && conMontos) filaMontos('Vienen', acumulado, 'transporte')
  }

  encabezado()
  const reserva = conMontos ? FILA : 0
  lineas.forEach((l, k) => {
    const sigue = lineas[k + 1]
    // un asiento (o el arranque de una cuenta) no se parte entre hojas si entra entero en una
    const alto = l.bloque ? l.bloque * FILA : l.tipo === 'grupo' && sigue ? FILA * 2 : FILA
    const cabeEnHoja = alto <= limite - reserva - topeTabla - FILA * 2
    if (y + (cabeEnHoja ? alto : FILA) > limite - reserva) nuevaHoja()

    if (l.tipo === 'grupo') {
      doc.setFillColor(PAPEL.grupo)
      doc.rect(IZQ, y, total, FILA, 'F')
      doc.setFont('times', 'bold')
      doc.setFontSize(8.4)
      doc.setTextColor(PAPEL.tinta)
      doc.text(recortar(doc, l.texto, total - 4), IZQ + 1.8, y + 3.6)
      doc.setDrawColor(PAPEL.regla)
      doc.setLineWidth(0.2)
      doc.line(IZQ, y + FILA, W - DER, y + FILA)
      y += FILA
      return
    }
    if (l.tipo === 'glosa') {
      const i = l.col || 0
      doc.setFont('times', 'italic')
      doc.setFontSize(7.6)
      doc.setTextColor(PAPEL.tinta2)
      const w = (montos.length ? xs[montos[0][1]] : W - DER) - xs[i] - 3
      doc.text(recortar(doc, l.texto, w), xs[i] + 1.6, y + 3.5)
      y += FILA
      return
    }
    if (l.tipo === 'subtotal') {
      doc.setFont('times', 'bold')
      doc.setFontSize(8)
      doc.setTextColor(PAPEL.tinta)
      const fin = montos.length ? xs[montos[0][1]] : xs[Math.max(1, cols.length - 2)]
      doc.text(recortar(doc, l.texto, fin - IZQ - 3), IZQ + 1.6, y + 3.5)
      doc.setFont('courier', 'bold')
      doc.setFontSize(7.6)
      cols.forEach((c, i) => {
        const v = c.monto ? l.m?.[c.monto] : l.extra?.[i]
        if (v === '' || v == null) return
        doc.text(typeof v === 'number' ? fmtMonto(v) : String(v), xs[i] + anchoCol(i) - 1.4, y + 3.5, { align: 'right' })
      })
      doc.setDrawColor(PAPEL.tinta2)
      doc.setLineWidth(0.25)
      doc.line(IZQ, y + 0.1, W - DER, y + 0.1)
      y += FILA
      return
    }
    // fila común
    cols.forEach((c, i) => {
      const v = c.monto ? l.m?.[c.monto] : l.c?.[i]
      if (v === '' || v == null || (c.monto && !v && !l.ceros)) return
      const txt = c.monto ? fmtMonto(v) : String(v)
      if (c.monto || c.mono) { doc.setFont('courier', 'normal'); doc.setFontSize(7.5) } else { doc.setFont('times', l.negrita ? 'bold' : 'normal'); doc.setFontSize(8.2) }
      doc.setTextColor(c.monto && v < 0 ? '#b4372b' : PAPEL.tinta)
      const sangria = !c.monto && i === (l.sangriaCol ?? -1) ? (l.sangria || 0) : 0
      const t = recortar(doc, txt, anchoCol(i) - 2.8 - sangria)
      if (c.monto || c.der) doc.text(t, xs[i] + anchoCol(i) - 1.4, y + 3.5, { align: 'right' })
      else doc.text(t, xs[i] + 1.4 + sangria, y + 3.5)
    })
    montos.forEach(([c]) => { acumulado[c.monto] += Number(l.m?.[c.monto]) || 0 })
    y += FILA
  })

  if (conMontos && op.totales !== false) {
    if (y + FILA > limite) nuevaHoja()
    filaMontos('Totales', acumulado, 'total')
  }
  cerrarHoja(true)
  return { doc, hojas: pagina + 1 }
}

/* ── armado de cada libro ───────────────────────────────────── */

const enRango = (fecha, desde, hasta) => {
  const f = String(fecha || '')
  return f >= desde && f <= hasta
}

export const textoPeriodo = (desde, hasta) => {
  const [y1, m1] = desde.split('-').map(Number)
  const [y2, m2] = hasta.split('-').map(Number)
  if (y1 === y2 && m1 === 1 && m2 === 12) return `Ejercicio completo ${y1}`
  if (y1 === y2 && m1 === m2) return `Período: ${MESES[m1 - 1]} ${y1}`
  return `Período: ${MESES[m1 - 1]} ${y1} a ${MESES[m2 - 1]} ${y2}`
}

const libroDiario = (L, desde, hasta) => {
  const cols = [
    { t: 'Fecha', w: 9.5 }, { t: 'Nº', w: 5.5, der: true, mono: true }, { t: 'Cuenta', w: 11, mono: true },
    { t: 'Denominación', w: 38 }, { t: 'Debe', w: 15, monto: 'debe' }, { t: 'Haber', w: 15, monto: 'haber' }
  ]
  const lineas = []
  L.diario.filter((a) => enRango(a.fecha, desde, hasta)).forEach((a) => {
    const lin = [...a.lineas].sort((x, y) => (y.debe ? 1 : 0) - (x.debe ? 1 : 0))
    lin.forEach((l, i) => {
      lineas.push({
        bloque: i ? undefined : lin.length + (a.concepto ? 1 : 0),
        tipo: 'fila',
        c: [i ? '' : fechaCorta(a.fecha), i ? '' : a.numero, l.cuenta, `${l.haber ? 'a ' : ''}${L.nombreCuenta(l.cuenta)}`],
        m: { debe: l.debe, haber: l.haber },
        sangriaCol: 3, sangria: l.haber ? 6 : 0
      })
    })
    if (a.concepto) lineas.push({ tipo: 'glosa', texto: a.concepto, col: 3 })
  })
  return { cols, lineas, orientacion: 'portrait' }
}

const libroMayor = (L, desde, hasta) => {
  const cols = [
    { t: 'Fecha', w: 9.5 }, { t: 'Nº', w: 5.5, der: true, mono: true }, { t: 'Concepto', w: 36.5 },
    { t: 'Debe', w: 14, monto: 'debe' }, { t: 'Haber', w: 14, monto: 'haber' }, { t: 'Saldo', w: 15, der: true, mono: true }
  ]
  const lineas = []
  ;[...L.mayor.values()].sort((a, b) => compararCodigos(a.cuenta, b.cuenta)).forEach((c) => {
    const previos = c.movimientos.filter((m) => String(m.fecha) < desde)
    const del = c.movimientos.filter((m) => enRango(m.fecha, desde, hasta))
    if (!del.length) return
    lineas.push({ tipo: 'grupo', texto: `${c.cuenta}  ·  ${L.nombreCuenta(c.cuenta)}`, bloque: Math.min(6, del.length + 2 + (previos.length ? 1 : 0)) })
    const anterior = previos.length ? previos[previos.length - 1].saldo : 0
    if (previos.length) lineas.push({ tipo: 'fila', c: ['', '', 'Saldo anterior', '', '', gs(anterior)], m: {} })
    let d = 0
    let h = 0
    del.forEach((m) => {
      d += m.debe; h += m.haber
      lineas.push({ tipo: 'fila', c: [fechaCorta(m.fecha), m.numero, m.concepto, '', '', gs(m.saldo)], m: { debe: m.debe, haber: m.haber } })
    })
    lineas.push({ tipo: 'subtotal', texto: `Movimiento y saldo de ${c.cuenta}`, m: { debe: d, haber: h }, extra: { 5: gs(del[del.length - 1].saldo) } })
  })
  return { cols, lineas, orientacion: 'portrait', totales: false, transporte: false }
}

const libroIva = (L, lado, desde, hasta) => {
  const cols = [
    { t: 'Fecha', w: 8 }, { t: 'Comprobante', w: 9 }, { t: 'Timbrado', w: 8, mono: true }, { t: 'Número', w: 11, mono: true },
    { t: 'RUC', w: 9, mono: true }, { t: lado === 'compra' ? 'Proveedor' : 'Cliente', w: 22 },
    { t: 'Gravada 10%', w: 10, monto: 'b10' }, { t: 'IVA 10%', w: 8.5, monto: 'i10' }, { t: 'Gravada 5%', w: 10, monto: 'b5' },
    { t: 'IVA 5%', w: 8, monto: 'i5' }, { t: 'Exenta', w: 9.5, monto: 'ex' }, { t: 'Total', w: 11, monto: 'tot' }
  ]
  const lineas = L.comprobantes.items
    .filter((d) => TIPOS_FISCALES.includes(d.tipo) && TIPOS[d.tipo].lado === lado && enLibroIva(d) && enRango(d.fecha, desde, hasta))
    .sort((a, b) => (a.fecha || '').localeCompare(b.fecha || '') || (a.numero || '').localeCompare(b.numero || ''))
    .map((d) => {
      const s = TIPOS[d.tipo].signo
      const x = totalesDe(d)
      return {
        tipo: 'fila',
        c: [fechaCorta(d.fecha), TIPOS[d.tipo].corto || TIPOS[d.tipo].label, d.timbrado, d.numero, d.personaRuc, d.personaNombre],
        m: { b10: s * x.base10, i10: s * x.iva10, b5: s * x.base5, i5: s * x.iva5, ex: s * x.ex, tot: s * x.total }
      }
    })
  return { cols, lineas, orientacion: 'landscape' }
}

const libroIngEgr = (L, desde, hasta) => {
  const cols = [
    { t: 'Fecha', w: 8 }, { t: 'Comprobante', w: 12 }, { t: 'Número', w: 12, mono: true }, { t: 'RUC', w: 10, mono: true },
    { t: 'Razón social', w: 30 }, { t: 'Ingreso', w: 13, monto: 'ing' }, { t: 'Egreso', w: 13, monto: 'egr' }
  ]
  const lineas = ingresosEgresos(L.comprobantes.items, L.ejercicio)
    .filter((m) => enRango(m.fecha, desde, hasta))
    .map((m) => ({ tipo: 'fila', c: [fechaCorta(m.fecha), m.label, m.numero, m.ruc, m.nombre], m: { ing: m.ingreso, egr: m.egreso } }))
  return { cols, lineas, orientacion: 'portrait' }
}

const libroInventario = (L) => {
  const cols = [{ t: 'Código', w: 12, mono: true }, { t: 'Cuenta / detalle', w: 48 }, { t: 'Parcial', w: 16, der: true, mono: true }, { t: 'Total', w: 16, der: true, mono: true }]
  const det = detallesInventario({ docs: L.comprobantes.items, activos: L.activos.items, ejercicio: L.ejercicio, existencias: L.existencias })
  const lineas = []
  const estado = (raices) => filasEstado(L.plan, L.tot, raices).forEach((f) => {
    lineas.push({ tipo: 'fila', c: [f.codigo, f.nombre, '', gs(f.saldo)], sangriaCol: 1, sangria: (f.nivel - 1) * 3, negrita: f.nivel <= 2 })
    ;(f.nivel === 4 ? det.get(f.codigo) || [] : []).forEach((x) => lineas.push({ tipo: 'fila', c: ['', x.detalle, gs(x.importe), ''], sangriaCol: 1, sangria: 12 }))
  })
  const res = resultadoDe(L.tot)
  lineas.push({ tipo: 'grupo', texto: `Inventario al 31/12/${L.ejercicio}` })
  estado(['1', '2', '3'])
  lineas.push({ tipo: 'subtotal', texto: 'Resultado del ejercicio (a patrimonio)', extra: { 3: gs(res) } })
  lineas.push({ tipo: 'grupo', texto: 'Balance General' })
  const activo = L.tot.get('1') || 0
  const pasivo = L.tot.get('2') || 0
  const pn = L.tot.get('3') || 0
  lineas.push({ tipo: 'fila', c: ['1', 'Total del Activo', '', gs(activo)], negrita: true })
  lineas.push({ tipo: 'fila', c: ['2', 'Total del Pasivo', gs(pasivo), ''] })
  lineas.push({ tipo: 'fila', c: ['3', 'Patrimonio neto', gs(pn), ''] })
  lineas.push({ tipo: 'fila', c: ['', 'Resultado del ejercicio', gs(res), ''] })
  lineas.push({ tipo: 'subtotal', texto: 'Total Pasivo y Patrimonio neto', extra: { 3: gs(pasivo + pn + res) } })
  lineas.push({ tipo: 'grupo', texto: 'Estado de Resultados' })
  estado(['4', '5'])
  lineas.push({ tipo: 'subtotal', texto: res >= 0 ? 'Utilidad del ejercicio' : 'Pérdida del ejercicio', extra: { 3: gs(res) } })
  return { cols, lineas, orientacion: 'portrait', totales: false, transporte: false }
}

/** columnas y líneas de un libro en un período (desde/hasta: AAAA-MM-DD) */
export const armarLibro = (L, libro, desde, hasta) => {
  switch (libro) {
    case 'ct-diario': return libroDiario(L, desde, hasta)
    case 'ct-mayor': return libroMayor(L, desde, hasta)
    case 'ct-libro-compras': return libroIva(L, 'compra', desde, hasta)
    case 'ct-libro-ventas': return libroIva(L, 'venta', desde, hasta)
    case 'ct-ingresos-egresos': return libroIngEgr(L, desde, hasta)
    case 'ct-inventario': return libroInventario(L)
    default: return { cols: [], lineas: [] }
  }
}
