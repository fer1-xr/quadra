/**
 * QUADRA · nombre de los archivos que se descargan (PDF, Excel, Word).
 * Todos siguen el mismo formato: Categoría_Reporte_Cliente_Período
 *   Balance_Sumas y Saldos_EJEMPLO DEMO S.A._2026
 *   Libro_IVA Ventas_EJEMPLO DEMO S.A._01-2026 a 03-2026
 *   Formulario_120 IVA_EJEMPLO DEMO S.A._03-2026
 * El guion bajo separa las partes; dentro de cada parte van espacios.
 */

/** quita lo que Windows no acepta en un nombre de archivo y los guiones bajos (son el separador) */
export const limpiarParte = (s) => String(s ?? '')
  .replace(/[\\/:*?"<>|_]+/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()

/** nombre del cliente: razón social, o el RUC si no hay */
export const nombreCliente = (cliente) => {
  if (typeof cliente === 'string') return limpiarParte(cliente)
  return limpiarParte(cliente?.razonSocial || cliente?.nombre || cliente?.ruc || '')
}

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/
const fin = (y, m) => new Date(Number(y), Number(m), 0).getDate()

/**
 * Período legible a partir de dos fechas ISO:
 * el año entero → «2026»; un mes entero → «03-2026»; meses enteros → «01-2026 a 03-2026»;
 * cualquier otro rango → «15-01-2026 a 20-02-2026».
 */
export const periodoArchivo = (desde, hasta) => {
  const a = ISO.exec(String(desde || ''))
  const b = ISO.exec(String(hasta || ''))
  if (!a || !b) return [desde, hasta].filter(Boolean).join(' a ')
  const mesesEnteros = a[3] === '01' && Number(b[3]) === fin(b[1], b[2])
  if (mesesEnteros && a[1] === b[1] && a[2] === '01' && b[2] === '12') return a[1]
  if (mesesEnteros && a[1] === b[1] && a[2] === b[2]) return `${a[2]}-${a[1]}`
  if (mesesEnteros) return `${a[2]}-${a[1]} a ${b[2]}-${b[1]}`
  return `${a[3]}-${a[2]}-${a[1]} a ${b[3]}-${b[2]}-${b[1]}`
}

/** Categoría_Reporte_Cliente_Período (sin extensión) */
export const nombreReporte = (categoria, reporte, cliente, periodo) =>
  // Windows no acepta un nombre que termine en punto o espacio
  [limpiarParte(categoria), limpiarParte(reporte), nombreCliente(cliente), limpiarParte(periodo)].filter(Boolean).join('_').replace(/[.\s]+$/, '') || 'Reporte'

/** una fecha ISO como 03-12-2026 */
export const fechaArchivo = (iso) => {
  const a = ISO.exec(String(iso || ''))
  return a ? `${a[3]}-${a[2]}-${a[1]}` : limpiarParte(iso)
}
