/**
 * QUADRA · Cuenta contable de cada persona
 * Qué cuenta usa cada RUC: la que asignó el usuario en Personas o, si no asignó
 * ninguna, la del catálogo de proveedores conocidos (RUC tomados del padrón de la DNIT).
 */
const SERVICIOS = '5.3.01.06' // Energía eléctrica, agua y teléfono
const COMBUSTIBLE = '5.3.01.08'
const SEGUROS = '5.3.01.10'
const IMPUESTOS = '5.3.01.12'
const BANCOS = '5.4.01.02'
const FLETES = '5.2.01.03'
const APORTE_IPS = '5.3.01.02'

const CATALOGO = {
  // ANDE, ESSAP, COPACO, Tigo (Telecel), Personal (Núcleo), Claro (AMX), Vox (Hola Paraguay)
  [SERVICIOS]: '80009735 80024191 80023541 80000519 80017437 80030572 80018154',
  // Petropar, Copetrol, Puma Energy, Monte Alegre, Axion, Enex, Gas Corona, Integral Trading, Corporación Petrolera, Petrolera Guaraní, Petrobras
  [COMBUSTIBLE]: '80002675 80007760 80027277 80023892 80027116 80040223 80030609 80024346 80010481 80005745 80035840',
  // compañías de seguros
  [SEGUROS]: '80001785 80025781 80002091 80028529 80021999 80004518 80000859 80002434 80002799 80021607 80006416 80001856 80003796 80088694 80091751 80020935 80019838 80022314 80003637 80015075 80022376 80007979 80025239 80003140 80074196 80002760 80052862 80019355 80003957 80000241 80010491 80004049 80002373',
  // bancos, financieras y procesadoras de tarjetas
  [BANCOS]: '80024928 80009515 80019270 80002301 80001625 80022570 80044227 80002201 80000856 80070946 80016889 80034461 80026157 80002283 80005915 80001906 80081330 80026277 80013884 80017307',
  // DNIT y Ministerio de Economía y Finanzas (las municipalidades van por nombre)
  [IMPUESTOS]: '80137559 80024627',
  [FLETES]: '80004866 80002577', // DHL, Nuestra Señora de la Asunción
  [APORTE_IPS]: '80002269' // Instituto de Previsión Social
}

const POR_RUC = new Map(Object.entries(CATALOGO).flatMap(([cuenta, rucs]) => rucs.split(' ').map((r) => [r, cuenta])))

/** cuenta de compras sugerida para un RUC conocido, o '' */
export const cuentaSugerida = (ruc, nombre = '') => {
  const base = String(ruc || '').split('-')[0]
  if (POR_RUC.has(base)) return POR_RUC.get(base)
  return /^80[01]\d{5}$/.test(base) && /^municipalidad de /i.test(String(nombre || '').trim()) ? IMPUESTOS : ''
}

/**
 * Cuenta que el usuario asignó a la persona ('' si ninguna). `lado`: 'compra' | 'venta'.
 * Las cuentas base se comparten entre los contribuyentes; las propias valen solo en el suyo.
 */
export const cuentaAsignada = (persona, lado, clienteId) =>
  persona?.cuentasPor?.[clienteId]?.[lado] || persona?.cuentas?.[lado] || ''

/** la cuenta que corresponde y de dónde sale: { cuenta, origen: 'asignada' | 'sugerida' | '' } */
export const cuentaDePersona = (persona, ruc, lado, clienteId, existe = () => true, nombre = '') => {
  const propia = cuentaAsignada(persona, lado, clienteId)
  if (propia && existe(propia)) return { cuenta: propia, origen: 'asignada' }
  const sug = lado === 'compra' ? cuentaSugerida(ruc || persona?.ruc, persona?.nombre || nombre) : ''
  return sug && existe(sug) ? { cuenta: sug, origen: 'sugerida' } : { cuenta: '', origen: '' }
}

/** la persona con las cuentas elegidas, guardadas donde corresponde */
export const conCuentas = (persona, elegidas, clienteId, esBase) => {
  const cuentas = { ...persona.cuentas }
  const propias = { ...persona.cuentasPor?.[clienteId] }
  ;['compra', 'venta'].forEach((lado) => {
    const c = elegidas[lado] || ''
    delete propias[lado]
    if (c && !esBase(c)) propias[lado] = c
    else if (c) cuentas[lado] = c
    else delete cuentas[lado]
  })
  return { ...persona, cuentas, cuentasPor: { ...persona.cuentasPor, [clienteId]: propias } }
}
