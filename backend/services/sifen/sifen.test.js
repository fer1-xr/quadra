// node --test services/sifen/sifen.test.js
// Los XML son ficticios: siguen la estructura del DE v150, no son facturas reales.
import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import { cdcValido, dv11, leerDE } from './xml-de.js';
import { configSifen, consultarCDC, leerRespuesta } from './cliente.js';
import { crearRutasSifen } from '../../routes/sifen.js';

const armarCDC = (tipo = '01') => {
  const s = `${tipo}80022877430200101839852202611011623517631`.replace(/^(.{43}).*$/, '$1');
  return s + dv11(s);
};
const CDC = '01800228774302001018398522026110116235176316';

const de = ({ cdc = CDC, tipo = 1, recRuc = '80012345', ope = '', tot, asoc = '', cond = 2 } = {}) => `<?xml version="1.0" encoding="UTF-8"?>
<rDE xmlns="http://ekuatia.set.gov.py/sifen/xsd"><dVerFor>150</dVerFor><DE Id="${cdc}"><dDVId>6</dDVId>
<gTimb><iTiDE>${tipo}</iTiDE><dNumTim>12345678</dNumTim><dEst>302</dEst><dPunExp>001</dPunExp><dNumDoc>0183985</dNumDoc></gTimb>
<gDatGralOpe><dFeEmiDE>2026-11-01T10:20:30</dFeEmiDE><gOpeCom>${ope || '<cMoneOpe>PYG</cMoneOpe>'}</gOpeCom>
<gEmis><dRucEm>80022877</dRucEm><dDVEmi>4</dDVEmi><dNomEmi>PROVEEDOR &amp; CIA</dNomEmi></gEmis>
<gDatRec><iNatRec>1</iNatRec>${recRuc ? `<dRucRec>${recRuc}</dRucRec><dDVRec>${dv11(recRuc)}</dDVRec>` : ''}<dNomRec>CLIENTE SA</dNomRec></gDatRec></gDatGralOpe>
<gDtipDE><gCamFE/><gCamCond><iCondOpe>${cond}</iCondOpe></gCamCond><gCamItem><dDesProSer>Item uno</dDesProSer></gCamItem><gCamItem><dDesProSer>Item dos</dDesProSer></gCamItem></gDtipDE>
<gTotSub>${tot || '<dSubExe>10000</dSubExe><dSub5>21000</dSub5><dSub10>110000</dSub10><dTotOpe>141000</dTotOpe><dIVA5>1000</dIVA5><dIVA10>10000</dIVA10><dTotIVA>11000</dTotIVA><dBaseGrav5>20000</dBaseGrav5><dBaseGrav10>100000</dBaseGrav10>'}</gTotSub>${asoc}
</DE></rDE>`;

const soap = (codigo, cont = '') => `<env:Envelope xmlns:env="http://www.w3.org/2003/05/soap-envelope"><env:Body><ns2:rEnviConsDeResponse xmlns:ns2="http://ekuatia.set.gov.py/sifen/xsd"><ns2:dCodRes>${codigo}</ns2:dCodRes><ns2:dMsgRes>msg</ns2:dMsgRes>${cont ? `<ns2:xContenDE>${cont}</ns2:xContenDE>` : ''}</ns2:rEnviConsDeResponse></env:Body></env:Envelope>`;
const escapar = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

test('CDC: verificador', () => {
  assert.ok(cdcValido(CDC));
  assert.ok(!cdcValido(CDC.slice(0, 43) + '7'));
  assert.ok(!cdcValido(CDC.slice(1)));
});

test('factura en guaraníes', () => {
  const d = leerDE(de());
  assert.equal(d.timbrado, '12345678');
  assert.equal(d.numero, '302-001-0183985');
  assert.equal(d.fecha, '2026-11-01');
  assert.deepEqual(d.emisor, { ruc: '80022877-4', nombre: 'PROVEEDOR & CIA' });
  assert.deepEqual([d.gravada10, d.gravada5, d.exenta, d.total], [110000, 21000, 10000, 141000]);
  assert.equal(d.condicion, 'credito');
  assert.equal(d.concepto, 'Item uno, Item dos');
  assert.deepEqual(d.avisos, []);
});

test('gravado parcial: lo no gravado pasa a exenta', () => {
  const d = leerDE(de({ tot: '<dSub10>110000</dSub10><dTotOpe>110000</dTotOpe><dBaseGrav10>50000</dBaseGrav10><dIVA10>5000</dIVA10><dTotIVA>5000</dTotIVA>' }));
  assert.deepEqual([d.gravada10, d.exenta, d.total], [55000, 55000, 110000]);
});

test('moneda extranjera conserva los centavos', () => {
  const d = leerDE(de({ ope: '<cMoneOpe>USD</cMoneOpe><dTiCam>7300</dTiCam>', tot: '<dSub10>110.55</dSub10><dTotOpe>110.55</dTotOpe><dBaseGrav10>100.5</dBaseGrav10><dIVA10>10.05</dIVA10>' }));
  assert.deepEqual([d.moneda, d.cambio, d.gravada10, d.exenta], ['USD', 7300, 110.55, 0]);
});

test('nota de crédito con factura asociada', () => {
  const d = leerDE(de({ cdc: armarCDC('05'), tipo: 5, asoc: `<gCamDEAsoc><dCdCDERef>${CDC}</dCdCDERef></gCamDEAsoc>` }));
  assert.equal(d.tipoDoc, 'nota-credito');
  assert.equal(d.asociado, '302-001-0183985');
});

test('rechaza XML roto, ajeno a SIFEN o adulterado', () => {
  assert.throws(() => leerDE('<a>'), /XML válido/);
  assert.throws(() => leerDE('<a/>'), /no es una factura/);
  assert.throws(() => leerDE(de().replace('0183985</dNumDoc>', '0183986</dNumDoc>')), /no coinciden/);
  assert.throws(() => leerDE('<!DOCTYPE a [<!ENTITY x SYSTEM "file:///etc/passwd">]><a>&x;</a>'), /XML válido/);
});

test('respuesta SOAP: contenido anidado, escapado, cancelado y códigos', () => {
  const sinDecl = de().replace(/<\?xml.*?\?>\s*/, '');
  assert.equal(leerRespuesta(soap('0422', `<rContDe>${sinDecl}</rContDe>`)).datos.cdc, CDC);
  assert.equal(leerRespuesta(soap('0422', escapar(`${de()}<dProtAut>1</dProtAut>`))).datos.emisor.nombre, 'PROVEEDOR & CIA');
  assert.equal(leerRespuesta(soap('0422', escapar(de()))).cancelado, false);
  assert.equal(leerRespuesta(soap('0422', `${sinDecl}<xContEv><rGeVeCan/></xContEv>`)).cancelado, true);
  assert.throws(() => leerRespuesta(soap('0420')), (e) => e.status === 404);
  assert.throws(() => leerRespuesta(soap('0421')), (e) => e.status === 403);
  assert.throws(() => leerRespuesta(soap('0160')), (e) => e.status === 502);
});

test('sin certificado avisa que falta configurar; uno inválido no rompe', async () => {
  assert.equal(configSifen({}), null);
  await assert.rejects(consultarCDC(CDC, null), (e) => e.codigo === 'SIN_CERTIFICADO');
  await assert.rejects(consultarCDC(CDC, { url: 'https://localhost:1', pfx: Buffer.from('no es un pfx'), passphrase: 'x' }), (e) => e.codigo === 'CERTIFICADO');
});

test('rutas: sólo entrega facturas del contribuyente', async (t) => {
  const clientes = { c1: { ruc: '80012345-0' }, prov: { ruc: '80022877-4' }, otro: { ruc: '1234567-9' } };
  let consultas = 0;
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    let id;
    const q = { select: () => q, eq: (k, v) => { if (k === 'id') id = v; return q; }, maybeSingle: async () => ({ data: clientes[id] ? { data: clientes[id] } : null, error: null }) };
    req.user = { id: 'u1' };
    req.supabase = { from: () => q };
    next();
  });
  app.use('/', crearRutasSifen(async () => { consultas++; return { ...leerDE(de()), cancelado: false }; }));
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, r));
  t.after(() => srv.close());
  const post = async (ruta, body) => {
    const r = await fetch(`http://127.0.0.1:${srv.address().port}${ruta}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, ...(await r.json()) };
  };
  assert.equal((await post('/consultar', { cdc: CDC, clienteId: 'c1', lado: 'compra' })).data.origen, 'sifen');
  assert.equal((await post('/consultar', { cdc: CDC, clienteId: 'prov', lado: 'venta' })).status, 200);
  assert.equal((await post('/consultar', { cdc: CDC, clienteId: 'otro', lado: 'compra' })).codigo, 'AJENA');
  const antes = consultas;
  assert.equal((await post('/consultar', { cdc: CDC, clienteId: 'c1', lado: 'venta' })).codigo, 'AJENA');
  assert.equal(consultas, antes);
  assert.equal((await post('/consultar', { cdc: CDC, clienteId: 'nadie', lado: 'compra' })).status, 404);
  assert.equal((await post('/consultar', { cdc: '123', clienteId: 'c1', lado: 'compra' })).status, 400);
  assert.equal((await post('/leer-xml', { xml: de(), clienteId: 'c1', lado: 'compra' })).data.total, 141000);
  assert.equal((await post('/leer-xml', { xml: de({ recRuc: '' }), clienteId: 'c1', lado: 'compra' })).codigo, 'AJENA');
  let ultimo;
  for (let i = 0; i < 30; i++) ultimo = await post('/leer-xml', { xml: de(), clienteId: 'c1', lado: 'compra' });
  assert.equal(ultimo.status, 429);
});

test('ítems de la factura con cantidad, precio y tasa', () => {
  const xml = de().replace('<gCamItem><dDesProSer>Item uno</dDesProSer></gCamItem>',
    '<gCamItem><dDesProSer>Nafta 95</dDesProSer><dCantProSer>20</dCantProSer><gValorItem><dPUniProSer>7500</dPUniProSer><gValorRestaItem><dTotOpeItem>150000</dTotOpeItem></gValorRestaItem></gValorItem><gCamIVA><dTasaIVA>10</dTasaIVA></gCamIVA></gCamItem>');
  const d = leerDE(xml);
  assert.deepEqual(d.items[0], { descripcion: 'Nafta 95', cantidad: 20, unitario: 7500, total: 150000, tasa: 10 });
  assert.equal(d.items[1].descripcion, 'Item dos');
});

test('rutas: consulta por lote, con errores por CDC y corte sin certificado', async (t) => {
  const clientes = { c1: { ruc: '80012345-0' }, otro: { ruc: '1234567-9' } };
  const otroCdc = ((s) => s + dv11(s))(CDC.slice(0, 42) + (CDC[42] === '9' ? '8' : '9'));
  let modo = 'ok';
  const app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    let id;
    const q = { select: () => q, eq: (k, v) => { if (k === 'id') id = v; return q; }, maybeSingle: async () => ({ data: clientes[id] ? { data: clientes[id] } : null, error: null }) };
    req.user = { id: `u-${modo}` };
    req.supabase = { from: () => q };
    next();
  });
  app.use('/', crearRutasSifen(async (cdc) => {
    if (modo === 'sin') { const { ErrorSifen } = await import('./xml-de.js'); throw new ErrorSifen('falta', 503, 'SIN_CERTIFICADO'); }
    if (cdc === otroCdc) { const { ErrorSifen } = await import('./xml-de.js'); throw new ErrorSifen('no está', 404, '0420'); }
    return { ...leerDE(de()), cancelado: false };
  }));
  const srv = http.createServer(app);
  await new Promise((r) => srv.listen(0, r));
  t.after(() => srv.close());
  const post = async (body) => {
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/consultar-lote`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return { status: r.status, ...(await r.json()) };
  };
  const r = await post({ cdcs: [CDC, otroCdc, '123', CDC], clienteId: 'c1' });
  assert.equal(r.data.resultados.length, 3);
  assert.equal(r.data.resultados[0].data.items.length, 2);
  assert.equal(r.data.resultados[1].error.codigo, '0420');
  assert.equal(r.data.resultados[2].error.codigo, 'CDC');
  const ajena = await post({ cdcs: [CDC], clienteId: 'otro' });
  assert.equal(ajena.data.resultados[0].error.codigo, 'AJENA');
  assert.equal(ajena.data.resultados[0].data, undefined);
  assert.equal((await post({ cdcs: Array(21).fill(0).map((_, i) => String(i)), clienteId: 'c1' })).codigo, 'LOTE');
  modo = 'sin';
  const sin = await post({ cdcs: [CDC, otroCdc], clienteId: 'c1' });
  assert.ok(sin.data.resultados.every((x) => x.error.codigo === 'SIN_CERTIFICADO'));
});
