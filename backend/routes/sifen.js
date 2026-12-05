import express from 'express';
import { consultarCDC } from '../services/sifen/cliente.js';
import { ErrorSifen, cdcValido, leerDE } from '../services/sifen/xml-de.js';

const POR_MINUTO = 30;
// revisión por lote: CDC consultados por minuto y CDC por pedido
const LOTE_POR_MINUTO = 240;
export const LOTE_MAX = 20;
const EN_PARALELO = 3;

// límite en memoria, por instancia; pasar a la base si el backend corre en varias
const limitador = (maximo, cuantos = () => 1) => {
  const usos = new Map();
  return (req, res, next) => {
    const ahora = Date.now();
    for (const [id, u] of usos) if (ahora - u.desde > 60000) usos.delete(id);
    const u = usos.get(req.user.id) || { desde: ahora, n: 0 };
    usos.set(req.user.id, u);
    u.n += cuantos(req);
    if (u.n > maximo) return res.status(429).json({ success: false, codigo: 'LIMITE', message: 'Demasiadas consultas seguidas. Esperá un minuto.' });
    next();
  };
};

const base = (ruc) => String(ruc || '').split('-')[0].replace(/[^0-9A-Za-z]/g, '').replace(/^0+/, '').toUpperCase();

/** RUC del cliente activo, leído con RLS: sólo los clientes del usuario */
async function rucDelCliente(req, lado = req.body?.lado) {
  const { clienteId } = req.body || {};
  if (!['compra', 'venta'].includes(lado)) throw new ErrorSifen('Falta indicar si es compra o venta.');
  if (!clienteId) throw new ErrorSifen('Falta el contribuyente.');
  const { data, error } = await req.supabase.from('workspace_items').select('data')
    .eq('user_id', req.user.id).eq('kind', 'cliente').eq('id', String(clienteId)).maybeSingle();
  if (error) throw error;
  const ruc = base(data?.data?.ruc);
  if (!ruc) throw new ErrorSifen('No se encontró el RUC del contribuyente.', 404, 'CLIENTE');
  return ruc;
}

/** la factura sólo se entrega si es del contribuyente */
function exigirPropia(d, ruc, lado) {
  const parte = lado === 'compra' ? d.receptor : d.emisor;
  if (base(parte.ruc) !== ruc) {
    throw new ErrorSifen(lado === 'compra'
      ? 'Esta factura no fue emitida a nombre de este contribuyente.'
      : 'Esta factura no fue emitida por este contribuyente.', 403, 'AJENA');
  }
}

const responder = (fn) => async (req, res) => {
  try {
    res.json({ success: true, data: await fn(req) });
  } catch (err) {
    if (err instanceof ErrorSifen) return res.status(err.status).json({ success: false, codigo: err.codigo, message: err.message });
    console.error('Error en /api/sifen:', err.message);
    res.status(500).json({ success: false, codigo: 'ERROR', message: 'No se pudo leer la factura.' });
  }
};

// errores de configuración: no tiene sentido seguir con el resto del lote
const DE_CONFIGURACION = new Set(['SIN_CERTIFICADO', 'CERTIFICADO']);

export function crearRutasSifen(consultar = consultarCDC) {
  const router = express.Router();
  const limitar = limitador(POR_MINUTO);
  const limitarLote = limitador(LOTE_POR_MINUTO, (req) => (Array.isArray(req.body?.cdcs) ? req.body.cdcs.length : 1));

  router.post('/consultar', limitar, responder(async (req) => {
    const cdc = String(req.body?.cdc || '').replace(/\D/g, '');
    if (!cdcValido(cdc)) throw new ErrorSifen('El CDC no es válido: revisá que esté completo y bien copiado.', 400, 'CDC');
    const ruc = await rucDelCliente(req);
    // en ventas el emisor ya está en el CDC: no hace falta consultar para rechazarla
    if (req.body.lado === 'venta' && base(cdc.slice(2, 10)) !== ruc) {
      throw new ErrorSifen('Esta factura no fue emitida por este contribuyente.', 403, 'AJENA');
    }
    const d = await consultar(cdc);
    exigirPropia(d, ruc, req.body.lado);
    return { ...d, origen: 'sifen' };
  }));

  /**
   * Revisión de compras: varios CDC de una vez. Cada uno vuelve con sus datos o con su error;
   * una factura que no está a nombre del contribuyente no entrega su contenido.
   */
  router.post('/consultar-lote', limitarLote, responder(async (req) => {
    const pedidos = Array.isArray(req.body?.cdcs) ? req.body.cdcs : [];
    const cdcs = [...new Set(pedidos.map((c) => String(c || '').replace(/\D/g, '')))];
    if (!cdcs.length) throw new ErrorSifen('No llegó ningún CDC.', 400, 'CDC');
    if (cdcs.length > LOTE_MAX) throw new ErrorSifen(`Se consultan hasta ${LOTE_MAX} CDC por pedido.`, 400, 'LOTE');
    const ruc = await rucDelCliente(req, 'compra');

    const resultados = new Array(cdcs.length);
    let detener = null;
    let siguiente = 0;
    const una = async (cdc) => {
      if (!cdcValido(cdc)) return { cdc, error: { codigo: 'CDC', message: 'El CDC no es válido.' } };
      if (detener) return { cdc, error: detener };
      try {
        const d = await consultar(cdc);
        if (base(d.receptor?.ruc) !== ruc) {
          return { cdc, error: { codigo: 'AJENA', message: 'La factura no fue emitida a nombre de este contribuyente.' } };
        }
        return { cdc, data: { ...d, origen: 'sifen' } };
      } catch (err) {
        if (!(err instanceof ErrorSifen)) {
          console.error('Error en /api/sifen/consultar-lote:', err.message);
          return { cdc, error: { codigo: 'ERROR', message: 'No se pudo leer la factura.' } };
        }
        const error = { codigo: err.codigo, message: err.message };
        if (DE_CONFIGURACION.has(err.codigo)) detener = error;
        return { cdc, error };
      }
    };
    const trabajador = async () => {
      while (siguiente < cdcs.length) {
        const i = siguiente++;
        resultados[i] = await una(cdcs[i]);
      }
    };
    await Promise.all(Array.from({ length: Math.min(EN_PARALELO, cdcs.length) }, trabajador));
    return { resultados };
  }));

  router.post('/leer-xml', limitar, responder(async (req) => {
    const ruc = await rucDelCliente(req);
    const d = leerDE(String(req.body?.xml || ''));
    exigirPropia(d, ruc, req.body.lado);
    // el XML del proveedor no prueba que la DNIT lo haya aprobado ni que siga vigente
    return { ...d, cancelado: false, origen: 'xml' };
  }));

  return router;
}

export default crearRutasSifen();
