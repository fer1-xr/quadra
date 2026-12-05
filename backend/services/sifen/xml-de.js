// Lectura del Documento Electrónico (DE) de SIFEN: del XML a los datos que carga Quadra.
import { SaxesParser } from 'saxes';

const MAX_XML = 2 * 1024 * 1024;

export class ErrorSifen extends Error {
  constructor(message, status = 400, codigo = 'SIFEN') {
    super(message);
    this.status = status;
    this.codigo = codigo;
  }
}

/** módulo 11 de la DNIT, el mismo para el RUC y para el CDC */
export const dv11 = (texto) => {
  let total = 0;
  let k = 2;
  for (let i = texto.length - 1; i >= 0; i--) {
    if (k > 11) k = 2;
    total += Number(texto[i]) * k++;
  }
  const r = total % 11;
  return r > 1 ? 11 - r : 0;
};

export const cdcValido = (cdc) => /^\d{44}$/.test(cdc) && dv11(cdc.slice(0, 43)) === Number(cdc[43]);

/** árbol { n, a, t, c } sin prefijos de namespace; saxes no resuelve entidades externas */
export function leerArbol(xml) {
  const texto = String(xml || '').replace(/^﻿/, '').trim();
  if (!texto) throw new ErrorSifen('El XML está vacío.', 422, 'XML');
  if (texto.length > MAX_XML) throw new ErrorSifen('El XML es demasiado grande.', 413, 'XML');
  const raiz = { n: '', a: {}, t: '', c: [] };
  const pila = [raiz];
  const local = (s) => s.slice(s.indexOf(':') + 1);
  const p = new SaxesParser();
  let error = null;
  p.on('error', (e) => { error = error || e; });
  p.on('opentag', (tag) => {
    const nodo = { n: local(tag.name), a: {}, t: '', c: [] };
    for (const [k, v] of Object.entries(tag.attributes)) nodo.a[local(k)] = v;
    pila[pila.length - 1].c.push(nodo);
    pila.push(nodo);
  });
  p.on('text', (s) => { pila[pila.length - 1].t += s; });
  p.on('cdata', (s) => { pila[pila.length - 1].t += s; });
  p.on('closetag', () => { pila.pop(); });
  try { p.write(texto).close(); } catch (e) { error = error || e; }
  if (error) throw new ErrorSifen('El archivo no es un XML válido.', 422, 'XML');
  return raiz;
}

/** primer nodo con ese nombre, a cualquier profundidad */
export function buscar(nodo, nombre) {
  for (const h of nodo?.c || []) {
    if (h.n === nombre) return h;
    const x = buscar(h, nombre);
    if (x) return x;
  }
  return null;
}
const todos = (nodo, nombre, out = []) => {
  for (const h of nodo?.c || []) {
    if (h.n === nombre) out.push(h);
    else todos(h, nombre, out);
  }
  return out;
};
const val = (nodo, nombre) => (buscar(nodo, nombre)?.t || '').trim();
const num = (nodo, nombre) => {
  const s = val(nodo, nombre);
  const n = Number(s);
  return s !== '' && Number.isFinite(n) ? n : null;
};

const TIPOS = { 1: 'factura', 5: 'nota-credito', 6: 'nota-debito' };
const redondeo = (moneda) => (moneda === 'PYG' ? Math.round : (v) => Math.round(v * 100) / 100);
const limpioRuc = (ruc, dv) => {
  const base = String(ruc || '').trim().toUpperCase().replace(/^0+/, '');
  return base ? `${base}-${dv}` : '';
};
const pad = (s, n) => String(s).padStart(n, '0');

/** total gravado con IVA incluido; si la operación es parcialmente gravada, sólo la parte gravada */
const gravado = (tot, tasa) => {
  const sub = num(tot, `dSub${tasa}`) || 0;
  const base = num(tot, `dBaseGrav${tasa}`);
  const iva = num(tot, `dIVA${tasa}`);
  if (base === null || iva === null) return sub;
  return Math.abs(base + iva - sub) <= 2 ? sub : base + iva;
};

/** datos de la factura a partir del XML del DE (con o sin envoltura) */
export function leerDE(xml) {
  const arbol = typeof xml === 'string' ? leerArbol(xml) : xml;
  const des = todos(arbol, 'DE');
  if (!des.length) throw new ErrorSifen('El XML no es una factura electrónica de SIFEN.', 422, 'XML');
  if (des.length > 1) throw new ErrorSifen('El XML trae más de un documento. Cargalos de a uno.', 422, 'XML');
  const de = des[0];

  const cdc = String(de.a.Id || '').replace(/\D/g, '');
  if (!cdcValido(cdc)) throw new ErrorSifen('El CDC del XML no es válido.', 422, 'CDC');

  const timb = buscar(de, 'gTimb');
  const emis = buscar(de, 'gEmis');
  const rec = buscar(de, 'gDatRec');
  const tot = buscar(de, 'gTotSub');
  const tipoDoc = TIPOS[num(timb, 'iTiDE')];
  if (!tipoDoc) throw new ErrorSifen('Este tipo de documento electrónico todavía no se carga solo (autofactura o remisión). Cargalo a mano.', 422, 'TIPO');
  if (!emis || !rec || !tot) throw new ErrorSifen('Al XML le faltan datos obligatorios.', 422, 'XML');

  const numero = `${pad(val(timb, 'dEst'), 3)}-${pad(val(timb, 'dPunExp'), 3)}-${pad(val(timb, 'dNumDoc'), 7)}`;
  const rucEmisor = limpioRuc(val(emis, 'dRucEm'), val(emis, 'dDVEmi'));
  const fecha = val(de, 'dFeEmiDE').slice(0, 10);

  // lo que dice el XML tiene que coincidir con lo que codifica el CDC
  const coincide = Number(cdc.slice(0, 2)) === num(timb, 'iTiDE')
    && limpioRuc(cdc.slice(2, 10), cdc[10]) === rucEmisor
    && `${cdc.slice(11, 14)}-${cdc.slice(14, 17)}-${cdc.slice(17, 24)}` === numero
    && cdc.slice(25, 33) === fecha.replace(/-/g, '');
  if (!coincide) throw new ErrorSifen('Los datos del XML no coinciden con su CDC.', 422, 'CDC');

  const moneda = val(de, 'cMoneOpe') || 'PYG';
  const r = redondeo(moneda);
  const g10 = r(gravado(tot, 10));
  const g5 = r(gravado(tot, 5));
  const total = num(tot, 'dTotOpe') ?? num(tot, 'dTotGralOpe');
  if (total === null) throw new ErrorSifen('El XML no trae el total de la operación.', 422, 'XML');
  let ex = r(total - g10 - g5);
  if (Math.abs(ex) <= (moneda === 'PYG' ? 2 : 0.02)) ex = 0;
  if (ex < 0) throw new ErrorSifen('Los importes del XML no cierran. Cargalos a mano.', 422, 'IMPORTES');

  const avisos = [];
  const ivaXml = num(tot, 'dTotIVA');
  if (ivaXml !== null && moneda === 'PYG' && Math.abs(Math.round(g10 / 11) + Math.round(g5 / 21) - ivaXml) > 5) {
    avisos.push('El IVA que informa la factura difiere del que calcula Quadra. Revisá los importes.');
  }
  const tc = num(de, 'dTiCam');
  if (moneda !== 'PYG' && !tc) avisos.push('La factura no trae un tipo de cambio único: completalo.');

  const items = todos(de, 'gCamItem').map((i) => ({
    descripcion: val(i, 'dDesProSer'),
    cantidad: num(i, 'dCantProSer'),
    unitario: num(i, 'dPUniProSer'),
    total: num(i, 'dTotOpeItem') ?? num(i, 'dTotBruOpeItem'),
    tasa: num(i, 'dTasaIVA'),
  })).filter((i) => i.descripcion).slice(0, 200);
  const descripciones = items.map((i) => i.descripcion);
  const aso = buscar(de, 'gCamDEAsoc');
  const cdcAso = val(aso, 'dCdCDERef');
  let asociado = '';
  if (cdcAso.length === 44) asociado = `${cdcAso.slice(11, 14)}-${cdcAso.slice(14, 17)}-${cdcAso.slice(17, 24)}`;
  else if (val(aso, 'dNumDocAso')) asociado = `${pad(val(aso, 'dEstDocAso'), 3)}-${pad(val(aso, 'dPExpDocAso'), 3)}-${pad(val(aso, 'dNumDocAso'), 7)}`;

  return {
    cdc,
    tipoDoc,
    timbrado: val(timb, 'dNumTim'),
    numero,
    fecha,
    emisor: { ruc: rucEmisor, nombre: val(emis, 'dNomEmi') },
    receptor: { ruc: limpioRuc(val(rec, 'dRucRec'), val(rec, 'dDVRec')), nombre: val(rec, 'dNomRec') },
    condicion: { 1: 'contado', 2: 'credito' }[num(buscar(de, 'gCamCond'), 'iCondOpe')] || null,
    moneda,
    cambio: moneda === 'PYG' ? 1 : tc,
    gravada10: g10,
    gravada5: g5,
    exenta: ex,
    total: r(total),
    asociado,
    concepto: descripciones.slice(0, 5).join(', ').slice(0, 160),
    items,
    avisos,
  };
}
