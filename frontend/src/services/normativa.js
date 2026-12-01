/**
 * QUADRA · Normativa paraguaya con vigencia
 * Valores que cambian en el tiempo (salario mínimo, tasas, topes) y normas con su respaldo.
 * Cada valor se pide con una fecha: nunca se pisa un valor viejo, se agrega uno nuevo.
 *
 * respaldo: 'oficial'  = se leyó el texto de la norma o el portal de la DNIT o el MTESS
 *           'material' = sale de una clase o su material; confirmar antes de presentar
 *           'prensa'   = sale de notas de prensa o sitios especializados
 */

/* ── valores con vigencia ───────────────────────────────────── */

const SERIES = {
  // mensual, actividades diversas no especificadas
  salarioMinimo: [
    { desde: '2023-07-01', valor: 2680373, respaldo: 'material' },
    { desde: '2024-07-01', valor: 2798309, respaldo: 'material' },
    { desde: '2025-07-01', valor: 2899048, respaldo: 'material' },
    { desde: '2026-07-01', valor: 3044000, respaldo: 'prensa', norma: 'Decreto 6225/2026' }
  ],
  topeAuditoriaImpositiva: [{ desde: '2020-01-01', valor: 9201143662, respaldo: 'material', norma: 'RG 53/2020' }],
  topeAuditoriaProveedorEstado: [{ desde: '2020-01-01', valor: 6000000000, respaldo: 'material', norma: 'RG 60/2020' }],
  minimoAnticipoIre: [{ desde: '2022-01-01', valor: 10000000, respaldo: 'oficial', norma: 'RG 123/2022' }],
  umbralIrpRsp: [{ desde: '2020-01-01', valor: 80000000, respaldo: 'material', norma: 'Ley 6380/2019, art. 62' }],
  umbralCriptoUsd: [{ desde: '2026-01-01', valor: 5000, respaldo: 'oficial', norma: 'RG 47/2026, art. 3' }]
}

/** entrada vigente a `fecha` (AAAA-MM-DD): { valor, desde, respaldo, norma } o null si todavía no regía */
export const vigente = (serie, fecha) =>
  (SERIES[serie] || []).filter((x) => x.desde <= fecha).pop() || null

export const valorVigente = (serie, fecha) => vigente(serie, fecha)?.valor ?? null

/** jornal mínimo: salario mínimo ÷ 26, en guaraníes enteros */
export const jornalMinimo = (fecha) => {
  const s = valorVigente('salarioMinimo', fecha)
  return s == null ? null : Math.round(s / 26)
}

/* ── retenciones ────────────────────────────────────────────── */

/**
 * base: 'iva'    = sobre el IVA incluido
 *       'total'  = sobre el importe de la operación
 *       'neto'   = sobre el importe sin IVA
 * efectiva = porcentaje final sobre esa base.
 */
export const RETENCIONES = [
  { id: 'iva-designado', label: 'Agente designado', impuesto: 'IVA', base: 'iva', efectiva: 0.3, norma: 'RG 72/2020', respaldo: 'material' },
  { id: 'iva-designado-agricola', label: 'Agente designado, productos agrícolas', impuesto: 'IVA', base: 'iva', efectiva: 0.1, norma: 'RG 72/2020', respaldo: 'material' },
  { id: 'iva-estado', label: 'Estado a proveedores', impuesto: 'IVA', base: 'iva', efectiva: 0.3, norma: 'Decreto 3107/2019, art. 36', respaldo: 'material' },
  { id: 'iva-estado-honorarios', label: 'Estado, honorarios regulados por sentencia', impuesto: 'IVA', base: 'iva', efectiva: 1, norma: 'Decreto 3107/2019, art. 36', respaldo: 'material' },
  { id: 'iva-exportador-10', label: 'Exportador inscripto, compras al 10 %', impuesto: 'IVA', base: 'iva', efectiva: 0.7, norma: 'Decreto 3107/2019, art. 37', respaldo: 'material' },
  { id: 'iva-exportador-5', label: 'Exportador inscripto, compras a tasa menor', impuesto: 'IVA', base: 'iva', efectiva: 0.3, norma: 'Decreto 3107/2019, art. 37', respaldo: 'material' },
  { id: 'iva-exportador-agricola', label: 'Exportador inscripto, productos agrícolas', impuesto: 'IVA', base: 'iva', efectiva: 0.1, norma: 'Decreto 3107/2019, art. 37', respaldo: 'material' },
  { id: 'iva-tarjeta', label: 'Procesadora de tarjetas', impuesto: 'IVA', base: 'total', efectiva: 0.0090909, norma: 'Decreto 3107/2019, art. 39', respaldo: 'material' },
  { id: 'iva-flete', label: 'Flete internacional de importación', impuesto: 'IVA', base: 'total', efectiva: 0.025, norma: 'Decreto 3107/2019, art. 41', respaldo: 'material' },
  { id: 'ire-estado', label: 'Estado a proveedores', impuesto: 'IRE', base: 'total', efectiva: 0.03, norma: 'Decreto 3182/2019, art. 85', respaldo: 'oficial' },
  { id: 'ire-productor', label: 'Pequeños productores (autofactura)', impuesto: 'IRE', base: 'total', efectiva: 0.03, norma: 'Decreto 3182/2019, art. 93', respaldo: 'oficial' },
  { id: 'ire-acopiador', label: 'Acopiadores de desperdicios (autofactura)', impuesto: 'IRE', base: 'total', efectiva: 0.015, norma: 'Decreto 3182/2019, art. 94', respaldo: 'material' },
  { id: 'ire-constructor', label: 'Pequeños constructores (autofactura)', impuesto: 'IRE', base: 'total', efectiva: 0.03, norma: 'Decreto 3182/2019, art. 95', respaldo: 'material' },
  { id: 'inr-digital', label: 'Servicios digitales del exterior', impuesto: 'INR', base: 'neto', efectiva: 0.045, norma: 'Ley 6380/2019, art. 75', respaldo: 'material' },
  { id: 'inr-flete', label: 'Flete internacional', impuesto: 'INR', base: 'neto', efectiva: 0.045, norma: 'Ley 6380/2019, art. 75', respaldo: 'material' },
  { id: 'irp-inmueble', label: 'Venta de inmueble o rodado ante escribano', impuesto: 'IRP-RGC', base: 'neto', efectiva: 0.024, norma: 'Decreto 3184/2019, art. 47', respaldo: 'material' },
  { id: 'idu-residente', label: 'Dividendos a residentes', impuesto: 'IDU', base: 'total', efectiva: 0.08, norma: 'Ley 6380/2019, art. 43', respaldo: 'material' },
  { id: 'idu-no-residente', label: 'Dividendos a no residentes', impuesto: 'IDU', base: 'total', efectiva: 0.15, norma: 'Ley 6380/2019, art. 43', respaldo: 'material' }
]

export const retencionDe = (id) => RETENCIONES.find((r) => r.id === id) || null

/* ── normas recientes ───────────────────────────────────────── */

export const NORMAS = [
  { id: 'rg12-24', norma: 'RG DNIT 12/2024', fecha: '2024-05-31', tema: 'RG 90', respaldo: 'oficial', resumen: 'Imputación automática de comprobantes electrónicos. La 955 vence el mes subsiguiente y la 956 el segundo mes tras el cierre.' },
  { id: 'rg21-24', norma: 'RG DNIT 21/2024', anio: 2024, tema: 'Factura electrónica', respaldo: 'prensa', resumen: 'Grupos de obligados hasta el 18, que arranca el 01/12/2026.' },
  { id: 'rg41-25', norma: 'RG DNIT 41/2025', anio: 2025, tema: 'Factura electrónica', respaldo: 'prensa', resumen: 'Los proveedores del Estado facturan electrónicamente desde el 02/01/2026.' },
  { id: 'rg43-26', norma: 'RG DNIT 43/2026', fecha: '2026-01-30', tema: 'Auditoría impositiva', respaldo: 'oficial', resumen: 'El mismo auditor firma hasta 3 ejercicios seguidos, contados desde 2026, y vuelve tras 2 ejercicios.' },
  { id: 'rg47-26', norma: 'RG DNIT 47/2026', anio: 2026, tema: 'Criptoactivos', respaldo: 'oficial', resumen: 'Declaración informativa anual (obligación 959) si las transacciones superan US$ 5.000 por plataformas del exterior o sin intermediario. Primera presentación: marzo de 2027.' },
  { id: 'rg49-26', norma: 'RG DNIT 49/2026', fecha: '2026-03-24', tema: 'Estados financieros', respaldo: 'oficial', resumen: 'Las notas detallan la conciliación de utilidades y el movimiento, origen y objeto de cada reserva.' },
  { id: 'rg52-26', norma: 'RG DNIT 52/2026', fecha: '2026-05-05', tema: 'Factura electrónica', respaldo: 'oficial', resumen: 'Grupos 19 a 24: 3.000 contribuyentes, del 01/06/2026 al 01/09/2027.' },
  { id: 'mtess462-26', norma: 'Resolución MTESS 462/2026', fecha: '2026-05-07', tema: 'Laboral', respaldo: 'oficial', resumen: 'Libro de Información Laboral digital en el REOP, con confirmación hasta el último día hábil de marzo. Multa de 10, 20 o 30 jornales.' },
  { id: 'mtess195-26', norma: 'Resolución MTESS 195/2026', anio: 2026, tema: 'Laboral', respaldo: 'material', resumen: 'Protocolo interno contra la violencia y el acoso: completo con más de 10 trabajadores, simplificado hasta 10.' },
  { id: 'dec5732-26', norma: 'Decreto 5732/2026', anio: 2026, tema: 'Laboral', respaldo: 'oficial', resumen: 'Régimen sin multas para regularizar el REOP. Terminó el 31/08/2026.' },
  { id: 'ley7547-25', norma: 'Ley 7547/2025', anio: 2025, tema: 'Maquila', respaldo: 'material', resumen: 'Nuevo régimen de maquila: tributo único del 1 %, incluye maquila de servicios.' },
  { id: 'ley7613-25', norma: 'Ley 7613/2025', anio: 2025, tema: 'Rubro belleza', respaldo: 'material', resumen: 'Distingue al profesional independiente (contrato civil, factura y REPSE) del dependiente (IPS y MTESS).' }
]

/* ── obligados a factura electrónica (RG 52/2026, anexos) ───── */

export const FECHAS_SIFEN = { 19: '2026-06-01', 20: '2026-09-01', 21: '2026-12-01', 22: '2027-03-02', 23: '2027-06-01', 24: '2027-09-01' }

/**
 * Grupo y fecha de obligatoriedad del RUC (sin DV) en la RG 52/2026; null si no figura.
 * Que no figure no exime: puede estar en los grupos 1 a 18 o ser proveedor del Estado.
 */
export const grupoSifen = async (ruc) => {
  const base = String(ruc || '').split('-')[0].replace(/[^0-9A-Z]/gi, '')
  const { default: grupos } = await import('./gruposSifen52.json')
  const g = Object.keys(grupos).find((n) => grupos[n].includes(base))
  return g ? { grupo: Number(g), desde: FECHAS_SIFEN[g] } : null
}
