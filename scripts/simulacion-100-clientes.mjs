// Simulación de carga de Quadra: 120 contribuyentes en un estudio + 110 cuentas independientes.
// Ejecutar: npx esbuild scripts/simulacion-100-clientes.mjs --bundle --platform=node --format=esm --outfile=%TEMP%/sim.mjs && node %TEMP%/sim.mjs
// Usa la lógica contable real de frontend/src/services (empaquetada con esbuild).
import {
  armarDiario, armarMayor, sumas, armarPlan, lineasDe, totalesDe
} from '../frontend/src/services/contabilidad.js'
import { ejerciciosRG49 } from '../frontend/src/services/balances.js'
import { calcularFormulario } from '../frontend/src/services/formularios.js'
import { propuestaCierre } from '../frontend/src/services/asientosAutomaticos.js'
import { liquidar } from '../frontend/src/services/liquidacion.js'
import { liquidacionIVA } from '../frontend/src/services/informes.js'

// ---------- generador determinista ----------
let seed = 20261202
const rnd = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648 }
const ent = (a, b) => Math.floor(a + rnd() * (b - a + 1))
const elegir = (xs) => xs[Math.floor(rnd() * xs.length)]
const pad = (n, w) => String(n).padStart(w, '0')
const t0 = () => performance.now()

const ANIO = 2026
const PERFILES = [
  { id: 'pequeno-irp', peso: 0.40, docsMes: [8, 25], personas: [10, 40], impuestos: ['irp_rsp'] },
  { id: 'pyme-iva-ire', peso: 0.45, docsMes: [50, 140], personas: [40, 150], impuestos: ['iva', 'ire_general'] },
  { id: 'grande', peso: 0.15, docsMes: [250, 450], personas: [150, 400], impuestos: ['iva', 'ire_general'] }
]
const perfilAzar = () => { const r = rnd(); let a = 0; for (const p of PERFILES) { a += p.peso; if (r < a) return p } return PERFILES[0] }

const TIPOS_GEN = [['compra', 0.45], ['venta', 0.35], ['nc-compra', 0.03], ['nc-venta', 0.03], ['recibo-cobro', 0.06], ['recibo-pago', 0.05], ['ret-recibida', 0.02], ['asiento', 0.01]]
const tipoAzar = () => { const r = rnd(); let a = 0; for (const [t, p] of TIPOS_GEN) { a += p; if (r < a) return t } return 'compra' }

const mkDoc = (clienteId, mes, personas, i) => {
  const tipo = tipoAzar()
  const fecha = `${ANIO}-${pad(mes, 2)}-${pad(ent(1, 28), 2)}`
  const p = elegir(personas)
  const base = {
    id: `${Date.now()}-${clienteId}-${mes}-${i}-${Math.floor(rnd() * 1e6)}`,
    clienteId, tipo, fecha, creadoEn: `${fecha}T10:${pad(ent(0, 59), 2)}:00.000Z`,
    creadoPor: 'funcionario@estudio.com.py', creadoPorNombre: 'Funcionario Estudio',
    personaRuc: p.ruc, personaNombre: p.nombre, moneda: 'PYG', cambio: 1,
    numero: `001-001-${pad(ent(1, 9999999), 7)}`, timbrado: String(ent(10000000, 19999999)),
    condicion: elegir(['contado', 'credito']), gasto: 'directo', cdc: ''
  }
  if (tipo === 'asiento') {
    const m = ent(100000, 50000000)
    return { ...base, concepto: 'Asiento manual de ajuste', lineas: [{ cuenta: '5.1.01.02', debe: m, haber: 0 }, { cuenta: '1.1.01.01', debe: 0, haber: m }] }
  }
  if (tipo.startsWith('recibo') || tipo === 'ret-recibida') return { ...base, monto: ent(50000, 30000000), montoRenta: tipo === 'ret-recibida' ? ent(0, 200000) : 0 }
  const g10 = rnd() < 0.85 ? ent(10000, 80000000) : 0
  const g5 = rnd() < 0.15 ? ent(10000, 5000000) : 0
  const ex = rnd() < 0.2 ? ent(10000, 3000000) : 0
  return { ...base, gravada10: g10, gravada5: g5, exenta: ex, montosOrig: null, observacion: rnd() < 0.2 ? 'Pago con transferencia, ver extracto' : '' }
}

// ---------- 1. estudio grande: 120 contribuyentes ----------
const N_CLIENTES = 120
const clientes = []
const comprobantes = []
const personas = []
const auditoria = []
for (let c = 1; c <= N_CLIENTES; c++) {
  const perfil = perfilAzar()
  const clienteId = String(1700000000000 + c)
  clientes.push({ id: clienteId, clienteId, razon: `Contribuyente ${c} S.A.`, ruc: `${80000000 + c}-${c % 10}`, impuestos: perfil.impuestos, perfil: perfil.id })
  const pers = Array.from({ length: ent(...perfil.personas) }, (_, k) => ({ ruc: `${ent(1000000, 9999999)}-${k % 10}`, nombre: `Proveedor/Cliente ${k} de ${c}` }))
  pers.forEach((p) => personas.push({ id: `${clienteId}-${p.ruc}`, ...p, cuentas: {} }))
  for (let mes = 1; mes <= 11; mes++) {
    const n = ent(...perfil.docsMes)
    for (let i = 0; i < n; i++) {
      const d = mkDoc(clienteId, mes, pers, i)
      comprobantes.push(d)
      auditoria.push({ id: `a-${d.id}`, clienteId, accion: 'alta', coleccion: 'comprobante', docId: d.id, ref: `Factura · ${d.numero} · ${d.personaNombre}`, cambios: [], fecha: d.creadoEn, usuario: d.creadoPor })
      if (rnd() < 0.2) auditoria.push({ id: `m-${d.id}`, clienteId, accion: 'modificacion', coleccion: 'comprobante', docId: d.id, ref: 'Factura', cambios: [{ campo: 'gravada10', antes: '1.000.000', despues: '1.100.000' }], fecha: d.creadoEn, usuario: d.creadoPor })
    }
  }
}

const bytes = (x) => JSON.stringify(x).length
const resumenVolumen = {
  clientes: clientes.length,
  comprobantes: comprobantes.length,
  auditoria: auditoria.length,
  personas: personas.length,
  bytesComprobantes: bytes(comprobantes),
  bytesAuditoria: bytes(auditoria),
  bytesPersonas: bytes(personas),
  promedioBytesComprobante: Math.round(bytes(comprobantes) / comprobantes.length),
  porPerfil: Object.fromEntries(PERFILES.map((p) => [p.id, clientes.filter((c) => c.perfil === p.id).length]))
}

// límites conocidos
const MAX_ROWS = 1000 // PostgREST de Supabase, por defecto
const LOCALSTORAGE_CHARS = 5 * 1024 * 1024 // ~5 M caracteres por origen (Chrome/Edge)

// en qué mes del año el estudio pasa las 1000 filas y los 5 MB
const porMes = Array.from({ length: 11 }, (_, i) => comprobantes.filter((d) => Number(d.fecha.slice(5, 7)) <= i + 1))
const mesCruce1000 = porMes.findIndex((l) => l.length > MAX_ROWS) + 1
const mesCruceLS = porMes.findIndex((l) => bytes(l) + bytes(auditoria.filter((a) => Number(a.fecha.slice(5, 7)) <= porMes.indexOf(l) + 1)) > LOCALSTORAGE_CHARS) + 1

// qué ve el usuario después de recargar: los primeros 1000 por created_at → falta lo más nuevo
const ordenados = comprobantes.slice().sort((a, b) => a.creadoEn.localeCompare(b.creadoEn))
const visibles = ordenados.slice(0, MAX_ROWS)
const invisibles = comprobantes.length - visibles.length
const clientesSinNada = clientes.filter((c) => !visibles.some((d) => d.clienteId === c.clienteId)).length
const ultimaFechaVisible = visibles.at(-1)?.fecha

// costo de la sincronización (useCloudCollection.sync): JSON.stringify de toda la colección en cada cambio
const tSync = t0()
const remote = new Map(comprobantes.map((d) => [d.id, JSON.stringify(d)]))
for (let k = 0; k < 5; k++) { for (const d of comprobantes) { const j = JSON.stringify(d); if (remote.get(d.id) !== j) remote.set(d.id, j) } }
const msSyncPorCambio = (performance.now() - tSync) / 5
const tFiltro = t0()
for (let k = 0; k < 20; k++) comprobantes.filter((x) => String(x.clienteId) === clientes[k].clienteId)
const msFiltroPorRender = (performance.now() - tFiltro) / 20
const tParse = t0(); JSON.parse(JSON.stringify(comprobantes)); const msParseCache = performance.now() - tParse

// ---------- 2. contabilidad de cada contribuyente ----------
const plan = armarPlan([])
const errores = []
const desbalances = []
const tiempos = []
const porCliente = new Map()
comprobantes.forEach((d) => { if (!porCliente.has(d.clienteId)) porCliente.set(d.clienteId, []); porCliente.get(d.clienteId).push(d) })

for (const cl of clientes) {
  const docs = porCliente.get(cl.clienteId) || []
  const ini = t0()
  try {
    const diario = armarDiario(docs, ANIO)
    diario.forEach((as) => { const s = sumas(as.lineas); if (s.debe !== s.haber) desbalances.push({ cliente: cl.razon, doc: as.doc.tipo, debe: s.debe, haber: s.haber }) })
    const mayor = armarMayor(diario)
    let debe = 0, haber = 0
    mayor.forEach((c) => { debe += c.debe; haber += c.haber })
    if (debe !== haber) desbalances.push({ cliente: cl.razon, doc: 'MAYOR', debe, haber })
    const { ejercicios } = ejerciciosRG49(docs, plan, [ANIO])
    const tot = ejercicios[0].tot
    const activo = tot.get('01') || 0, pasivo = tot.get('02') || 0, pn = tot.get('03') || 0
    if (Math.abs(activo - pasivo - pn) > 1) desbalances.push({ cliente: cl.razon, doc: 'BALANCE RG49', debe: activo, haber: pasivo + pn })
    const cierre = propuestaCierre(docs, ANIO)
    ;[['refundicion', cierre.refundicion], ['cierre', cierre.cierre], ['reapertura', cierre.reapertura]].forEach(([n, ls]) => {
      const s = sumas(ls); if (s.debe !== s.haber) desbalances.push({ cliente: cl.razon, doc: `CIERRE ${n}`, debe: s.debe, haber: s.haber })
    })
    const conIva = cl.impuestos.includes('iva')
    for (let mes = 1; mes <= 11; mes++) {
      const datos = { docs, ejercicio: ANIO, mes: pad(mes, 2), conIva, impuestos: cl.impuestos, ruc: cl.ruc.split('-')[0], manual: {}, manual120: {}, plan }
      if (conIva) {
        const f = calcularFormulario('ct-form-120', datos)
        if (!f || Object.values(f).some((v) => typeof v === 'number' && !Number.isFinite(v))) errores.push({ cliente: cl.razon, donde: `Form 120 ${mes}`, error: 'valor no numérico (NaN/Infinity)' })
      }
    }
    const anual = { docs, ejercicio: ANIO, mes: '12', conIva, impuestos: cl.impuestos, ruc: cl.ruc.split('-')[0], manual: {}, manual120: {}, plan }
    const fa = calcularFormulario(cl.impuestos.includes('irp_rsp') ? 'ct-form-515' : 'ct-form-500', anual)
    if (!fa || Object.values(fa).some((v) => typeof v === 'number' && !Number.isFinite(v))) errores.push({ cliente: cl.razon, donde: 'Formulario anual', error: 'valor no numérico' })
    if (conIva) liquidacionIVA(docs, ANIO)
  } catch (e) {
    errores.push({ cliente: cl.razon, donde: 'procesamiento contable', error: String(e?.message || e) })
  }
  tiempos.push({ cliente: cl.razon, perfil: cl.perfil, docs: docs.length, ms: performance.now() - ini })
}
tiempos.sort((a, b) => b.ms - a.ms)

// ---------- 3. casos borde (lo que un usuario real puede llegar a guardar) ----------
const borde = [
  ['fecha vacía', { tipo: 'compra', gravada10: 1100000 }],
  ['monto como texto con puntos', { tipo: 'venta', fecha: '2026-03-01', gravada10: '1.100.000' }],
  ['tipo desconocido', { tipo: 'autofactura', fecha: '2026-03-01', gravada10: 500000 }],
  ['asiento manual descuadrado', { tipo: 'asiento', fecha: '2026-03-01', lineas: [{ cuenta: '1.1.01.01', debe: 1000, haber: 0 }, { cuenta: '4.1.01.01', debe: 0, haber: 900 }] }],
  ['imputaciones que no suman el neto', { tipo: 'compra', fecha: '2026-03-01', gravada10: 1100000, imputaciones: [{ cuenta: '5.1.01.02', monto: 600000 }, { cuenta: '5.3.01.01', monto: 300000 }] }],
  ['monto enorme (> 9 mil billones)', { tipo: 'venta', fecha: '2026-03-01', gravada10: 9.9e15 }],
  ['fecha en formato dd/mm/aaaa', { tipo: 'compra', fecha: '01/03/2026', gravada10: 1100000 }],
  ['lineas null en asiento', { tipo: 'asiento', fecha: '2026-03-01', lineas: null }],
  ['cuenta inexistente en asiento', { tipo: 'asiento', fecha: '2026-03-01', lineas: [{ cuenta: '9.9.99', debe: 1000, haber: 0 }, { cuenta: '1.1.01.01', debe: 0, haber: 1000 }] }]
]
const resultadosBorde = borde.map(([caso, d]) => {
  try {
    const doc = { id: caso, clienteId: 'x', ...d }
    const ls = lineasDe(doc)
    const s = sumas(ls)
    const enDiario = armarDiario([doc], ANIO).length
    let rg49 = 'ok'
    try { ejerciciosRG49([doc], plan, [ANIO]) } catch (e) { rg49 = `ERROR: ${e.message}` }
    return { caso, lineas: ls.length, debe: s.debe, haber: s.haber, cuadra: s.debe === s.haber, entraAlDiario2026: enDiario > 0, rg49 }
  } catch (e) { return { caso, error: String(e.message) } }
})

// ---------- 4. liquidaciones salariales: 120 empleados al azar ----------
const MODS = ['despido-injustificado', 'renuncia', 'retiro-justificado', 'despido-justificado', 'fallecimiento', 'mutuo-acuerdo']
const liqErrores = []
for (let i = 0; i < 120; i++) {
  const ingreso = `${ent(1995, 2026)}-${pad(ent(1, 12), 2)}-${pad(ent(1, 28), 2)}`
  const f = { salarioMensual: elegir([2899048, 3500000, 8000000, 0, '']), fechaIngreso: ingreso, fechaEgreso: `2026-${pad(ent(1, 11), 2)}-${pad(ent(1, 28), 2)}`, modalidad: elegir(MODS), diasPendientes: ent(0, 30), horasExtras: ent(0, 20), hijos: ent(0, 4) }
  try {
    const r = liquidar(f)
    const malos = JSON.stringify(r, (k, v) => (typeof v === 'number' && !Number.isFinite(v) ? '__NAN__' : v)).includes('__NAN__')
    if (malos) liqErrores.push({ caso: f, error: 'NaN/Infinity en el resultado' })
  } catch (e) { liqErrores.push({ caso: f, error: e.message }) }
}

// ---------- 5. dos funcionarios a la vez (modelo fiel de useCloudCollection.sync) ----------
const db = new Map() // id → json
const sesion = () => ({ list: [], remote: new Map() })
const cargar = (s) => { s.list = [...db.values()].map((j) => JSON.parse(j)); s.remote = new Map([...db].map(([k, v]) => [k, v])) }
const sincronizar = (s) => {
  const seen = new Set()
  for (const it of s.list) { seen.add(it.id); const j = JSON.stringify(it); if (s.remote.get(it.id) !== j) { db.set(it.id, j); s.remote.set(it.id, j) } }
  for (const id of [...s.remote.keys()]) if (!seen.has(id)) { db.delete(id); s.remote.delete(id) }
}
db.set('F1', JSON.stringify({ id: 'F1', gravada10: 1100000, cuenta: '5.1.01.02', obs: '' }))
db.set('F2', JSON.stringify({ id: 'F2', gravada10: 2200000 }))
const ana = sesion(), beto = sesion(); cargar(ana); cargar(beto)
ana.list = ana.list.map((x) => (x.id === 'F1' ? { ...x, gravada10: 1650000 } : x)); sincronizar(ana) // Ana corrige el monto
beto.list = beto.list.map((x) => (x.id === 'F1' ? { ...x, cuenta: '5.3.01.01' } : x)); sincronizar(beto) // Beto cambia la cuenta
const f1 = JSON.parse(db.get('F1'))
const conflictoEdicion = { montoFinal: f1.gravada10, cuentaFinal: f1.cuenta, perdioCambioDeAna: f1.gravada10 !== 1650000 }
ana.list = ana.list.filter((x) => x.id !== 'F2'); sincronizar(ana) // Ana borra F2
beto.list = beto.list.map((x) => (x.id === 'F2' ? { ...x, obs: 'revisado' } : x)); sincronizar(beto) // Beto, sin recargar, la edita
const conflictoBorrado = { f2Resucito: db.has('F2') }

// ---------- 6. 110 cuentas independientes abriendo Quadra a la vez ----------
// cada sesión dispara: getSession + rpc espacio_id + 1 select por colección montada
const COLECCIONES_AL_ENTRAR = { dashboard: ['cliente', 'tarea', 'meta', 'timbrado', 'favorito'], contable: ['auditoria', 'comprobante', 'cuenta', 'activo', 'timbrado', 'dependiente', 'formulario', 'persona', 'cliente'] }
const pedidosPorSesion = 2 + COLECCIONES_AL_ENTRAR.dashboard.length + COLECCIONES_AL_ENTRAR.contable.length
const ESPACIO_ID_POR_COLECCION = true // espacioId() cachea, pero cada hook la pide en paralelo al montar

const informe = {
  fecha: new Date().toISOString(),
  volumen: resumenVolumen,
  limites: { MAX_ROWS, LOCALSTORAGE_CHARS },
  cruce: { mesEnQueSuperan1000Comprobantes: mesCruce1000, mesEnQueLaCopiaLocalSupera5MB: mesCruceLS || 'no en 2026' },
  truncamiento: { comprobantesQueNoSeVen: invisibles, porcentaje: +(invisibles / comprobantes.length * 100).toFixed(1), clientesQueAparecenVacios: clientesSinNada, ultimaFechaVisible },
  rendimientoNavegador: { msSyncPorCambio: +msSyncPorCambio.toFixed(1), msFiltroPorRender: +msFiltroPorRender.toFixed(2), msParseCacheAlEntrar: +msParseCache.toFixed(1) },
  contabilidad: { contribuyentes: clientes.length, errores, desbalances: desbalances.slice(0, 20), totalDesbalances: desbalances.length, masLentos: tiempos.slice(0, 5).map((t) => ({ ...t, ms: +t.ms.toFixed(0) })), msTotal: +tiempos.reduce((s, t) => s + t.ms, 0).toFixed(0) },
  casosBorde: resultadosBorde,
  liquidaciones: { casos: 120, errores: liqErrores.slice(0, 10), totalErrores: liqErrores.length },
  concurrencia: { conflictoEdicion, conflictoBorrado },
  cargaServidor: { sesionesSimultaneas: 110, pedidosPorSesion, pedidosTotalesAlAbrir: 110 * pedidosPorSesion, espacioIdPorColeccion: ESPACIO_ID_POR_COLECCION }
}
console.log(JSON.stringify(informe, null, 2))
