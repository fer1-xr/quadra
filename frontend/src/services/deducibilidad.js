/**
 * QUADRA · ¿el gasto es deducible? Clasificación orientativa de una compra por el concepto
 * de sus ítems (o, sin ítems, por el nombre del proveedor), para el IRE y el IRP.
 *
 * Veredictos:
 *   deducible     el concepto es deducible para ese impuesto
 *   condicional   es deducible solo si se cumple lo que dice el motivo (afectación, tope…)
 *   no-deducible  no se deduce
 *   revisar       Quadra no reconoce el concepto: lo decide el contador
 *   no-aplica     el impuesto no deduce gastos (IRE RESIMPLE)
 *
 * Es una ayuda para revisar, no un dictamen: el contador puede cambiar cada veredicto.
 * Normas: Ley 6380/2019, arts. 15 y 16 (IRE) y 70 y 71 (IRP-RSP).
 */
import { conceptoPorId } from './irp.js'

export const VEREDICTOS = {
  deducible: { label: 'Deducible', orden: 1 },
  condicional: { label: 'Con condición', orden: 2 },
  revisar: { label: 'Revisar', orden: 3 },
  'no-deducible': { label: 'No deducible', orden: 4 },
  'no-aplica': { label: 'No aplica', orden: 5 }
}

const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase()

/**
 * Conceptos reconocidos. `ire` e `irp`: [veredicto, motivo]; `irpConcepto`: id de EGRESOS (irp.js)
 * con su casilla del Formulario 515. El orden importa: gana la primera regla que coincide.
 */
export const CONCEPTOS = [
  {
    id: 'multas', label: 'Multas y recargos',
    re: /\bMULTA|RECARGO POR MORA|INTERES(ES)? MORATORIO|SANCION/,
    ire: ['no-deducible', 'Las multas y sanciones no son deducibles (Ley 6380, art. 16).'],
    irp: ['no-deducible', 'Las multas y sanciones no son deducibles.']
  },
  {
    id: 'azar', label: 'Juegos de azar',
    re: /LOTERIA|TOMBOLA|QUINIELA|APUESTA|CASINO|BINGO|TELETOTO|RASPADITA/,
    ire: ['no-deducible', 'Los juegos de azar no son gastos de la actividad.'],
    irp: ['no-deducible', 'Los juegos de azar no son gastos deducibles.']
  },
  {
    id: 'inversion', label: 'Acciones y colocaciones',
    re: /\bACCION(ES)?\b|CUOTA ?PARTE|PLAZO FIJO|\bCDA\b|BONO(S)? (DEL TESORO|CORPORATIVO)|FONDO MUTUO/,
    ire: ['no-deducible', 'Una inversión no es gasto: va al activo.'],
    irp: ['no-deducible', 'Acciones y colocaciones se registran pero no se deducen.'], irpConcepto: 'ACCIONES'
  },
  {
    id: 'alcohol', label: 'Bebidas alcohólicas y tabaco',
    re: /CERVEZA|WHISK|VODKA|\bVINO\b|VINOS|\bCAÑA\b|\bCANA\b|FERNET|\bRON\b|TEQUILA|\bGIN\b|ESPUMANTE|CHAMPAGNE|SIDRA|CIGARR|TABACO|\bPILSEN\b|\bMUNICH\b|BRAHMA|HEINEKEN|CORONA EXTRA|STELLA ARTOIS/,
    ire: ['condicional', 'Solo como gasto de representación con clientes, dentro del tope; si es consumo del dueño no se deduce (art. 16).'],
    irp: ['condicional', 'Es consumo personal: verificá el criterio del estudio antes de deducirlo.'], irpConcepto: 'GPERS'
  },
  {
    id: 'salud', label: 'Salud',
    re: /FARMACIA|MEDICAMENT|REMEDIO|COMPRIMIDO|CAPSULA|JARABE|AMPOLLA|\bMG\b|CONSULTA MEDICA|HONORARIOS? MEDIC|ODONTOLOG|DENTAL|LABORATORIO|ANALISIS CLINIC|ECOGRAF|RADIOGRAF|TOMOGRAF|SANATORIO|CLINICA|HOSPITAL|INTERNACION|CIRUGIA|OPTICA|LENTES|ANTEOJO|SEGURO MEDICO|MEDICINA PREPAGA|PLAN DE SALUD|KINESIOLOG|FISIOTERAP|PSICOLOG/,
    ire: ['condicional', 'Solo si es un beneficio para el personal (con carácter general); la salud del dueño no es gasto de la empresa.'],
    irp: ['deducible', 'Salud del contribuyente y familiares a cargo (casilla 16).'], irpConcepto: 'SALUD'
  },
  {
    id: 'educacion', label: 'Educación y capacitación',
    re: /COLEGIO|ESCUELA|MATRICULA|CUOTA ESCOLAR|UNIVERSIDAD|FACULTAD|POSGRADO|MAESTRIA|DIPLOMADO|CURSO|CAPACITACION|SEMINARIO|TALLER DE|CONGRESO|UTILES ESCOLARES|LIBRO(S)?\b|INSTITUTO|ACADEMIA|GUARDERIA/,
    ire: ['condicional', 'Deducible si es capacitación del personal o del dueño para la actividad.'],
    irp: ['deducible', 'Educación del contribuyente y familiares a cargo (casilla 16).'], irpConcepto: 'EDU-P'
  },
  {
    id: 'donacion', label: 'Donaciones, aportes y cuotas',
    re: /DONACION|DIEZMO|OFRENDA|APORTE (VOLUNTARIO|SOLIDARIO)|CUOTA SOCIAL|CUOTA DE SOCIO|MEMBRESIA|ASOCIACION|COLEGIO DE|GREMIO/,
    ire: ['condicional', 'Las donaciones se deducen con tope y solo a entidades habilitadas; las cuotas gremiales, si son de la actividad.'],
    irp: ['condicional', 'Deducible hasta el 5 % de los ingresos gravados del año (casilla 21).'], irpConcepto: 'DONAC'
  },
  {
    id: 'vehiculo-compra', label: 'Compra de vehículo',
    re: /AUTOMOVIL|AUTOMOTOR|CAMIONETA|VEHICULO 0 ?KM|\b0 ?KM\b|MOTOCICLETA NUEVA|CHASIS/,
    ire: ['condicional', 'Es un bien del activo fijo: se deduce por depreciación, no como gasto del año.'],
    irp: ['condicional', 'Un autovehículo cada 3 años (casilla 18).'], irpConcepto: 'AUTO'
  },
  {
    id: 'equipos', label: 'Muebles y equipos',
    re: /NOTEBOOK|LAPTOP|COMPUTADOR|\bPC\b|MONITOR|IMPRESORA|CELULAR|SMARTPHONE|IPHONE|TABLET|AIRE ACONDICIONADO|SPLIT|HELADERA|CONGELADOR|LAVARROPA|TELEVISOR|SMART TV|ESCRITORIO|SILLA|MUEBLE|ESTANTE|ARMARIO|HERRAMIENTA|TALADRO|AMOLADORA|GENERADOR/,
    ire: ['condicional', 'Si supera el valor de un bien menor, va al activo fijo y se deduce por depreciación.'],
    irp: ['condicional', 'Deducible: si es para la actividad, casilla 15; si es del hogar, casilla 16.'], irpConcepto: 'MEH'
  },
  {
    id: 'construccion', label: 'Construcción y mejoras',
    re: /CEMENTO|LADRILLO|VARILLA|HIERRO|ARENA|\bCAL\b|CERAMICA|PORCELANATO|AZULEJO|CHAPA|TEJA|MATERIAL(ES)? DE CONSTRUCCION|PINTURA|CANERIA|SANITARIO|MANO DE OBRA|ALBANIL|CONSTRUCCION|REFACCION|REMODELACION/,
    ire: ['condicional', 'Las mejoras de inmuebles de la actividad van al activo; las reparaciones comunes son gasto.'],
    irp: ['condicional', 'Vivienda: construcción, remodelación o refacción (casilla 16); si es de la actividad, casilla 15.'], irpConcepto: 'INM-P'
  },
  {
    id: 'combustible', label: 'Combustible y vehículo',
    re: /NAFTA|DIESEL|GASOIL|GAS OIL|COMBUSTIBLE|\bGNC\b|\bGLP\b|LUBRICANTE|ACEITE (DE )?MOTOR|CUBIERTA|NEUMATICO|BATERIA|REPUESTO|SERVICE\b|MANTENIMIENTO DE VEHICULO|LAVADO DE (AUTO|VEHICULO)|PEAJE|ESTACIONAMIENTO|PARKING|INSPECCION TECNICA|PATENTE|\bTURBO\b|\bTIGRE\b|\bEXTRA\b|ECONAFTA|ECOMAX/,
    ire: ['condicional', 'Deducible si el vehículo está afectado a la actividad y registrado a nombre de la empresa.'],
    irp: ['deducible', 'Gasto personal en el país (casilla 16); si el vehículo es de la actividad, casilla 15.'], irpConcepto: 'GPERS'
  },
  {
    id: 'servicios-basicos', label: 'Servicios básicos y comunicaciones',
    re: /\bANDE\b|ENERGIA ELECTRICA|\bESSAP\b|AGUA POTABLE|INTERNET|FIBRA OPTICA|TELEFON|LINEA (MOVIL|FIJA)|PLAN (POSTPAGO|PREPAGO)|\bTIGO\b|\bCLARO\b|\bPERSONAL\b|\bCOPACO\b|\bVOX\b|TV CABLE|TELEVISION POR CABLE|RECOLECCION DE BASURA/,
    ire: ['condicional', 'Deducible si el servicio es del local o de la línea usada en la actividad.'],
    irp: ['deducible', 'Mantenimiento de la vivienda y hogar (casilla 16).'], irpConcepto: 'GPERS'
  },
  {
    id: 'alquiler', label: 'Alquiler y expensas',
    re: /ALQUILER|ARRENDAMIENTO|EXPENSA|CONDOMINIO|LOCACION/,
    ire: ['condicional', 'Deducible si es el alquiler del local u oficina de la actividad.'],
    irp: ['deducible', 'Alquiler de la vivienda (casilla 16); si es de la actividad, casilla 15.'], irpConcepto: 'GPERS'
  },
  {
    id: 'intereses', label: 'Intereses y préstamos',
    re: /INTERES(ES)?\b|COMISION BANCARIA|GASTOS BANCARIOS|CUOTA DE PRESTAMO|AMORTIZACION|FINANCIACION|MANTENIMIENTO DE CUENTA|TARJETA DE CREDITO/,
    ire: ['condicional', 'Los intereses de préstamos para la actividad se deducen; los pagados a socios o del exterior, con límites.'],
    irp: ['condicional', 'Intereses y recargos de préstamos (casilla 16); el capital solo si el préstamo es anterior a ser contribuyente.'], irpConcepto: 'RECPOS'
  },
  {
    id: 'seguros', label: 'Seguros',
    re: /SEGURO|POLIZA|PRIMA DE/,
    ire: ['condicional', 'Deducible si asegura bienes o personal de la actividad.'],
    irp: ['deducible', 'Gasto personal en el país (casilla 16).'], irpConcepto: 'GPERS'
  },
  {
    id: 'viajes', label: 'Viajes y hospedaje',
    re: /HOTEL|HOSPEDAJE|ALOJAMIENTO|PASAJE|VUELO|AEROLINEA|BOLETO|OMNIBUS|TURISMO|PAQUETE TURISTICO|VIATICO/,
    ire: ['condicional', 'Deducible si el viaje es por la actividad y está documentado (viáticos con rendición).'],
    irp: ['condicional', 'Esparcimiento en el país (casilla 16); en el exterior solo se deducen salud y educación.'], irpConcepto: 'GPERS'
  },
  {
    id: 'esparcimiento', label: 'Esparcimiento',
    re: /CINE|ENTRADA(S)?\b|ESPECTACULO|SHOW|GIMNASIO|\bGYM\b|CLUB|PISCINA|STREAMING|NETFLIX|SPOTIFY|JUGUETE|PELUQUERIA|SALON DE BELLEZA|\bSPA\b|BARBERIA/,
    ire: ['no-deducible', 'Es un gasto personal, no de la actividad (art. 16).'],
    irp: ['deducible', 'Esparcimiento y gastos personales en el país (casilla 16).'], irpConcepto: 'GPERS'
  },
  {
    id: 'vestimenta', label: 'Vestimenta',
    re: /REMERA|CAMISA|PANTALON|VESTIDO|POLLERA|CALZADO|ZAPATO|ZAPATILLA|CHAMPION|SANDALIA|CAMPERA|ABRIGO|ROPA|BLUSA|MEDIA(S)?\b|INDUMENTARIA|JEAN/,
    ire: ['condicional', 'Solo uniformes o ropa de trabajo del personal; la ropa del dueño no se deduce.'],
    irp: ['deducible', 'Vestimenta (casilla 16).'], irpConcepto: 'GPERS'
  },
  {
    id: 'restaurante', label: 'Restaurantes y comidas',
    re: /RESTAURANT|PIZZA|HAMBURGUES|LOMITO|EMPANADA|ALMUERZO|CENA|MENU DEL DIA|DELIVERY|CAFETERIA|\bCAFE\b|\bBAR\b|PARRILLA|ASADO|SUSHI|HELADO/,
    ire: ['condicional', 'Solo como gasto de representación o comida del personal en jornada de trabajo; la del dueño no se deduce.'],
    irp: ['deducible', 'Alimentación (casilla 16).'], irpConcepto: 'GPERS'
  },
  {
    id: 'alimentos', label: 'Alimentos y supermercado',
    re: /SUPERMERCADO|ALMACEN|CARNE|POLLO|LECHE|YOGUR|QUESO|\bPAN\b|GALLETITA|ARROZ|FIDEO|HARINA|AZUCAR|\bACEITE\b|YERBA|CAFE MOLIDO|GASEOSA|COCA COLA|PEPSI|FANTA|SPRITE|GUARANA|AGUA MINERAL|JUGO|FRUTA|VERDURA|HUEVO|EMBUTIDO|MORTADELA|JAMON|GALLETA|CHOCOLATE|MAYONESA|DETERGENTE|JABON|SHAMPOO|PAPEL HIGIENICO|PANAL|LAVANDINA|SUAVIZANTE|DESODORANTE|PASTA DENTAL/,
    ire: ['condicional', 'Consumo del hogar: solo si es insumo de la actividad (por ejemplo, un comercio de comidas) o refrigerio del personal.'],
    irp: ['deducible', 'Alimentación y gastos del hogar (casilla 16).'], irpConcepto: 'GPERS'
  },
  {
    id: 'oficina', label: 'Útiles e insumos de oficina',
    re: /PAPEL|RESMA|TINTA|TONER|CARTUCHO|BOLIGRAFO|LAPIZ|CARPETA|ARTICULOS DE OFICINA|LIBRERIA|SELLO|TALONARIO|IMPRESION|FOTOCOPIA|ENCUADERNA/,
    ire: ['deducible', 'Insumos de oficina para la actividad.'],
    irp: ['deducible', 'Gasto de la actividad (casilla 15).'], irpConcepto: 'GACT'
  },
  {
    id: 'servicios-profesionales', label: 'Servicios profesionales y de la actividad',
    re: /HONORARIO|ASESORIA|CONSULTORIA|SERVICIO(S)? CONTABLE|AUDITORIA|SERVICIO(S)? JURIDIC|ESCRIBANIA|GESTORIA|PUBLICIDAD|MARKETING|DISENO|SOFTWARE|LICENCIA|SUSCRIPCION|HOSTING|DOMINIO|SISTEMA|FLETE|ENVIO|COURIER|TRANSPORTE DE CARGA|VIGILANCIA|SEGURIDAD|LIMPIEZA|FUMIGACION|MANTENIMIENTO|REPARACION|COMISION/,
    ire: ['deducible', 'Servicio vinculado a la actividad.'],
    irp: ['deducible', 'Gasto de la actividad (casilla 15).'], irpConcepto: 'GACT'
  },
  {
    id: 'mercaderias', label: 'Mercaderías e insumos para la venta',
    re: /MERCADERIA|MATERIA PRIMA|INSUMO|REVENTA|AL POR MAYOR/,
    ire: ['deducible', 'Costo de las mercaderías o insumos de la actividad.'],
    irp: ['deducible', 'Gasto de la actividad (casilla 15).'], irpConcepto: 'GACT'
  }
]

// el nombre del proveedor sugiere el concepto cuando no hay ítems (sin consulta a SIFEN)
const POR_PROVEEDOR = [
  [/FARMACIA|SANATORIO|CLINICA|HOSPITAL|LABORATORIO|ODONTO|OPTICA|MEDIC/, 'salud'],
  [/COLEGIO|ESCUELA|UNIVERSIDAD|INSTITUTO|ACADEMIA|FACULTAD|LIBRERIA/, 'educacion'],
  [/ESTACION DE SERVICIO|PETROPAR|PETROBRAS|SHELL|COPETROL|PUMA ENERGY|ENEX|SERVICENTRO|LUBRICENTRO|GOMERIA|AUTOMOTOR/, 'combustible'],
  [/SUPERMERCADO|HIPERMERCADO|STOCK|SUPERSEIS|SUPER SEIS|AREVALOS|SALEMMA|REAL\b|CASA RICA|DESPENSA|ALMACEN|BIGGIE|AUTOSERVICE/, 'alimentos'],
  [/RESTAURANT|PIZZER|BURGER|MC DONALD|LOMITERIA|CAFE|\bBAR\b|PARRILLA|HELADERIA/, 'restaurante'],
  [/ADMINISTRACION NACIONAL DE ELECTRICIDAD|\bANDE\b|ESSAP|TELEFONICA|TELECEL|NUCLEO|AMX|COPACO|HOLA PARAGUAY|CLARO|\bTIGO\b|\bPERSONAL\b/, 'servicios-basicos'],
  [/HOTEL|AEROLINEA|LATAM|PARANAIR|TURISMO|VIAJES/, 'viajes'],
  [/SEGUROS|ASEGURADORA/, 'seguros'],
  [/BANCO|FINANCIERA|COOPERATIVA/, 'intereses'],
  [/FERRETERIA|CONSTRUCCION|CORRALON|MADERERA|PINTURERIA/, 'construccion'],
  [/TIENDA|CALZADO|BOUTIQUE|MODA|INDUMENTARIA/, 'vestimenta'],
  [/INFORMATICA|COMPUTACION|ELECTRODOMESTICO|TECNOLOGIA|MUEBLERIA/, 'equipos'],
  [/ESTUDIO CONTABLE|ESTUDIO JURIDICO|CONSULTORA|ESCRIBANIA|ABOGADO|AGENCIA/, 'servicios-profesionales']
]

const PORID = new Map(CONCEPTOS.map((c) => [c.id, c]))
export const conceptoPorIdDeduc = (id) => PORID.get(id) || null

/** concepto de un texto (descripción del ítem), o null */
export const conceptoDeTexto = (texto) => {
  const t = norm(texto)
  if (!t.trim()) return null
  return CONCEPTOS.find((c) => c.re.test(t)) || null
}

/** concepto sugerido por el nombre del proveedor, o null */
export const conceptoDeProveedor = (nombre) => {
  const t = norm(nombre)
  const hit = POR_PROVEEDOR.find(([re]) => re.test(t))
  return hit ? PORID.get(hit[1]) : null
}

/* ── régimen del contribuyente ─────────────────────────────── */

/** impuestos a los que se mira la deducibilidad: { ire, irp, resimple } */
export const regimenDe = (contribuyente) => {
  const imps = contribuyente?.impuestos || []
  const resimple = imps.includes('ire_resimple')
  const ire = imps.some((i) => i === 'ire_general' || i === 'ire_simple')
  const irp = imps.some((i) => i === 'irp' || i === 'irp_rsp')
  // sin impuestos cargados se muestran los dos
  if (!ire && !irp && !resimple) return { ire: true, irp: true, resimple: false }
  return { ire: ire || resimple, irp, resimple }
}

/* ── veredicto de una factura ──────────────────────────────── */

const peor = (a, b) => (VEREDICTOS[a].orden >= VEREDICTOS[b].orden ? a : b)

/** une los veredictos de los ítems: todos iguales → ese; mezcla de deducible y no → condicional */
const unir = (vs) => {
  const set = [...new Set(vs)]
  if (set.length === 1) return set[0]
  if (set.includes('revisar')) return 'revisar'
  if (set.includes('no-deducible')) return 'condicional'
  return set.reduce(peor)
}

/**
 * Clasifica una factura de compra.
 * f: { tipoDoc, cancelado, receptorRuc, proveedor, items: [{descripcion,total}] }
 * ruc: RUC del contribuyente (sin DV); reg: regimenDe()
 * Devuelve { conceptos: [labels], ire: {v, motivo} | null, irp: {v, motivo, casilla} | null, base }
 */
export function clasificarFactura(f, ruc, reg) {
  const r = { conceptos: [], ire: null, irp: null, base: 'items' }
  const todos = (v, motivo) => ({
    ire: reg.ire ? { v: reg.resimple ? 'no-aplica' : v, motivo: reg.resimple ? 'El IRE RESIMPLE paga una cuota fija: no deduce gastos.' : motivo } : null,
    irp: reg.irp ? { v, motivo } : null
  })

  // condiciones del documento: valen para todos los impuestos
  if (f.cancelado) return { ...r, ...todos('no-deducible', 'La factura fue cancelada en SIFEN.'), base: 'documento' }
  const baseRuc = (s) => String(s || '').split('-')[0].replace(/\D/g, '').replace(/^0+/, '')
  if (f.receptorRuc !== undefined && baseRuc(f.receptorRuc) !== baseRuc(ruc)) {
    return { ...r, ...todos('no-deducible', 'La factura no está a nombre del contribuyente: solo respalda el gasto la emitida a su RUC.'), base: 'documento' }
  }
  if (f.tipoDoc === 'nota-credito') {
    return { ...r, ...todos('revisar', 'Nota de crédito: disminuye la compra que rectifica.'), base: 'documento' }
  }

  // por ítem; sin ítems, por el rubro del proveedor
  let conceptos = (f.items || []).map((i) => ({ c: conceptoDeTexto(i.descripcion), peso: Math.abs(Number(i.total) || 1) }))
  if (!conceptos.length) {
    r.base = 'proveedor'
    conceptos = [{ c: conceptoDeProveedor(f.proveedor), peso: 1 }]
  }
  const reconocidos = conceptos.filter((x) => x.c)
  r.conceptos = [...new Set(reconocidos.map((x) => x.c.label))]
  if (!reconocidos.length) {
    const motivo = r.base === 'items'
      ? 'Quadra no reconoce el concepto de los ítems: revisalo.'
      : 'Sin el detalle de la factura: consultala en SIFEN o cargá su XML para ver qué se compró.'
    return { ...r, ...todos('revisar', motivo) }
  }
  const sinReconocer = conceptos.length - reconocidos.length

  const impuesto = (clave) => {
    const vs = conceptos.map((x) => (x.c ? x.c[clave][0] : 'revisar'))
    const v = unir(vs)
    // el motivo del concepto de mayor importe
    const principal = [...reconocidos].sort((a, b) => b.peso - a.peso)[0].c
    let motivo = principal[clave][1]
    if (new Set(reconocidos.map((x) => x.c.id)).size > 1) motivo = `Ítems de varios conceptos (${r.conceptos.join(', ')}). ${motivo}`
    if (sinReconocer) motivo += ` ${sinReconocer} ${sinReconocer === 1 ? 'ítem sin concepto reconocido' : 'ítems sin concepto reconocido'}.`
    if (r.base === 'proveedor') motivo = `Según el rubro del proveedor. ${motivo}`
    const casilla = clave === 'irp' && principal.irpConcepto ? conceptoPorId(principal.irpConcepto, 'compra')?.casilla ?? null : null
    return { v, motivo, casilla: v === 'no-deducible' ? null : casilla }
  }
  if (reg.ire) r.ire = reg.resimple ? { v: 'no-aplica', motivo: 'El IRE RESIMPLE paga una cuota fija: no deduce gastos.' } : impuesto('ire')
  if (reg.irp) r.irp = impuesto('irp')
  return r
}
