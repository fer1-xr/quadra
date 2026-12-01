// Consulta de un DE por su CDC en el web service de SIFEN (siConsDE), con certificado digital.
import https from 'https';
import { ErrorSifen, buscar, cdcValido, leerArbol, leerDE } from './xml-de.js';

const URLS = {
  produccion: 'https://sifen.set.gov.py/de/ws/consultas/consulta.wsdl',
  test: 'https://sifen-test.set.gov.py/de/ws/consultas/consulta.wsdl',
};

const MAX_RESPUESTA = 5 * 1024 * 1024;

/** configuración desde el entorno, o null si no hay certificado cargado */
export function configSifen(env = process.env) {
  if (!env.SIFEN_PFX_BASE64) return null;
  return {
    url: URLS[env.SIFEN_AMBIENTE === 'test' ? 'test' : 'produccion'],
    pfx: Buffer.from(env.SIFEN_PFX_BASE64, 'base64'),
    passphrase: env.SIFEN_PFX_PASSWORD || '',
  };
}

const sobre = (cdc) => `<?xml version="1.0" encoding="UTF-8"?><env:Envelope xmlns:env="http://www.w3.org/2003/05/soap-envelope"><env:Header/><env:Body><rEnviConsDeRequest xmlns="http://ekuatia.set.gov.py/sifen/xsd"><dId>${Date.now() % 1e12}</dId><dCDC>${cdc}</dCDC></rEnviConsDeRequest></env:Body></env:Envelope>`;

const pedir = ({ url, pfx, passphrase, ca }, cuerpo) => new Promise((resolve, reject) => {
  const req = https.request(url, {
    method: 'POST',
    pfx,
    passphrase,
    ca,
    minVersion: 'TLSv1.2',
    agent: false,
    headers: { 'Content-Type': 'application/soap+xml; charset=utf-8', 'Content-Length': Buffer.byteLength(cuerpo) },
  }, (res) => {
    const partes = [];
    let largo = 0;
    res.on('data', (d) => {
      largo += d.length;
      if (largo > MAX_RESPUESTA) req.destroy(new Error('respuesta demasiado grande'));
      else partes.push(d);
    });
    res.on('error', reject);
    res.on('end', () => resolve({ status: res.statusCode, texto: Buffer.concat(partes).toString('utf8') }));
  });
  req.setTimeout(20000, () => req.destroy(new Error('tiempo de espera agotado')));
  req.on('error', reject);
  req.end(cuerpo);
});

/** interpreta la respuesta SOAP de siConsDE */
export function leerRespuesta(texto) {
  const arbol = leerArbol(texto);
  const codigo = buscar(arbol, 'dCodRes')?.t.trim() || '';
  if (codigo === '0420') throw new ErrorSifen('SIFEN no encontró esa factura, o todavía no está aprobada.', 404, '0420');
  if (codigo === '0421') throw new ErrorSifen('SIFEN no permite ver esta factura con el certificado configurado.', 403, '0421');
  if (codigo !== '0422') {
    const msg = buscar(arbol, 'dMsgRes')?.t.trim().slice(0, 200);
    throw new ErrorSifen(`SIFEN rechazó la consulta${codigo ? ` (${codigo})` : ''}${msg ? `: ${msg}` : '.'}`, 502, codigo || 'SIFEN');
  }
  const cont = buscar(arbol, 'xContenDE');
  if (!cont) throw new ErrorSifen('SIFEN no devolvió el contenido de la factura.', 502);
  // el contenido puede venir como XML anidado o como texto escapado
  const interno = cont.c.length ? cont : leerArbol(`<c>${cont.t.replace(/<\?xml[^>]*\?>/g, '')}</c>`);
  return { datos: leerDE(interno), cancelado: !!(buscar(interno, 'rGeVeCan') || buscar(arbol, 'rGeVeCan')) };
}

export async function consultarCDC(cdc, config = configSifen()) {
  if (!cdcValido(cdc)) throw new ErrorSifen('El CDC no es válido: revisá que esté completo y bien copiado.', 400, 'CDC');
  if (!config) throw new ErrorSifen('La consulta a SIFEN todavía no está configurada.', 503, 'SIN_CERTIFICADO');
  let r;
  try {
    r = await pedir(config, sobre(cdc));
  } catch (e) {
    console.error('SIFEN no disponible:', e.code || '', e.message);
    if (/mac verify|pkcs12|unsupported|not enough data|asn1|wrong tag/i.test(e.message)) {
      throw new ErrorSifen('El certificado de SIFEN o su contraseña no son válidos.', 503, 'CERTIFICADO');
    }
    throw new ErrorSifen('No se pudo conectar con SIFEN. Intentá de nuevo en unos minutos.', 503, 'CONEXION');
  }
  if (r.status >= 300 && r.status < 400) throw new ErrorSifen('SIFEN no aceptó el certificado configurado.', 503, 'CERTIFICADO');
  if (r.status !== 200 && !r.texto.includes('dCodRes')) throw new ErrorSifen(`SIFEN respondió con error ${r.status}.`, 503, 'CONEXION');
  let resultado;
  try {
    resultado = leerRespuesta(r.texto);
  } catch (e) {
    // respuesta ilegible: no es un error del usuario
    if (e.codigo === 'XML') throw new ErrorSifen('SIFEN devolvió una respuesta que no se pudo leer.', 502, 'RESPUESTA');
    throw e;
  }
  const { datos, cancelado } = resultado;
  if (datos.cdc !== cdc) throw new ErrorSifen('SIFEN devolvió un documento distinto al consultado.', 502);
  return { ...datos, cancelado };
}
