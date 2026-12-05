import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import ExcelJS from 'exceljs';
import XLSX from 'xlsx';
import ocrRoutes from './routes/ocr.js';
import controlPagosRoutes from './routes/control-pagos.js';
import sifenRoutes from './routes/sifen.js';
import { uploadErrorHandler } from './middleware/upload-handler.js';
import { cotizacionDelDia, MONEDAS_DNIT, FUENTE_URL } from './services/cotizaciones-dnit.js';

dotenv.config();

const app = express();
const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY);
// Cliente con la clave de servicio (salta RLS): solo para lo que ningún usuario puede hacer
// directo, como sumar pares al padrón compartido de timbrados. Sin la variable, eso se omite.
const supabaseServicio = process.env.SUPABASE_SERVICE_ROLE_KEY
  ? createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  : null;
// En producción: FRONTEND_URL = dominio(s) del frontend separados por coma (ej. https://quadra.vercel.app).
// En desarrollo (sin FRONTEND_URL) se permite cualquier origen.
const allowedOrigins = (process.env.FRONTEND_URL || '').split(',').map((o) => o.trim().replace(/\/$/, '')).filter(Boolean);
app.use(cors({ origin: allowedOrigins.length ? allowedOrigins : true, exposedHeaders: ['X-Ocr-Resumen', 'Content-Disposition'] }));
app.use(express.json({ limit: '50mb' }));

// ==================== CONFIGURACIÓN DE LA CONCILIACIÓN ====================
// Diferencia máxima tolerada (en guaraníes) entre Libro y RG90 para considerar que un monto coincide.
const TOL = 1;
// false = una diferencia en Razón Social solo se marca como advertencia (amarillo) y la fila sigue como "coincide".
// true  = una diferencia en Razón Social cuenta como error (rojo).
const RAZON_SOCIAL_ES_ERROR = false;

// ==================== AUTH ====================
const verifyToken = (req, res, next) => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) return res.status(401).json({ error: 'No autorizado' });

  supabase.auth.getUser(token)
    .then(({ data: { user }, error }) => {
      // Token vencido o inválido: respuesta normal, sin ensuciar los logs.
      if (error || !user) return res.status(401).json({ error: 'Token inválido' });
      req.user = { id: user.id, email: user.email };
      // Cliente con el token del usuario: las consultas pasan por RLS como ese usuario.
      req.supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_KEY, {
        global: { headers: { Authorization: `Bearer ${token}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });
      next();
    })
    .catch((err) => {
      console.error('verifyToken: no se pudo validar el token con Supabase:', err.message);
      res.status(401).json({ error: 'Token inválido' });
    });
};

// ==================== UTILIDADES DE LECTURA ====================
const fail = (msg) => Object.assign(new Error(msg), { status: 400 });

const clean = (v) => String(v ?? '').replace(/\u00a0/g, ' ').trim();

// Normaliza encabezados: minúsculas, sin tildes, sin símbolos. "GRAV. 10%" -> "grav 10"
const normHeader = (v) => clean(v)
  .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

// Número -> entero en guaraníes.
// Si la celda ya es número (Excel) se redondea; si es texto se interpreta el formato (1.234.567 / 1,234,567 / 1.234,56).
const toNum = (v) => {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v) : 0;
  let s = String(v).replace(/[^\d.,\-()]/g, '').trim();
  if (!s) return 0;
  let neg = false;
  if (/^\(.*\)$/.test(s)) { neg = true; s = s.slice(1, -1); }
  if (s.startsWith('-')) { neg = true; s = s.slice(1); }
  s = s.replace(/-/g, '');
  const hasDot = s.includes('.');
  const hasComma = s.includes(',');
  if (hasDot && hasComma) {
    const dec = s.lastIndexOf('.') > s.lastIndexOf(',') ? '.' : ',';
    const th = dec === '.' ? ',' : '.';
    s = s.split(th).join('').replace(dec, '.');
  } else if (hasComma) {
    s = /^\d{1,3}(,\d{3})+$/.test(s) ? s.replace(/,/g, '') : s.replace(',', '.');
  } else if (hasDot) {
    s = /^\d{1,3}(\.\d{3})+$/.test(s) ? s.replace(/\./g, '') : s;
  }
  const n = parseFloat(s);
  if (!Number.isFinite(n)) return 0;
  return Math.round(neg ? -n : n);
};

// CSV con comillas, saltos de línea dentro de celdas y delimitador , ; o tab
const parseCSV = (text) => {
  text = text.replace(/^\uFEFF/, '');
  const firstLine = text.split(/\r?\n/).find((l) => l.trim()) || '';
  const delim = [',', ';', '\t']
    .map((d) => [d, firstLine.split(d).length])
    .sort((a, b) => b[1] - a[1])[0][0];
  const rows = [];
  let row = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQ) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cur += '"'; i++; } else inQ = false;
      } else cur += ch;
    } else if (ch === '"') inQ = true;
    else if (ch === delim) { row.push(cur); cur = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cur); cur = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else cur += ch;
  }
  row.push(cur);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
};

const readWorkbook = (b64) => {
  try {
    const wb = XLSX.read(Buffer.from(b64, 'base64'), { type: 'buffer' });
    // raw:true => números reales (sin formato), sin pasar por CSV
    return wb.SheetNames.map((name) => ({
      name,
      rows: XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' })
    }));
  } catch {
    throw fail('No se pudo leer el archivo Excel. Verificá que no esté dañado ni protegido con contraseña.');
  }
};

// Devuelve la lista de hojas [{ name, rows }] a partir de un data URL base64 (Excel) o de texto CSV
const loadSheets = (data) => {
  if (typeof data !== 'string' || !data.trim()) throw fail('Falta uno de los archivos o está vacío.');
  if (data.startsWith('data:')) {
    const comma = data.indexOf(',');
    const meta = data.slice(0, comma);
    const body = data.slice(comma + 1);
    if (/^data:(text\/|application\/csv)/i.test(meta)) {
      return [{ name: 'CSV', rows: parseCSV(Buffer.from(body, 'base64').toString('utf8')) }];
    }
    return readWorkbook(body);
  }
  if (/^(UEsDB|0M8R4KGx)/.test(data)) return readWorkbook(data); // xlsx / xls en base64 sin prefijo
  return [{ name: 'CSV', rows: parseCSV(data) }];
};

// Busca la fila de encabezados entre las primeras filas
const findHeaderRow = (rows, test, maxScan = 30) => {
  for (let i = 0; i < Math.min(rows.length, maxScan); i++) {
    const hs = (rows[i] || []).map(normHeader);
    if (test(hs)) return { index: i, headers: hs };
  }
  return null;
};

// Busca la hoja (primero la activa, luego las demás) que tenga una fila de encabezados válida
const pickSheet = (sheets, test) => {
  for (const sh of sheets) {
    const head = findHeaderRow(sh.rows, test);
    if (head) return { rows: sh.rows, head, sheetName: sh.name };
  }
  return null;
};

// Resumen de lo que se leyó, para que un error de reconocimiento sea diagnosticable
const describeFile = (sheets) => {
  const sh = sheets.find((s) => s.rows.length) || sheets[0];
  if (!sh) return '';
  const muestra = sh.rows
    .filter((r) => (r || []).some((c) => clean(c) !== ''))
    .slice(0, 8)
    .map((r) => r.map((c) => clean(c).slice(0, 25)).filter(Boolean).slice(0, 10).join(' | '))
    .join(' // ');
  return ` Hojas: ${sheets.map((s) => `"${s.name}" (${s.rows.length} filas)`).join(', ')}. Primeras filas leídas: ${muestra || '(vacío)'}`;
};

const isRg90Header = (hs) =>
  hs.some((h) => h.includes('identificacion del informado')) && hs.includes('numero de comprobante');
const isLibroHeader = (hs) =>
  !isRg90Header(hs) &&
  hs.some((h) => h === 'ruc' || h === 'r u c' || h.startsWith('ruc ')) &&
  hs.some((h) => h.includes('documento') || h.includes('comprobante') || h.includes('razon social'));

const colOf = (headers, match, fallback) => {
  const i = headers.findIndex(match);
  return i >= 0 ? i : fallback;
};
// Prueba varios criterios en orden y devuelve el primero que encuentre
const colOfAny = (headers, matchers, fallback) => {
  for (const m of matchers) {
    const i = headers.findIndex(m);
    if (i >= 0) return i;
  }
  return fallback;
};

// Columnas por texto de encabezado; el número es el índice de respaldo (desde 0) si no se encuentra el encabezado
const rg90Cols = (hs) => ({
  informante: colOf(hs, (h) => h.includes('ruc del informante'), 0),
  ruc:    colOf(hs, (h) => h.includes('identificacion del informado'), 2),
  razon:  colOf(hs, (h) => h.includes('razon social del informado'), 4),
  tipo:   colOf(hs, (h) => h === 'tipo de comprobante', 6),
  comp:   colOf(hs, (h) => h === 'numero de comprobante', 12),
  iva10:  colOf(hs, (h) => h === 'iva 10', 15),
  iva5:   colOf(hs, (h) => h === 'iva 5', 17),
  exenta: colOf(hs, (h) => h.startsWith('monto no gravado'), 18),
  total:  colOf(hs, (h) => h === 'total comprobante', 19)
});

const libroCols = (hs) => ({
  comp:   colOfAny(hs, [
    (h) => h === 'documento',
    (h) => h.includes('documento') && !h.includes('cdc') && !h.includes('tipo'),
    (h) => h.includes('comprobante')
  ], 2),
  razon:  colOfAny(hs, [(h) => h === 'razon social', (h) => h.includes('razon social')], 7),
  ruc:    colOfAny(hs, [(h) => h === 'ruc', (h) => h === 'r u c', (h) => h.startsWith('ruc ')], 8),
  dv:     colOfAny(hs, [(h) => h === 'dv', (h) => h === 'd v'], 9),
  iva10:  colOf(hs, (h) => h === 'iva 10', 12),
  iva5:   colOf(hs, (h) => h === 'iva 5', 13),
  exenta: colOf(hs, (h) => h === 'exenta' || h === 'exentas', 14),
  total:  colOf(hs, (h) => h === 'total', 17)
});

// Columnas para el padrón de timbrados (no se usan para cruzar: -1 si no están).
// En el libro de Marangatu "TIMB." y "CDC DOCUMENTO" están en la fila de arriba del encabezado,
// así que se mira también esa fila.
const headersConArriba = (rows, head) => {
  const arriba = (rows[head.index - 1] || []).map(normHeader);
  const n = Math.max(head.headers.length, arriba.length);
  return Array.from({ length: n }, (_, i) => head.headers[i] || arriba[i] || '');
};
const esColTimbrado = (h) => h === 'timb' || h === 'timbrado' ||
  (h.includes('timbrado') && !/tipo|venc|vigencia|fecha|inicio/.test(h));
const extraCols = (hs) => ({
  timbrado:   hs.findIndex(esColTimbrado),
  cdc:        hs.findIndex((h) => h === 'cdc' || h.startsWith('cdc ')),
  registro:   hs.findIndex((h) => h === 'tipo registro' || h.includes('tipo de registro')),
  informanteNombre: hs.findIndex((h) => h.includes('informante') && (h.includes('nombre') || h.includes('razon')))
});
const celda = (row, i) => (i >= 0 ? clean(row[i]) : '');

// ==================== NORMALIZACIÓN DE RUC / COMPROBANTE / NOMBRE ====================
// RUC sin guion ni DV (acepta "80132459", "80132459-9" o RUC y DV en celdas separadas)
const splitRuc = (v, dvCell = '') => {
  let s = clean(v);
  let dv = clean(dvCell);
  if (s.includes('-')) {
    const [a, b] = s.split('-');
    s = a;
    if (!dv) dv = b;
  }
  return { ruc: s.replace(/\D/g, '').replace(/^0+/, ''), dv: dv.replace(/\D/g, '') };
};

// Dígito verificador (módulo 11, base máxima 11)
const calcDV = (ruc) => {
  let k = 2;
  let total = 0;
  for (const ch of String(ruc).split('').reverse()) {
    if (k > 11) k = 2;
    total += Number(ch) * k;
    k++;
  }
  const resto = total % 11;
  return resto > 1 ? 11 - resto : 0;
};

const fmtRuc = (ruc, dv) => (ruc ? `${ruc}-${dv !== '' ? dv : calcDV(ruc)}` : '');

const compDigits = (v) => clean(v).replace(/\D/g, '');

// 0010010000755 -> 001-001-0000755
const fmtComp = (v) => {
  const raw = clean(v);
  const d = raw.replace(/\D/g, '');
  return d.length === 13 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : raw;
};

const normNameCache = new Map();
const normName = (s) => {
  if (normNameCache.has(s)) return normNameCache.get(s);
  const norm = clean(s)
    .normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/\./g, '')
    .replace(/SOCIEDAD DE RESPONSABILIDAD LIMITADA/g, 'SRL')
    .replace(/SOCIEDAD ANONIMA/g, 'SA')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
  normNameCache.set(s, norm);
  return norm;
};

const sameName = (a, b) => {
  const na = normName(a);
  const nb = normName(b);
  return na === nb || na.startsWith(nb) || nb.startsWith(na);
};

// Contribuyente y período desde las filas de título del Libro
const extractMeta = (libroRows, headIndex) => {
  let contribuyente = '';
  let periodo = '';
  for (let i = 0; i < Math.min(headIndex, 10); i++) {
    for (const c of libroRows[i] || []) {
      const t = clean(c);
      let m;
      if (!contribuyente && (m = t.match(/contribuyente\s*:\s*(.+)$/i))) contribuyente = m[1].trim();
      if (!periodo && (m = t.match(/per[ií]odo\s*:\s*(.+)$/i))) periodo = m[1].split(/\s+-\s+actividad/i)[0].trim();
    }
  }
  return { contribuyente, periodo };
};

// ==================== MOTOR DE CONCILIACIÓN ====================
const computeEstados = (lib, rg) => {
  if (!lib || !rg) {
    return { ruc: 'error', razon: 'error', comp: 'error', total: 'error', iva10: 'error', iva5: 'error', exenta: 'error' };
  }
  const n = (a, b) => (Math.abs(a - b) <= TOL ? 'ok' : 'error');
  return {
    ruc: 'ok',   // la llave de cruce ya garantiza que RUC y comprobante son iguales
    comp: 'ok',
    razon: sameName(lib.razon, rg.razon) ? 'ok' : (RAZON_SOCIAL_ES_ERROR ? 'error' : 'warn'),
    total: n(lib.total, rg.total),
    iva10: n(lib.iva10, rg.iva10),
    iva5: n(lib.iva5, rg.iva5),
    exenta: n(lib.exenta, rg.exenta)
  };
};

const buildRow = (lib, rg) => {
  const estados = computeEstados(lib, rg);
  const esNC = !!rg && normHeader(rg.tipo).includes('nota de credito');
  let mensaje;
  let status;
  if (!rg) { mensaje = 'Ausente en RG90'; status = 'error'; }
  else if (!lib) { mensaje = 'En RG90 pero no en Libro'; status = 'error'; }
  else {
    const errores = [];
    if (estados.total === 'error') errores.push('Total');
    if (estados.iva10 === 'error') errores.push('IVA 10%');
    if (estados.iva5 === 'error') errores.push('IVA 5%');
    if (estados.exenta === 'error') errores.push('Exenta');
    if (estados.razon === 'error') errores.push('Razón Social');
    if (errores.length) { mensaje = 'No coincide en: ' + errores.join(', '); status = 'error'; }
    else if (estados.razon === 'warn') { mensaje = 'Coincide (revisar Razón Social)'; status = 'success'; }
    else { mensaje = 'Coincide perfectamente'; status = 'success'; }
  }
  if (esNC) mensaje += ' — Nota de Crédito';

  return {
    rucLibro: lib ? lib.rucFmt : null,       rucRG90: rg ? rg.rucFmt : null,
    razonLibro: lib ? lib.razon : null,      razonRG90: rg ? rg.razon : null,
    compLibro: lib ? lib.comp : null,        compRG90: rg ? rg.comp : null,
    totalLibro: lib ? lib.total : null,      totalRG90: rg ? rg.total : null,
    iva10Libro: lib ? lib.iva10 : null,      iva10RG90: rg ? rg.iva10 : null,
    iva5Libro: lib ? lib.iva5 : null,        iva5RG90: rg ? rg.iva5 : null,
    exentaLibro: lib ? lib.exenta : null,    exentaRG90: rg ? rg.exenta : null,
    tipo: rg ? rg.tipo : '',
    estados, mensaje, status
  };
};

// ==================== PADRÓN DE TIMBRADOS ====================
// La DNIT no ofrece timbrado → RUC; Quadra lo aprende de cada conciliación.
// La regla para saber quién emitió el comprobante:
//  - con CDC (factura electrónica) el RUC del emisor está dentro del CDC: es seguro;
//  - sin CDC depende del libro y del tipo: en compras la factura la emite el proveedor,
//    pero la nota de crédito y la autofactura las emite el propio contribuyente;
//    en ventas es al revés. Si no se sabe si es compra o venta, no se aprende nada.

// CDC de 44 dígitos: tipo(2) + RUC emisor(8) + DV(1) + …
const emisorDeCDC = (v) => {
  const d = clean(v).replace(/\D/g, '');
  if (d.length !== 44) return null;
  const ruc = d.slice(2, 10).replace(/^0+/, '');
  const dv = d[10];
  if (!ruc || String(calcDV(ruc)) !== dv) return null;
  return { ruc, dv };
};

const sentidoDe = (texto) => {
  const t = normHeader(texto);
  if (/compra|egreso/.test(t)) return 'compra';
  if (/venta|ingreso/.test(t)) return 'venta';
  return '';
};

// Compras o ventas según el título del archivo ("LIBRO COMPRAS LEY 125/91")
const sentidoDelTitulo = (rows, headIndex) => {
  for (let i = 0; i < Math.min(headIndex, 10); i++) {
    for (const c of rows[i] || []) {
      const t = normHeader(c);
      if (/^libro (de )?compras?\b|registro de compras/.test(t)) return 'compra';
      if (/^libro (de )?ventas?\b|registro de ventas/.test(t)) return 'venta';
    }
  }
  return '';
};

const claseDoc = (tipo) => {
  const t = normHeader(tipo);
  if (!t) return 'factura';
  if (t.includes('nota de credito')) return 'nc';
  if (t.includes('autofactura')) return 'auto';
  if (/factura|boleta|ticket|nota de debito/.test(t)) return 'factura';
  return ''; // despachos, extractos, etc.: no se aprende
};

const timbradoLimpio = (v) => {
  const t = clean(v).replace(/\D/g, '');
  return /^\d{8}$/.test(t) && t !== '00000000' ? t : '';
};

/**
 * Pares timbrado → RUC emisor de un comprobante.
 * doc: { timbrado, cdc, sentido, tipo, ruc, dv, razon }; contrib: { ruc, nombre }
 */
const emisorDe = (doc, contrib) => {
  const timbrado = timbradoLimpio(doc.timbrado);
  if (!timbrado) return null;
  const porCDC = emisorDeCDC(doc.cdc);
  if (porCDC) {
    const nombre = porCDC.ruc === doc.ruc ? doc.razon : porCDC.ruc === contrib.ruc ? contrib.nombre : '';
    return { timbrado, ruc: porCDC.ruc, dv: porCDC.dv, nombre };
  }
  const clase = claseDoc(doc.tipo);
  if (!clase || !doc.sentido) return null;
  const loEmiteElOtro = doc.sentido === 'compra' ? clase === 'factura' : clase === 'nc';
  if (loEmiteElOtro) return doc.ruc ? { timbrado, ruc: doc.ruc, dv: doc.dv, nombre: doc.razon } : null;
  return contrib.ruc ? { timbrado, ruc: contrib.ruc, dv: String(calcDV(contrib.ruc)), nombre: contrib.nombre } : null;
};

// Acepta un archivo (string) o varios (array de strings); descarta huecos vacíos.
const fileList = (data) => (Array.isArray(data) ? data : [data])
  .filter((d) => typeof d === 'string' && d.trim());

const reconcile = (rg90Data, libroData) => {
  normNameCache.clear();
  const rg90Files = fileList(rg90Data);
  const libroFiles = fileList(libroData);
  if (!rg90Files.length) throw fail('Falta el archivo RG90 o está vacío.');
  if (!libroFiles.length) throw fail('Falta el Libro de Compras o está vacío.');

  const nro = (i, n) => (n > 1 ? ` (archivo ${i + 1})` : '');

  // Cada archivo RG90 se lee con sus propios encabezados (pueden ser meses distintos)
  const rgParts = rg90Files.map((data, i) => {
    const sheets = loadSheets(data);
    const pick = pickSheet(sheets, isRg90Header);
    if (!pick) {
      if (pickSheet(sheets, isLibroHeader)) {
        throw fail(`El archivo cargado como RG90${nro(i, rg90Files.length)} parece ser el Libro de Compras. Revisá que no estén invertidos.`);
      }
      throw fail(`No se reconoció el RG90${nro(i, rg90Files.length)}: no se encontró la fila de encabezados (RUC / Nº de Identificación del Informado, Número de Comprobante).` + describeFile(sheets));
    }
    return pick;
  });
  const lbParts = libroFiles.map((data, i) => {
    const sheets = loadSheets(data);
    const pick = pickSheet(sheets, isLibroHeader);
    if (!pick) {
      if (pickSheet(sheets, isRg90Header)) {
        throw fail(`El archivo cargado como Libro de Compras${nro(i, libroFiles.length)} parece ser el RG90. Revisá que no estén invertidos.`);
      }
      throw fail(`No se reconoció el Libro de Compras${nro(i, libroFiles.length)}: no se encontró la fila de encabezados (RUC, Documento).` + describeFile(sheets));
    }
    return pick;
  });

  const avisos = [];

  const rg90Map = new Map();
  let informanteRG90 = '';
  let informanteNombre = '';
  for (const { rows, head } of rgParts) {
    const rc = rg90Cols(head.headers);
    const xc = extraCols(headersConArriba(rows, head));
    const sentidoArchivo = sentidoDelTitulo(rows, head.index);
    for (let i = head.index + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row) continue;
      const { ruc, dv } = splitRuc(row[rc.ruc]);
      const compKey = compDigits(row[rc.comp]);
      if (!ruc || !compKey) continue;
      if (!informanteRG90) informanteRG90 = splitRuc(row[rc.informante]).ruc;
      if (!informanteNombre) informanteNombre = celda(row, xc.informanteNombre);
      const entry = {
        ruc, rucFmt: fmtRuc(ruc, dv), razon: clean(row[rc.razon]), comp: fmtComp(row[rc.comp]),
        tipo: clean(row[rc.tipo]), total: toNum(row[rc.total]), iva10: toNum(row[rc.iva10]),
        iva5: toNum(row[rc.iva5]), exenta: toNum(row[rc.exenta]), processed: false,
        dv: dv || String(calcDV(ruc)), timbrado: celda(row, xc.timbrado), cdc: celda(row, xc.cdc),
        sentido: sentidoDe(celda(row, xc.registro)) || sentidoArchivo
      };
      const key = ruc + '_' + compKey;
      if (!rg90Map.has(key)) rg90Map.set(key, []);
      rg90Map.get(key).push(entry);
    }
  }

  const discrepancies = [];
  let omitidasSinRuc = 0;
  const docsLibro = []; // para el padrón de timbrados
  for (const { rows, head } of lbParts) {
    const lc = libroCols(head.headers);
    const xc = extraCols(headersConArriba(rows, head));
    const sentidoArchivo = sentidoDelTitulo(rows, head.index);
    for (let i = head.index + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row) continue;
      const { ruc, dv } = splitRuc(row[lc.ruc], row[lc.dv]);
      const compDig = compDigits(row[lc.comp]);
      if (!ruc || !compDig) {
        if (compDig.length >= 9) omitidasSinRuc++;
        continue;
      }
      const lib = {
        ruc, rucFmt: fmtRuc(ruc, dv), razon: clean(row[lc.razon]), comp: fmtComp(row[lc.comp]),
        total: toNum(row[lc.total]), iva10: toNum(row[lc.iva10]), iva5: toNum(row[lc.iva5]), exenta: toNum(row[lc.exenta])
      };
      const list = rg90Map.get(ruc + '_' + compDig);
      const rg = list ? (list.find((e) => !e.processed) || list[0]) : null;
      if (rg) rg.processed = true;
      discrepancies.push(buildRow(lib, rg));
      docsLibro.push({
        timbrado: celda(row, xc.timbrado) || rg?.timbrado, cdc: celda(row, xc.cdc) || rg?.cdc,
        sentido: rg?.sentido || sentidoArchivo, ruc, dv: dv || String(calcDV(ruc)), razon: lib.razon,
        // sin el RG90 no se sabe si es factura o nota de crédito: solo sirve si trae CDC
        tipo: rg ? rg.tipo : null
      });
    }
  }

  for (const list of rg90Map.values()) {
    for (const e of list) if (!e.processed) discrepancies.push(buildRow(null, e));
  }

  // Contribuyente y período: del primer Libro que los tenga
  let contribLibro = '';
  let periodo = '';
  for (const { rows, head } of lbParts) {
    const meta = extractMeta(rows, head.index);
    if (!contribLibro) contribLibro = meta.contribuyente;
    if (!periodo) periodo = meta.periodo;
  }
  const contribuyente = contribLibro || (informanteRG90 ? `RUC ${informanteRG90}` : '');
  const rucContribLibro = (contribLibro.match(/(\d[\d.]*)\s*-\s*\d/) || [])[1]?.replace(/\D/g, '');
  if (rucContribLibro && informanteRG90 && rucContribLibro !== informanteRG90) {
    avisos.push(`El RUC del informante en el RG90 (${informanteRG90}) no coincide con el del contribuyente en el Libro (${rucContribLibro}). Verificá que ambos archivos sean del mismo cliente.`);
  }
  if (omitidasSinRuc > 0) {
    avisos.push(`${omitidasSinRuc} fila(s) del Libro sin RUC no se incluyeron en la conciliación.`);
  }

  // Padrón de timbrados: cada par timbrado → RUC emisor de los dos archivos
  const contrib = {
    ruc: informanteRG90 || rucContribLibro || '',
    nombre: informanteNombre || (contribLibro.match(/^\s*[\d.]+\s*-\s*\d\s*-\s*(.+)$/) || [])[1]?.trim() || ''
  };
  const timbrados = [];
  for (const d of docsLibro) {
    const e = d.tipo === null ? (emisorDeCDC(d.cdc) ? emisorDe({ ...d, tipo: '' }, contrib) : null) : emisorDe(d, contrib);
    if (e) timbrados.push(e);
  }
  for (const list of rg90Map.values()) {
    for (const r of list) {
      const e = emisorDe(r, contrib);
      if (e) timbrados.push(e);
    }
  }

  return { discrepancies, contribuyente, periodo, avisos, timbrados };
};

app.post('/api/reconciliation', verifyToken, async (req, res) => {
  try {
    const { rg90Data, libroData } = req.body;
    const { discrepancies, contribuyente, periodo, avisos, timbrados } = reconcile(rg90Data, libroData);

    // padrón propio de timbrados: si falla, la conciliación sigue igual
    if (timbrados.length && supabaseServicio) {
      supabaseServicio.rpc('aprender_timbrados', { items: timbrados })
        .then(({ error }) => { if (error) console.warn('aprender_timbrados:', error.message); })
        .catch((err) => console.warn('aprender_timbrados:', err.message));
    }

    const totalDiscrepancies = discrepancies.filter((d) => d.status === 'error').length;
    const totalCoincidencias = discrepancies.filter((d) => d.status === 'success').length;

    const { data: session, error: se } = await req.supabase.from('reconciliation_sessions')
      .insert([{
        user_id: req.user.id,
        status: 'completed',
        total_discrepancies: totalDiscrepancies,
        data: { discrepancies, contribuyente, periodo, avisos, timestamp: new Date().toISOString() }
      }])
      .select();
    if (se) return res.status(400).json({ error: se.message });

    res.json({
      sessionId: session[0].id,
      discrepancies,
      contribuyente,
      periodo,
      avisos,
      totalDiscrepancies,
      totalCoincidencias
    });
  } catch (e) {
    if (!e.status) console.error(e); // los errores de validación (400) no necesitan stack trace
    res.status(e.status || 500).json({ error: e.message });
  }
});

// ==================== EXCEL EXPORT ====================
// Sesiones guardadas con el formato anterior (sin pares) se siguen pudiendo exportar
const normalizeRow = (d) => {
  const base = {
    rucLibro: d.rucLibro ?? d.ruc ?? null,
    rucRG90: d.rucRG90 ?? d.ruc ?? null,
    razonLibro: d.razonLibro ?? d.razonSocial ?? null,
    razonRG90: d.razonRG90 ?? d.razonSocial ?? null,
    compLibro: d.compLibro ?? null,
    compRG90: d.compRG90 ?? null,
    totalLibro: d.totalLibro ?? null, totalRG90: d.totalRG90 ?? null,
    iva10Libro: d.iva10Libro ?? null, iva10RG90: d.iva10RG90 ?? null,
    iva5Libro: d.iva5Libro ?? null,   iva5RG90: d.iva5RG90 ?? null,
    exentaLibro: d.exentaLibro ?? null, exentaRG90: d.exentaRG90 ?? null,
    mensaje: d.mensaje || '',
    status: d.status
  };
  const n = (a, b) => (Math.abs((a || 0) - (b || 0)) <= TOL ? 'ok' : 'error');
  base.estados = d.estados || {
    ruc: 'ok', razon: 'ok', comp: 'ok',
    total: n(base.totalLibro, base.totalRG90),
    iva10: n(base.iva10Libro, base.iva10RG90),
    iva5: n(base.iva5Libro, base.iva5RG90),
    exenta: n(base.exentaLibro, base.exentaRG90)
  };
  return base;
};

const ESTADO_STYLE = {
  ok:    { fill: 'FFC6EFCE', font: 'FF006100' },
  warn:  { fill: 'FFFFEB9C', font: 'FF9C5700' },
  error: { fill: 'FFFFC7CE', font: 'FF9C0006' }
};

const paint = (cell, estado, isNum) => {
  const s = ESTADO_STYLE[estado] || ESTADO_STYLE.error;
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: s.fill } };
  cell.font = { color: { argb: s.font }, bold: true };
  if (isNum) {
    cell.numFmt = '#,##0';
    cell.alignment = { horizontal: cell.value === '—' ? 'center' : 'right', vertical: 'middle' };
  } else {
    cell.alignment = { horizontal: cell.value === '—' ? 'center' : 'left', vertical: 'middle', wrapText: true };
  }
};

app.get('/api/export/:sessionId', verifyToken, async (req, res) => {
  try {
    const { data: session, error } = await req.supabase.from('reconciliation_sessions').select().eq('id', req.params.sessionId).eq('user_id', req.user.id).single();
    if (error || !session) return res.status(404).json({ error: 'Sesión no encontrada' });

    const rows = (session.data.discrepancies || []).map(normalizeRow);
    const contribuyente = session.data.contribuyente || 'No identificado';
    const periodo = session.data.periodo || 'No identificado';
    const coinciden = rows.filter((r) => r.status === 'success').length;
    const discrepancias = rows.filter((r) => r.status === 'error').length;

    const wb = new ExcelJS.Workbook();
    wb.creator = 'QUΔDRA';
    const ws = wb.addWorksheet('Conciliación', { views: [{ state: 'frozen', ySplit: 6 }] });

    const NAVY = 'FF1B2A4A';
    const GOLD = 'FFD4AF37';
    const LAST = 'O'; // 15 columnas: A..O

    const widths = [16, 16, 32, 32, 18, 18, 16, 16, 15, 15, 15, 15, 15, 15, 38];
    widths.forEach((w, i) => { ws.getColumn(i + 1).width = w; });

    // Filas de título
    const titleRows = [
      ['QUΔDRA — Conciliación RG90 vs Libro de Compras', { size: 14, navy: true }],
      [`Contribuyente: ${contribuyente}`, { size: 11 }],
      [`Período: ${periodo}   |   Generado: ${new Date().toLocaleString('es-PY')}`, { size: 11 }],
      [`Coinciden: ${coinciden}   |   Discrepancias: ${discrepancias}`, { size: 11 }]
    ];
    titleRows.forEach(([text, opt], i) => {
      const r = i + 1;
      ws.mergeCells(`A${r}:${LAST}${r}`);
      const c = ws.getCell(`A${r}`);
      c.value = text;
      c.alignment = { horizontal: 'left', vertical: 'middle' };
      if (opt.navy) {
        c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } };
        c.font = { bold: true, size: opt.size, color: { argb: GOLD } };
        ws.getRow(r).height = 28;
      } else {
        c.font = { bold: true, size: opt.size, color: { argb: NAVY } };
        ws.getRow(r).height = 20;
      }
    });

    // Encabezado de dos niveles: campo (fila 5, combinado) y origen Libro / RG90 (fila 6)
    const grupos = ['RUC', 'Razón Social', 'N° Comprobante', 'Total', 'IVA 10%', 'IVA 5%', 'Exenta'];
    grupos.forEach((g, i) => {
      const c1 = 1 + i * 2;
      ws.getCell(5, c1).value = g;
      ws.mergeCells(5, c1, 5, c1 + 1);
      ws.getCell(6, c1).value = 'Libro';
      ws.getCell(6, c1 + 1).value = 'RG90';
    });
    ws.getCell(6, 15).value = 'Mensaje';

    const hStyle = {
      fill: { type: 'pattern', pattern: 'solid', fgColor: { argb: NAVY } },
      font: { bold: true, color: { argb: GOLD }, size: 11 },
      alignment: { horizontal: 'center', vertical: 'middle', wrapText: true }
    };
    for (const r of [5, 6]) {
      for (let c = 1; c <= 15; c++) ws.getCell(r, c).style = hStyle;
      ws.getRow(r).height = 22;
    }

    // Datos
    const show = (v) => (v === null || v === undefined || v === '' ? '—' : v);
    rows.forEach((d) => {
      const row = ws.addRow([
        show(d.rucLibro), show(d.rucRG90),
        show(d.razonLibro), show(d.razonRG90),
        show(d.compLibro), show(d.compRG90),
        show(d.totalLibro), show(d.totalRG90),
        show(d.iva10Libro), show(d.iva10RG90),
        show(d.iva5Libro), show(d.iva5RG90),
        show(d.exentaLibro), show(d.exentaRG90),
        d.mensaje
      ]);
      const e = d.estados;
      const pares = [
        [1, e.ruc, false], [3, e.razon, false], [5, e.comp, false],
        [7, e.total, true], [9, e.iva10, true], [11, e.iva5, true], [13, e.exenta, true]
      ];
      pares.forEach(([col, estado, isNum]) => {
        paint(row.getCell(col), estado, isNum);
        paint(row.getCell(col + 1), estado, isNum);
      });
      paint(row.getCell(15), d.status === 'error' ? 'error' : 'ok', false);
    });

    ws.autoFilter = { from: 'A6', to: `${LAST}6` };

    res.setHeader('Content-Disposition', 'attachment; filename=quadra-conciliacion.xlsx');
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    await wb.xlsx.write(res);
    res.end();
  } catch (e) { console.error(e); res.status(500).json({ error: e.message }); }
});

// ==================== HISTORIAL ====================
app.get('/api/sessions', verifyToken, async (req, res) => {
  try {
    const { data, error } = await req.supabase.from('reconciliation_sessions').select().eq('user_id', req.user.id).order('created_at', { ascending: false });
    if (error) return res.status(400).json({ error: error.message });
    res.json(data);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/session/:sessionId', verifyToken, async (req, res) => {
  try {
    const { data, error } = await req.supabase.from('reconciliation_sessions').select().eq('id', req.params.sessionId).eq('user_id', req.user.id).single();
    if (error || !data) return res.status(404).json({ error: 'Sesión no encontrada' });
    res.json(data);
  } catch (e) { res.status(500).json({ error: e.message }); }
});

// ==================== LIQUIDACIÓN SALARIAL ====================
// Conceptos de la liquidación. Versiones nuevas envían haberes/descuentos;
// las guardadas antes traen los campos sueltos.
function conceptosLiquidacion(d) {
  if (Array.isArray(d.haberes)) return { haberes: d.haberes, descuentos: d.descuentos || [] };
  const lista = (xs) => xs.filter(([, m]) => Number(m) > 0).map(([concepto, monto]) => ({ concepto, monto: Number(monto), detalle: '' }));
  return {
    haberes: lista([
      ['Salario devengado', d.salarioDevengado], ['Horas extras', d.horasExtras], ['Aguinaldo proporcional', d.decimotercera],
      ['Vacaciones no gozadas', d.vacaciones], ['Bonificaciones', d.bonificaciones], ['Indemnización', d.indemnizacion], ['Preaviso', d.preaviso]
    ]),
    descuentos: lista([['Descuento AFP', d.descuentoAFP], ['Descuento IPS', d.descuentoIPS], ['Impuesto a la Renta', d.impuestoRenta]])
  };
}

const MODALIDAD_LIQ = {
  'renuncia': 'Renuncia',
  'despido-injustificado': 'Despido sin causa',
  'despido-justificado': 'Despido con causa',
  'retiro-justificado': 'Retiro con causa',
  'fallecimiento': 'Fallecimiento'
};

const LEYES_LIQ = [
  'Código del Trabajo (Ley 213/93)',
  'Art. 87 y 90: preaviso de 30, 45, 60 o 90 días según antigüedad',
  'Art. 91 y 92: indemnización de 15 salarios diarios por año o fracción de seis meses',
  'Art. 94 a 99: indemnización doble con 10 años de antigüedad',
  'Art. 218 a 221: vacaciones de 12, 18 o 30 días',
  'Art. 234: recargos por horas extras, nocturnas y en feriado',
  'Art. 243 y 244: aguinaldo, la doceava parte de lo devengado en el año',
  'Art. 261 a 263: asignación familiar del 5 % del salario mínimo por hijo',
  'IPS: aporte del trabajador del 9 %'
];

function antiguedadTexto(a) {
  if (!a) return '';
  const p = [];
  if (a.y) p.push(`${a.y} ${a.y === 1 ? 'año' : 'años'}`);
  if (a.m) p.push(`${a.m} ${a.m === 1 ? 'mes' : 'meses'}`);
  if (a.d || !p.length) p.push(`${a.d} ${a.d === 1 ? 'día' : 'días'}`);
  return p.join(', ');
}

const AVISO_LIQ = 'Este cálculo es una herramienta de ayuda auxiliar y no constituye una liquidación final. Su validez depende de la revisión y el visto bueno del contador o profesional responsable. Quadra no se hace responsable por el uso que se haga de esta información.';

// 2026-03-15 → 15/03/2026
function fechaLiq(f) {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(f || ''));
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(f || '');
}

function emisionLiq() {
  return new Date().toLocaleDateString('es-PY', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'America/Asuncion' });
}

function datosEmpleadoLiq(d) {
  return [
    ['Empleado', d.nombreEmpleado || ''],
    ['Cédula de identidad', d.cedula || ''],
    ['Cargo', d.cargo || '—'],
    ['Motivo de egreso', MODALIDAD_LIQ[d.modalidad] || d.modalidad || ''],
    ['Fecha de ingreso', fechaLiq(d.fechaIngreso)],
    ['Último día trabajado', fechaLiq(d.fechaEgreso)],
    ['Antigüedad', antiguedadTexto(d.antiguedad)],
    ['Salario mensual', Number(d.salarioMensual) || 0]
  ];
}

app.post('/api/liquidacion/excel', verifyToken, async (req, res) => {
  try {
    const datos = req.body;
    const { haberes, descuentos } = conceptosLiquidacion(datos);
    const wb = new ExcelJS.Workbook();
    wb.creator = 'Quadra';
    wb.created = new Date();
    const ws = wb.addWorksheet('Liquidación', {
      views: [{ showGridLines: false }],
      pageSetup: {
        paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0,
        margins: { left: 0.5, right: 0.5, top: 0.6, bottom: 0.7, header: 0.3, footer: 0.3 },
        horizontalCentered: true
      },
      headerFooter: {
        oddFooter: '&L&7&"Calibri,Italic"Cálculo auxiliar. No constituye liquidación final.&R&7Página &P de &N'
      }
    });

    const NAVY = 'FF1E2A3A';
    const ACCENT = 'FF2F6FED';
    const LINE = 'FFD9DEE5';
    const ZEBRA = 'FFF6F8FB';
    const MUTED = 'FF6B7280';
    const INK = 'FF1F2937';
    const GS = '"Gs." #,##0;[Red]-"Gs." #,##0';
    const fill = (argb) => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
    const hair = { style: 'thin', color: { argb: LINE } };

    ws.columns = [{ width: 2 }, { width: 34 }, { width: 50 }, { width: 22 }, { width: 2 }];
    const ancho = (r) => ws.mergeCells(`B${r}:D${r}`);

    // Encabezado
    ws.getRow(1).height = 8;
    let r = 2;
    ['B', 'C', 'D'].forEach((c) => { ws.getCell(`${c}${r}`).fill = fill(NAVY); ws.getCell(`${c}${r + 1}`).fill = fill(NAVY); });
    ws.getRow(r).height = 30;
    ws.getCell(`B${r}`).value = 'LIQUIDACIÓN DE HABERES';
    ws.getCell(`B${r}`).font = { name: 'Calibri', bold: true, size: 18, color: { argb: 'FFFFFFFF' } };
    ws.getCell(`B${r}`).alignment = { vertical: 'bottom', indent: 1 };
    ws.mergeCells(`B${r}:C${r}`);
    ws.getCell(`D${r}`).value = 'QUADRA';
    ws.getCell(`D${r}`).font = { name: 'Calibri', bold: true, size: 14, color: { argb: 'FF9DB8F5' } };
    ws.getCell(`D${r}`).alignment = { horizontal: 'right', vertical: 'bottom', indent: 1 };
    r++;
    ws.getRow(r).height = 20;
    ws.getCell(`B${r}`).value = 'Código del Trabajo · Ley 213/93';
    ws.getCell(`B${r}`).font = { name: 'Calibri', size: 10, color: { argb: 'FFB8C4D6' } };
    ws.getCell(`B${r}`).alignment = { vertical: 'top', indent: 1 };
    ws.mergeCells(`B${r}:C${r}`);
    ws.getCell(`D${r}`).value = `Emitido el ${emisionLiq()}`;
    ws.getCell(`D${r}`).font = { name: 'Calibri', size: 10, color: { argb: 'FFB8C4D6' } };
    ws.getCell(`D${r}`).alignment = { horizontal: 'right', vertical: 'top', indent: 1 };
    r++;
    ['B', 'C', 'D'].forEach((c) => { ws.getCell(`${c}${r}`).fill = fill(ACCENT); });
    ws.getRow(r).height = 4;
    r += 2;

    const tituloSeccion = (t) => {
      ws.getCell(`B${r}`).value = t;
      ws.getCell(`B${r}`).font = { name: 'Calibri', bold: true, size: 11, color: { argb: ACCENT } };
      ancho(r);
      ws.getCell(`B${r}`).border = { bottom: { style: 'medium', color: { argb: ACCENT } } };
      ws.getRow(r).height = 20;
      r++;
    };

    // Datos del empleado
    tituloSeccion('DATOS DEL TRABAJADOR');
    datosEmpleadoLiq(datos).forEach(([k, v], i) => {
      const a = ws.getCell(`B${r}`);
      const b = ws.getCell(`C${r}`);
      a.value = k;
      a.font = { name: 'Calibri', size: 10, color: { argb: MUTED } };
      a.alignment = { indent: 1, vertical: 'middle' };
      b.value = v;
      b.font = { name: 'Calibri', size: 10, bold: i === 0, color: { argb: INK } };
      b.alignment = { horizontal: 'left', vertical: 'middle' };
      if (typeof v === 'number') b.numFmt = GS;
      ws.mergeCells(`C${r}:D${r}`);
      ['B', 'C', 'D'].forEach((c) => { ws.getCell(`${c}${r}`).border = { bottom: hair }; });
      ws.getRow(r).height = 18;
      r++;
    });
    r++;

    // Tabla de conceptos
    tituloSeccion('DETALLE DE LA LIQUIDACIÓN');
    const head = ws.getRow(r);
    [['B', 'Concepto'], ['C', 'Base de cálculo'], ['D', 'Monto']].forEach(([c, t]) => {
      const cell = ws.getCell(`${c}${r}`);
      cell.value = t;
      cell.fill = fill(NAVY);
      cell.font = { name: 'Calibri', bold: true, size: 10, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { horizontal: c === 'D' ? 'right' : 'left', vertical: 'middle', indent: 1 };
    });
    head.height = 22;
    r++;

    const bloque = (titulo, items, totalLabel, total) => {
      const t = ws.getCell(`B${r}`);
      t.value = titulo;
      t.font = { name: 'Calibri', bold: true, size: 10, color: { argb: NAVY } };
      t.alignment = { indent: 1, vertical: 'middle' };
      ancho(r);
      t.fill = fill('FFE8EEF9');
      ws.getRow(r).height = 18;
      r++;
      if (!items.length) {
        ws.getCell(`B${r}`).value = 'Sin conceptos';
        ws.getCell(`B${r}`).font = { name: 'Calibri', italic: true, size: 10, color: { argb: MUTED } };
        ws.getCell(`B${r}`).alignment = { indent: 2 };
        r++;
      }
      items.forEach((it, i) => {
        const row = ws.getRow(r);
        ws.getCell(`B${r}`).value = it.concepto;
        ws.getCell(`C${r}`).value = it.detalle || '';
        ws.getCell(`D${r}`).value = Number(it.monto) || 0;
        ws.getCell(`B${r}`).font = { name: 'Calibri', size: 10, color: { argb: INK } };
        ws.getCell(`C${r}`).font = { name: 'Calibri', size: 9, color: { argb: MUTED } };
        ws.getCell(`D${r}`).font = { name: 'Calibri', size: 10, color: { argb: INK } };
        ws.getCell(`B${r}`).alignment = { indent: 2, vertical: 'middle', wrapText: true };
        ws.getCell(`C${r}`).alignment = { vertical: 'middle', wrapText: true };
        ws.getCell(`D${r}`).alignment = { horizontal: 'right', vertical: 'middle', indent: 1 };
        ws.getCell(`D${r}`).numFmt = GS;
        const largo = Math.max(String(it.detalle || '').length / 60, String(it.concepto || '').length / 38);
        row.height = Math.max(18, Math.ceil(largo) * 13 + 5);
        ['B', 'C', 'D'].forEach((c) => {
          const cell = ws.getCell(`${c}${r}`);
          cell.border = { bottom: hair };
          if (i % 2 === 1) cell.fill = fill(ZEBRA);
        });
        r++;
      });
      const tr = ws.getRow(r);
      ws.getCell(`B${r}`).value = totalLabel;
      ws.mergeCells(`B${r}:C${r}`);
      ws.getCell(`D${r}`).value = Number(total) || 0;
      ws.getCell(`D${r}`).numFmt = GS;
      ['B', 'D'].forEach((c) => {
        const cell = ws.getCell(`${c}${r}`);
        cell.font = { name: 'Calibri', bold: true, size: 10, color: { argb: NAVY } };
        cell.alignment = { horizontal: c === 'D' ? 'right' : 'left', vertical: 'middle', indent: 1 };
      });
      ['B', 'C', 'D'].forEach((c) => { ws.getCell(`${c}${r}`).border = { top: { style: 'thin', color: { argb: NAVY } } }; });
      tr.height = 20;
      r += 2;
    };
    bloque('HABERES', haberes, 'Total haberes', datos.totalDevengado);
    bloque('DESCUENTOS', descuentos, 'Total descuentos', datos.totalDescuentos);

    // Neto
    ['B', 'C', 'D'].forEach((c) => { ws.getCell(`${c}${r}`).fill = fill(NAVY); });
    ws.getCell(`B${r}`).value = 'NETO A COBRAR';
    ws.mergeCells(`B${r}:C${r}`);
    ws.getCell(`D${r}`).value = Number(datos.neto) || 0;
    ws.getCell(`D${r}`).numFmt = GS;
    ['B', 'D'].forEach((c) => {
      ws.getCell(`${c}${r}`).font = { name: 'Calibri', bold: true, size: 13, color: { argb: 'FFFFFFFF' } };
      ws.getCell(`${c}${r}`).alignment = { horizontal: c === 'D' ? 'right' : 'left', vertical: 'middle', indent: 1 };
    });
    ws.getRow(r).height = 28;
    r += 2;

    // Observaciones
    const avisos = Array.isArray(datos.avisos) ? datos.avisos.filter(Boolean) : [];
    const parrafo = (texto, font, altoLinea = 13, chars = 105) => {
      ws.getCell(`B${r}`).value = texto;
      ws.getCell(`B${r}`).font = font;
      ws.getCell(`B${r}`).alignment = { wrapText: true, vertical: 'top', indent: 1 };
      ancho(r);
      ws.getRow(r).height = Math.max(altoLinea + 3, Math.ceil(String(texto).length / chars) * altoLinea + 3);
      r++;
    };
    if (avisos.length) {
      tituloSeccion('OBSERVACIONES');
      avisos.forEach((a) => parrafo(`•  ${a}`, { name: 'Calibri', size: 9, color: { argb: 'FF8A5A00' } }));
      r++;
    }

    // Firmas
    ws.getRow(r).height = 34;
    r++;
    [['B', 'Firma del empleador'], ['D', 'Firma del trabajador']].forEach(([c, t]) => {
      ws.getCell(`${c}${r}`).border = { top: { style: 'thin', color: { argb: INK } } };
      ws.getCell(`${c}${r}`).value = t;
      ws.getCell(`${c}${r}`).font = { name: 'Calibri', size: 9, color: { argb: MUTED } };
      ws.getCell(`${c}${r}`).alignment = { horizontal: 'center' };
    });
    r += 3;

    tituloSeccion('MARCO LEGAL');
    LEYES_LIQ.forEach((ley) => parrafo(`•  ${ley}`, { name: 'Calibri', size: 9, color: { argb: MUTED } }, 12));
    r += 2;

    // Aviso legal
    ['B', 'C', 'D'].forEach((c) => { ws.getCell(`${c}${r}`).border = { top: hair }; });
    parrafo(AVISO_LIQ, { name: 'Calibri', size: 7.5, italic: true, color: { argb: 'FF8B95A3' } }, 10, 150);

    ws.pageSetup.printArea = `A1:E${r}`;

    res.setHeader('Content-Disposition', `attachment; filename=Liquidacion_${encodeURIComponent(datos.nombreEmpleado || 'empleado')}_${Date.now()}.xlsx`);
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    await wb.xlsx.write(res);
    res.end();
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/liquidacion/pdf', verifyToken, async (req, res) => {
  try {
    const datos = req.body;
    const { haberes, descuentos } = conceptosLiquidacion(datos);
    const { PDFDocument, rgb, StandardFonts } = await import('pdf-lib');

    const pdfDoc = await PDFDocument.create();
    pdfDoc.setTitle(`Liquidación de haberes · ${datos.nombreEmpleado || ''}`);
    pdfDoc.setCreator('Quadra');
    pdfDoc.setProducer('Quadra');
    const W = 595, H = 842; // A4
    const fR = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fB = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
    const fI = await pdfDoc.embedFont(StandardFonts.HelveticaOblique);

    const M = 48;
    const PIE = 78; // reservado para el aviso legal y la numeración
    const C = {
      navy: rgb(0.118, 0.165, 0.227),
      accent: rgb(0.184, 0.435, 0.929),
      accentSoft: rgb(0.91, 0.933, 0.976),
      ink: rgb(0.122, 0.161, 0.216),
      muted: rgb(0.42, 0.447, 0.502),
      faint: rgb(0.545, 0.584, 0.639),
      line: rgb(0.85, 0.87, 0.9),
      zebra: rgb(0.965, 0.973, 0.984),
      white: rgb(1, 1, 1),
      headSub: rgb(0.72, 0.77, 0.84),
      warnBg: rgb(1, 0.973, 0.91),
      warn: rgb(0.54, 0.35, 0)
    };
    // Helvetica estándar sólo codifica WinAnsi: el signo del guaraní no existe, se escribe "Gs.".
    const limpio = (t) => String(t ?? '').replace(/₲/g, 'Gs.').replace(/[−–—]/g, '-').replace(/[·]/g, '·').replace(/[^\x20-\xFF]/g, '');
    const gs = (n) => {
      const v = Math.round(Number(n) || 0);
      return `${v < 0 ? '-' : ''}Gs. ${Math.abs(v).toLocaleString('es-PY')}`;
    };
    const ancho = (t, s, f) => f.widthOfTextAtSize(limpio(t), s);
    const partir = (t, s, f, max) => {
      const palabras = limpio(t).split(/\s+/).filter(Boolean);
      const lineas = [];
      let actual = '';
      palabras.forEach((p) => {
        const prueba = actual ? `${actual} ${p}` : p;
        if (f.widthOfTextAtSize(prueba, s) > max && actual) { lineas.push(actual); actual = p; } else actual = prueba;
      });
      if (actual) lineas.push(actual);
      return lineas.length ? lineas : [''];
    };

    const paginas = [];
    let page, y;
    const nuevaPagina = (primera) => {
      page = pdfDoc.addPage([W, H]);
      paginas.push(page);
      if (primera) {
        page.drawRectangle({ x: 0, y: H - 112, width: W, height: 112, color: C.navy });
        page.drawRectangle({ x: 0, y: H - 116, width: W, height: 4, color: C.accent });
        page.drawText('QUADRA', { x: M, y: H - 44, size: 10, font: fB, color: rgb(0.62, 0.72, 0.96) });
        page.drawText(limpio('LIQUIDACIÓN DE HABERES'), { x: M, y: H - 74, size: 22, font: fB, color: C.white });
        page.drawText(limpio('Código del Trabajo · Ley 213/93'), { x: M, y: H - 94, size: 9.5, font: fR, color: C.headSub });
        const em = limpio(`Emitido el ${emisionLiq()}`);
        page.drawText(em, { x: W - M - fR.widthOfTextAtSize(em, 9.5), y: H - 44, size: 9.5, font: fR, color: C.headSub });
        const mod = limpio(MODALIDAD_LIQ[datos.modalidad] || datos.modalidad || '');
        if (mod) {
          const tw = fB.widthOfTextAtSize(mod.toUpperCase(), 8.5);
          page.drawRectangle({ x: W - M - tw - 20, y: H - 98, width: tw + 20, height: 20, color: C.accent });
          page.drawText(mod.toUpperCase(), { x: W - M - tw - 10, y: H - 91.5, size: 8.5, font: fB, color: C.white });
        }
        y = H - 142;
      } else {
        page.drawText(limpio('LIQUIDACIÓN DE HABERES'), { x: M, y: H - 40, size: 9, font: fB, color: C.navy });
        const n = limpio(datos.nombreEmpleado || '');
        page.drawText(n, { x: W - M - fR.widthOfTextAtSize(n, 9), y: H - 40, size: 9, font: fR, color: C.muted });
        page.drawLine({ start: { x: M, y: H - 48 }, end: { x: W - M, y: H - 48 }, thickness: 1, color: C.accent });
        y = H - 76;
      }
    };
    const espacio = (alto) => { if (y - alto < PIE) nuevaPagina(false); };
    const txt = (t, x, s = 10, f = fR, color = C.ink) => page.drawText(limpio(t), { x, y, size: s, font: f, color });
    const der = (t, xDer, s = 10, f = fR, color = C.ink) => page.drawText(limpio(t), { x: xDer - ancho(t, s, f), y, size: s, font: f, color });

    const tituloSeccion = (t) => {
      espacio(40);
      txt(t, M, 9, fB, C.accent);
      page.drawLine({ start: { x: M, y: y - 6 }, end: { x: W - M, y: y - 6 }, thickness: 1.2, color: C.accent });
      y -= 22;
    };

    nuevaPagina(true);

    // Datos del trabajador en tarjeta de dos columnas
    tituloSeccion('DATOS DEL TRABAJADOR');
    const campos = datosEmpleadoLiq(datos).filter(([k]) => k !== 'Motivo de egreso')
      .map(([k, v]) => [k, typeof v === 'number' ? (v ? gs(v) : '—') : (v || '—')]);
    const filas = Math.ceil(campos.length / 2);
    const altoFila = 27;
    const altoTarjeta = filas * altoFila + 12;
    espacio(altoTarjeta);
    page.drawRectangle({ x: M, y: y - altoTarjeta + 14, width: W - 2 * M, height: altoTarjeta, color: C.zebra, borderColor: C.line, borderWidth: 0.6 });
    const colW = (W - 2 * M) / 2;
    const y0 = y;
    campos.forEach(([k, v], i) => {
      const col = i % 2, fila = Math.floor(i / 2);
      const x = M + 14 + col * colW;
      y = y0 - fila * altoFila;
      txt(k.toUpperCase(), x, 7, fB, C.muted);
      y -= 12;
      const valor = partir(v, 10.5, i === 0 ? fB : fR, colW - 28)[0];
      txt(valor, x, 10.5, i === 0 ? fB : fR, C.ink);
    });
    y = y0 - altoTarjeta - 8;

    // Tabla
    tituloSeccion('DETALLE DE LA LIQUIDACIÓN');
    const xConcepto = M + 10;
    const xDetalle = M + 190;
    const xMonto = W - M - 10;
    const anchoDetalle = xMonto - 95 - xDetalle;
    const cabecera = () => {
      espacio(26);
      page.drawRectangle({ x: M, y: y - 8, width: W - 2 * M, height: 22, color: C.navy });
      txt('CONCEPTO', xConcepto, 8, fB, C.white);
      txt('BASE DE CÁLCULO', xDetalle, 8, fB, C.white);
      der('MONTO', xMonto, 8, fB, C.white);
      y -= 26;
    };
    cabecera();

    const bloque = (titulo, items, totalLabel, total) => {
      espacio(44);
      page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 18, color: C.accentSoft });
      txt(titulo, xConcepto, 8.5, fB, C.navy);
      y -= 20;
      if (!items.length) {
        txt('Sin conceptos', xConcepto + 8, 9.5, fI, C.muted);
        y -= 18;
      }
      items.forEach((it, i) => {
        const lc = partir(it.concepto, 9.5, fR, xDetalle - xConcepto - 18);
        const ld = it.detalle ? partir(it.detalle, 8, fR, anchoDetalle) : [];
        const lineas = Math.max(lc.length, ld.length * 0.85);
        const alto = Math.max(19, lineas * 11.5 + 8);
        if (y - alto < PIE) { nuevaPagina(false); cabecera(); }
        const top = y + 12;
        if (i % 2 === 1) page.drawRectangle({ x: M, y: top - alto, width: W - 2 * M, height: alto, color: C.zebra });
        const base = y;
        lc.forEach((l, k) => { y = base - k * 11.5; txt(l, xConcepto + 8, 9.5, fR, C.ink); });
        ld.forEach((l, k) => { y = base - k * 10; txt(l, xDetalle, 8, fR, C.muted); });
        y = base;
        der(gs(it.monto), xMonto, 9.5, fR, C.ink);
        page.drawLine({ start: { x: M, y: top - alto }, end: { x: W - M, y: top - alto }, thickness: 0.4, color: C.line });
        y = top - alto - 12;
      });
      espacio(26);
      page.drawLine({ start: { x: M, y: y + 12 }, end: { x: W - M, y: y + 12 }, thickness: 0.9, color: C.navy });
      y -= 4;
      txt(totalLabel, xConcepto, 9.5, fB, C.navy);
      der(gs(total), xMonto, 9.5, fB, C.navy);
      y -= 26;
    };
    bloque('HABERES', haberes, 'Total haberes', datos.totalDevengado);
    bloque('DESCUENTOS', descuentos, 'Total descuentos', datos.totalDescuentos);

    // Neto
    espacio(56);
    page.drawRectangle({ x: M, y: y - 22, width: W - 2 * M, height: 42, color: C.navy });
    page.drawRectangle({ x: M, y: y - 22, width: 5, height: 42, color: C.accent });
    y -= 6;
    txt('NETO A COBRAR', xConcepto + 8, 12, fB, C.white);
    der(gs(datos.neto), xMonto, 15, fB, C.white);
    y -= 40;

    // Observaciones
    const avisos = Array.isArray(datos.avisos) ? datos.avisos.filter(Boolean) : [];
    if (avisos.length) {
      tituloSeccion('OBSERVACIONES');
      avisos.forEach((a) => {
        const ls = partir(a, 8.5, fR, W - 2 * M - 34);
        const alto = ls.length * 11 + 12;
        espacio(alto + 6);
        page.drawRectangle({ x: M, y: y - alto + 14, width: W - 2 * M, height: alto, color: C.warnBg });
        page.drawRectangle({ x: M, y: y - alto + 14, width: 3, height: alto, color: rgb(0.9, 0.62, 0.1) });
        y -= 1;
        ls.forEach((l) => { txt(l, M + 16, 8.5, fR, C.warn); y -= 11; });
        y -= 12;
      });
      y -= 6;
    }

    // Firmas
    espacio(62);
    y -= 34;
    const firmaW = 190;
    [[M, 'Firma del empleador'], [W - M - firmaW, 'Firma del trabajador']].forEach(([x, t]) => {
      page.drawLine({ start: { x, y }, end: { x: x + firmaW, y }, thickness: 0.7, color: C.ink });
      const tw = ancho(t, 8, fR);
      page.drawText(limpio(t), { x: x + (firmaW - tw) / 2, y: y - 12, size: 8, font: fR, color: C.muted });
    });
    y -= 40;

    // Marco legal en dos columnas, sin cortarse entre páginas
    const colLey = (W - 2 * M - 16) / 2;
    const leyes = LEYES_LIQ.map((ley) => partir(ley, 7.5, fR, colLey - 12));
    const mitad = Math.ceil(leyes.length / 2);
    const altoCol = (xs) => xs.reduce((t, ls) => t + ls.length * 9.5 + 2, 0);
    espacio(30 + Math.max(altoCol(leyes.slice(0, mitad)), altoCol(leyes.slice(mitad))));
    tituloSeccion('MARCO LEGAL');
    const yLeyes = y;
    let yFin = y;
    [leyes.slice(0, mitad), leyes.slice(mitad)].forEach((col, c) => {
      y = yLeyes;
      const x = M + c * (colLey + 16);
      col.forEach((ls) => {
        page.drawCircle({ x: x + 3, y: y + 2.6, size: 1.3, color: C.accent });
        ls.forEach((l) => { txt(l, x + 10, 7.5, fR, C.muted); y -= 9.5; });
        y -= 2;
      });
      yFin = Math.min(yFin, y);
    });
    y = yFin;

    // Pie en cada página: aviso legal en letra pequeña y numeración
    const aviso = partir(AVISO_LIQ, 6.8, fI, W - 2 * M);
    paginas.forEach((p, i) => {
      p.drawLine({ start: { x: M, y: 58 }, end: { x: W - M, y: 58 }, thickness: 0.4, color: C.line });
      aviso.forEach((l, k) => p.drawText(l, { x: M, y: 47 - k * 8.6, size: 6.8, font: fI, color: C.faint }));
      const pg = `Página ${i + 1} de ${paginas.length}`;
      p.drawText(limpio(pg), { x: W - M - fR.widthOfTextAtSize(limpio(pg), 7), y: 18, size: 7, font: fR, color: C.faint });
      p.drawText('Generado con Quadra', { x: M, y: 18, size: 7, font: fB, color: C.faint });
    });

    const pdfBytes = await pdfDoc.save();
    res.setHeader('Content-Disposition', `attachment; filename=Liquidacion_${encodeURIComponent(datos.nombreEmpleado || 'empleado')}_${Date.now()}.pdf`);
    res.setHeader('Content-Type', 'application/pdf');
    res.send(Buffer.from(pdfBytes));
  } catch (e) {
    console.error(e);
    res.status(500).json({ error: e.message });
  }
});

// ==================== COTIZACIÓN DNIT ====================
// Tipos de cambio oficiales publicados por la DNIT (ver services/cotizaciones-dnit.js).
// Nunca se devuelve otro día en silencio: si la fecha no está publicada, se informa.
const fFechaPY = (iso) => iso.split('-').reverse().join('/');

app.post('/api/cotizacion', verifyToken, async (req, res) => {
  try {
    const { fecha, moneda } = req.body || {};

    if (!fecha || !moneda) {
      return res.status(400).json({ success: false, message: 'Fecha y moneda son requeridas' });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || Number.isNaN(Date.parse(fecha))) {
      return res.status(400).json({ success: false, message: 'Fecha inválida' });
    }
    if (!MONEDAS_DNIT.includes(moneda)) {
      return res.status(400).json({
        success: false,
        message: `La DNIT no publica cotización para ${moneda}. Monedas disponibles: ${MONEDAS_DNIT.join(', ')}`
      });
    }

    let resultado;
    try {
      resultado = await cotizacionDelDia(fecha, moneda);
    } catch (err) {
      console.error('Cotización DNIT no disponible:', err.message);
      return res.status(503).json({
        success: false,
        message: 'No se pudo consultar la página de cotizaciones de la DNIT. Intentá de nuevo en unos minutos.'
      });
    }

    if (!resultado.encontrada) {
      const ultima = resultado.ultimaFecha ? fFechaPY(resultado.ultimaFecha) : null;
      const message = resultado.motivo === 'no-publicada'
        ? `La DNIT todavía no publicó la cotización del ${fFechaPY(fecha)}. Última fecha publicada: ${ultima}.`
        : `La DNIT no tiene cotización de ${moneda} para el ${fFechaPY(fecha)}.`;
      return res.status(404).json({ success: false, message, ultimaFecha: resultado.ultimaFecha });
    }

    // Registro de consultas (no bloquea la respuesta)
    const { error: insertError } = await req.supabase.from('cotizaciones')
      .insert([{
        user_id: req.user.id,
        fecha: resultado.fecha,
        moneda,
        comprador: resultado.comprador,
        vendedor: resultado.vendedor
      }]);
    if (insertError) console.error('No se pudo guardar la cotización en el historial:', insertError.message);

    res.json({
      success: true,
      data: {
        fecha: resultado.fecha,
        moneda,
        comprador: resultado.comprador,
        vendedor: resultado.vendedor,
        fuente: 'DNIT',
        fuenteUrl: FUENTE_URL
      }
    });
  } catch (err) {
    console.error('Error en /api/cotizacion:', err);
    res.status(500).json({ success: false, message: 'Error al consultar la cotización' });
  }
});

// ==================== OCR ROUTES ====================
app.use('/api/ocr', verifyToken, ocrRoutes);

// ==================== CONTROL PAGOS ROUTES ====================
app.use('/api/control-pagos', verifyToken, controlPagosRoutes);

// ==================== SIFEN (factura electronica por CDC o XML) ====================
app.use('/api/sifen', verifyToken, sifenRoutes);

app.use(uploadErrorHandler);

app.get('/health', (_, res) => res.json({ status: 'ok' }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`✅ QUΔDRA - Servidor corriendo en puerto ${PORT}`));
