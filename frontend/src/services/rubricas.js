/**
 * QUADRA · Libros rubricados
 * Cada libro (Diario, Mayor, Inventario, Compras, Ventas, Ingresos y Egresos) se
 * rubrica por tomos: un rango de folios con la imagen de la rúbrica (sello y firma
 * del Registro Público, la escribanía o la DNIT). Cada vez que se emite el libro en
 * PDF o impreso se anota qué folios usó, así Quadra sabe cuántas hojas quedan.
 *
 * Registro (workspace_items, kind 'rubrica'):
 * { id, clienteId, libro, tomo, folioDesde, folioHasta, fecha, autoridad, nota,
 *   imagen (data URL), imagenTipo, posicion, anchoMm, opacidad,
 *   emisiones: [{ id, fecha, desde, hasta, hojas, periodo, origen, usuario }] }
 */

/** libros que se rubrican, en el orden en que se muestran */
export const LIBROS_RUBRICA = [
  { id: 'ct-diario', nombre: 'Libro Diario', corto: 'Diario' },
  { id: 'ct-mayor', nombre: 'Libro Mayor', corto: 'Mayor' },
  { id: 'ct-inventario', nombre: 'Libro Inventario y Balances', corto: 'Inventario' },
  { id: 'ct-libro-compras', nombre: 'Libro Compras', corto: 'Compras' },
  { id: 'ct-libro-ventas', nombre: 'Libro Ventas', corto: 'Ventas' },
  { id: 'ct-ingresos-egresos', nombre: 'Libro de Ingresos y Egresos', corto: 'Ingresos y Egresos' }
]

export const POSICIONES = [
  ['sup-der', 'Arriba a la derecha'],
  ['sup-izq', 'Arriba a la izquierda'],
  ['inf-der', 'Abajo a la derecha'],
  ['inf-izq', 'Abajo a la izquierda']
]

export const AUTORIDADES = ['Registro Público de Comercio', 'Escribanía', 'DNIT', 'Otra']

const n = (v, def = 0) => (Number.isFinite(Number(v)) && v !== '' && v != null ? Number(v) : def)

/** emisiones vigentes del tomo, por folio */
export const emisionesDe = (r) => [...(r?.emisiones || [])].sort((a, b) => a.desde - b.desde)

/** folios rubricados, usados, disponibles y el próximo a usar */
export const usoDe = (r) => {
  const desde = Math.max(1, n(r?.folioDesde, 1))
  const hasta = Math.max(desde, n(r?.folioHasta, desde))
  const total = hasta - desde + 1
  const ultima = emisionesDe(r).reduce((m, e) => Math.max(m, n(e.hasta, 0)), desde - 1)
  const siguiente = ultima + 1
  const usados = Math.min(total, Math.max(0, siguiente - desde))
  return { desde, hasta, total, usados, disponibles: Math.max(0, total - usados), siguiente, pct: total ? usados / total : 0 }
}

/** tomos de un libro, del más nuevo al más viejo */
export const tomosDe = (rubricas, libro) => rubricas
  .filter((r) => r.libro === libro)
  .sort((a, b) => n(b.tomo, 1) - n(a.tomo, 1) || String(b.creadoEn || '').localeCompare(String(a.creadoEn || '')))

/** tomo en uso: el más viejo que todavía tiene folios; si todos están llenos, el último */
export const tomoActivo = (rubricas, libro) => {
  const tomos = tomosDe(rubricas, libro)
  const conLugar = [...tomos].reverse().find((r) => usoDe(r).disponibles > 0)
  return conLugar || tomos[0] || null
}

/** total de hojas usadas de un libro, sumando todos sus tomos */
export const hojasUsadas = (rubricas, libro) => tomosDe(rubricas, libro).reduce((s, r) => s + usoDe(r).usados, 0)

export const nuevaRubrica = (libro, tomo = 1, folioDesde = 1) => ({
  libro, tomo, folioDesde, folioHasta: folioDesde + 199, fecha: '', autoridad: AUTORIDADES[0], nota: '',
  imagen: '', imagenTipo: '', posicion: 'sup-der', anchoMm: 36, opacidad: 0.92, emisiones: []
})

/** suma una emisión al tomo (no valida el lugar: eso lo hace quien emite) */
export const conEmision = (r, { hojas, periodo, origen, usuario }) => {
  const { siguiente } = usoDe(r)
  const e = {
    id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    fecha: new Date().toISOString(), desde: siguiente, hasta: siguiente + hojas - 1, hojas, periodo, origen, usuario
  }
  return { ...r, emisiones: [...(r.emisiones || []), e] }
}

/* ── imagen de la rúbrica ───────────────────────────────────── */

export const MAX_RUBRICA_MB = 8
const LADO_MAX = 900

export function errorRubrica(file) {
  if (!file) return 'Elegí una imagen.'
  if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return 'La rúbrica tiene que ser una imagen JPG, PNG o WebP (podés sacarle una foto o escanearla).'
  if (file.size > MAX_RUBRICA_MB * 1024 * 1024) return `La imagen supera los ${MAX_RUBRICA_MB} MB.`
  return null
}

/**
 * Reduce la imagen y, si se pide, vuelve transparente el papel (los píxeles casi
 * blancos), para que el sello y la firma queden «estampados» sobre la hoja.
 * Devuelve { dataUrl, tipo: 'PNG' | 'JPEG', ancho, alto }.
 */
export function prepararRubrica(file, { quitarFondo = true } = {}) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const k = Math.min(1, LADO_MAX / Math.max(img.width, img.height))
      const w = Math.max(1, Math.round(img.width * k))
      const h = Math.max(1, Math.round(img.height * k))
      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img, 0, 0, w, h)
      URL.revokeObjectURL(url)
      if (quitarFondo) {
        const datos = ctx.getImageData(0, 0, w, h)
        const p = datos.data
        for (let i = 0; i < p.length; i += 4) {
          // luminancia: el papel (claro) desaparece de a poco, la tinta queda
          const l = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]
          const a = l >= 228 ? 0 : l >= 180 ? Math.round(((228 - l) / 48) * 255) : 255
          p[i + 3] = Math.min(p[i + 3], a)
        }
        ctx.putImageData(datos, 0, 0)
        resolve({ dataUrl: canvas.toDataURL('image/png'), tipo: 'PNG', ancho: w, alto: h })
      } else {
        resolve({ dataUrl: canvas.toDataURL('image/jpeg', 0.86), tipo: 'JPEG', ancho: w, alto: h })
      }
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('El archivo no es una imagen válida')) }
    img.src = url
  })
}

/** ancho/alto (px) de una imagen ya guardada */
export const medirImagen = (dataUrl) => new Promise((resolve) => {
  if (!dataUrl) { resolve(null); return }
  const img = new Image()
  img.onload = () => resolve({ ancho: img.width, alto: img.height })
  img.onerror = () => resolve(null)
  img.src = dataUrl
})
