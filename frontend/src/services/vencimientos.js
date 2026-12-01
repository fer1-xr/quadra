/**
 * QUADRA · Calendario de vencimientos
 * Calendario perpetuo de la DNIT (RG 38/2020, portal «Vencimiento Ley 6380/19»), RG 90
 * (texto de la RG 12/2024), DJI del IDU (RG 70/2020) y comunicaciones al REOP.
 * Las prórrogas excepcionales (p. ej. RG 60/2026) no están: se pasan en `prorrogas`.
 */

// terminación del RUC sin dígito verificador → día fijo del mes
const DIA_DJ = [7, 9, 11, 13, 15, 17, 19, 21, 23, 25] // determinativas, pagos y anticipos
const DIA_DJI = [8, 10, 12, 14, 16, 18, 20, 22, 24, 26] // informativas, EEFF y registro de comprobantes

const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/* ── feriados nacionales ────────────────────────────────────── */

const pascua = (y) => {
  const a = y % 19, b = Math.floor(y / 100), c = y % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25)
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7
  const m = Math.floor((a + 11 * h + 22 * l) / 451)
  const mes = Math.floor((h + l - 7 * m + 114) / 31)
  return new Date(y, mes - 1, ((h + l - 7 * m + 114) % 31) + 1)
}

/** feriados de ley del año; los trasladados o agregados por decreto van en `extra` */
export const feriados = (y, extra = []) => {
  const p = pascua(y)
  const santo = (n) => iso(new Date(p.getFullYear(), p.getMonth(), p.getDate() - n))
  return new Set([
    `${y}-01-01`, `${y}-03-01`, santo(3), santo(2), `${y}-05-01`, `${y}-05-14`, `${y}-05-15`,
    `${y}-06-12`, `${y}-08-15`, `${y}-09-29`, `${y}-12-08`, `${y}-12-25`, ...extra
  ])
}

export const esHabil = (fecha, extra) => {
  const d = new Date(`${fecha}T12:00:00`)
  return d.getDay() !== 0 && d.getDay() !== 6 && !feriados(d.getFullYear(), extra).has(fecha)
}

/** primer día hábil desde `fecha` inclusive */
export const habilDesde = (fecha, extra) => {
  const d = new Date(`${fecha}T12:00:00`)
  while (!esHabil(iso(d), extra)) d.setDate(d.getDate() + 1)
  return iso(d)
}

const ultimoHabil = (y, m, extra) => {
  const d = new Date(y, m, 0, 12)
  while (!esHabil(iso(d), extra)) d.setDate(d.getDate() - 1)
  return iso(d)
}

/* ── vencimiento puntual ────────────────────────────────────── */

const terminacion = (ruc) => {
  const base = String(ruc || '').split('-')[0].replace(/\D/g, '')
  return base ? Number(base.slice(-1)) : null
}

/** día de vencimiento de un mes (m: 1 a 12) para el RUC. tabla: 'DJ' o 'DJI' */
export const vencimientoRuc = (ruc, y, m, tabla = 'DJ', extra) => {
  const t = terminacion(ruc)
  if (t == null) return ''
  const dia = (tabla === 'DJI' ? DIA_DJI : DIA_DJ)[t]
  const d = new Date(y, m - 1, dia)
  return habilDesde(iso(d), extra)
}

/* ── calendario de un contribuyente ─────────────────────────── */

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']

/**
 * Vencimientos que caen en el año `y`.
 * contribuyente: { ruc, impuestos: ['iva','ire_general',…], mesCierre (12 por defecto, 4 o 6 en IRE General),
 *                  egdur, retieneIva, retieneIdu, nomina, cripto, numeroPatronal }
 * Con numeroPatronal suma las del MTESS. `prorrogas` es { [clave]: fecha }.
 * Devuelve [{ clave, fecha, original, codigo, obligacion, periodo, tabla }] ordenado por fecha.
 */
export const calendario = (contribuyente, y, { extra = [], prorrogas = {} } = {}) => {
  const c = contribuyente || {}
  const imps = new Set(c.impuestos || [])
  const cierre = Number(c.mesCierre) || 12
  const out = []
  const agregar = (codigo, obligacion, periodo, original, tabla) => {
    if (!original) return
    const clave = `${codigo}|${obligacion}|${periodo}`
    out.push({ clave, fecha: prorrogas[clave] || original, original, codigo, obligacion, periodo, tabla })
  }
  const poner = (codigo, obligacion, periodo, mes, tabla = 'DJ', anio = y) => {
    if (anio === y) agregar(codigo, obligacion, periodo, vencimientoRuc(c.ruc, anio, mes, tabla, extra), tabla)
  }
  // mes `n` después del cierre del ejercicio que termina en el año `e`
  const tras = (e, n) => { const t = cierre - 1 + n; return [e + Math.floor(t / 12), (t % 12) + 1] }
  const ejercicios = [y - 1, y]

  if (imps.has('iva')) {
    for (let m = 1; m <= 12; m++) {
      const pm = m === 1 ? 12 : m - 1
      poner('211', 'IVA · formulario 120', `${MESES[pm - 1]} ${m === 1 ? y - 1 : y}`, m)
      const t = m - 3
      const sm = ((t % 12) + 12) % 12
      poner('955', 'Registro mensual de comprobantes (RG 90)', `${MESES[sm]} ${t < 0 ? y - 1 : y}`, m, 'DJI')
    }
  } else if (imps.has('irp_rsp') || imps.has('irp')) {
    poner('956', 'Registro anual de comprobantes (RG 90)', `ejercicio ${y - 1}`, 2, 'DJI')
  }

  if (imps.has('ire_general')) {
    ejercicios.forEach((e) => {
      const [a, m] = tras(e, 4)
      poner('700', 'IRE General · formulario 500', `ejercicio ${e}`, m, 'DJ', a)
      poner('948', 'Estados financieros', `ejercicio ${e}`, m, 'DJI', a)
      ;[5, 7, 9, 11].forEach((n, i) => { const [aa, mm] = tras(e, n); poner('735', `Anticipo ${i + 1} de 4 del IRE General`, `ejercicio ${e + 1}`, mm, 'DJ', aa) })
      if (c.egdur !== false) { const [aa, mm] = tras(e, 6); poner('954', 'DJI del IDU', `ejercicio ${e}`, mm, 'DJI', aa) }
    })
  }
  if (imps.has('ire_simple')) {
    poner('701', 'IRE Simple · formulario 501', `ejercicio ${y - 1}`, 3)
    ;[4, 6, 8, 10].forEach((m, i) => poner('736', `Anticipo ${i + 1} de 4 del IRE Simple`, `ejercicio ${y}`, m))
  }
  if (imps.has('ire_resimple')) {
    poner('702', 'IRE RESIMPLE · formulario 502', `ejercicio ${y - 1}`, 2)
    ;[3, 6, 9, 12].forEach((m, i) => poner('702', `Cuota trimestral ${i + 1} de 4 del RESIMPLE`, `${y}`, m))
  }
  if (imps.has('irp_rsp') || imps.has('irp')) poner('715', 'IRP servicios personales · formulario 515', `ejercicio ${y - 1}`, 3)
  if (imps.has('irp_rgc') || imps.has('irp')) poner('716', 'IRP ganancias de capital · formulario 516', `ejercicio ${y - 1}`, 3)
  if (c.nomina) poner('NOMINA', 'Nómina salarial · formulario 240', `ejercicio ${y - 1}`, 2, 'DJI')
  if (c.cripto && y >= 2027) poner('959', 'DJI de criptoactivos', `ejercicio ${y - 1}`, 3, 'DJI')

  // días fijos para todos
  for (let m = 1; m <= 12; m++) {
    const pm = m === 1 ? 12 : m - 1
    const periodo = `${MESES[pm - 1]} ${m === 1 ? y - 1 : y}`
    const fijo = (codigo, obligacion, dia) => agregar(codigo, obligacion, periodo, habilDesde(iso(new Date(y, m - 1, dia)), extra), 'fija')
    if (c.retieneIva) fijo('RET', 'Retenciones de IVA y renta: pago', 7)
    if (c.retieneIdu) fijo('726', 'Retenciones de IDU: confirmar y pagar', 13)
    if (c.numeroPatronal) {
      // la liquidación del mes se comunica en el segundo mes siguiente
      const t = m - 3
      const py = t < 0 ? y - 1 : y
      const pm2 = ((t % 12) + 12) % 12
      agregar('REOP', 'Liquidación de salarios en el REOP', `${MESES[pm2]} ${py}`, vencimientoSalarios(c.numeroPatronal, py, pm2 + 1), 'MTESS')
    }
  }
  if (c.numeroPatronal) {
    agregar('REOP', 'Comunicación de aguinaldos en el REOP', `ejercicio ${y - 1}`, vencimientoAguinaldo(y - 1, extra), 'MTESS')
    if (y >= 2026) agregar('REOP', 'Libro de Información Laboral digital', `ejercicio ${y - 1}`, vencimientoLibroLaboral(y - 1, extra, c.numeroPatronal), 'MTESS')
  }
  return out.sort((p, q) => p.fecha.localeCompare(q.fecha) || p.codigo.localeCompare(q.codigo))
}

/* ── MTESS · REOP ───────────────────────────────────────────── */

/**
 * Comunicación de la liquidación de salarios: segundo mes siguiente, días 10 a 19 según
 * la terminación del número patronal. Fuente: material de clase (Res. MTESS 991/2024, art. 35).
 * Si cae en día inhábil, la reglamentación citada no aclara si se traslada: conviene no esperar.
 */
export const vencimientoSalarios = (numeroPatronal, y, m) => {
  const digitos = String(numeroPatronal || '').replace(/\D/g, '')
  if (!digitos) return ''
  return iso(new Date(y, m + 1, 10 + Number(digitos.slice(-1))))
}

/** aguinaldo: se paga hasta el 31/12 y se comunica al REOP hasta el décimo día hábil de enero (Res. 915/2025, material de clase) */
export const vencimientoAguinaldo = (ejercicio, extra) => {
  const d = new Date(ejercicio + 1, 0, 0, 12)
  let n = 0
  while (n < 10) { d.setDate(d.getDate() + 1); if (esHabil(iso(d), extra)) n++ }
  return iso(d)
}

/** Libro de Información Laboral: último día hábil de marzo del año siguiente (Res. MTESS 462/2026, art. 6) */
export const vencimientoLibroLaboral = (ejercicio, extra, numeroPatronal) => {
  if (ejercicio !== 2025) return ultimoHabil(ejercicio + 1, 3, extra)
  // el ejercicio 2025 se implementó en forma gradual (art. 11)
  const t = String(numeroPatronal ?? '').replace(/\D/g, '').slice(-1)
  return `2026-08-${[17, 18, 19, 20, 21, 24, 25, 26, 27, 28][t === '' ? 9 : Number(t)]}`
}
