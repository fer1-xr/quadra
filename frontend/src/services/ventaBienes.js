/**
 * QUADRA · Venta de inmuebles y vehículos: factura, IVA e impuesto a la renta.
 * Reglas leídas en el texto de la Ley 6380/2019 (arts. 8, 19, 26, 30, 56, 59, 60, 64, 82, 85 y 90),
 * la RG 39/2020 (art. 6) y las consultas de la DNIT sobre el Decreto 4634/2020.
 */

const n0 = (v) => Math.round(Number(v) || 0)

const FUENTE = {
  ley: { texto: 'Ley 6380/2019', url: 'https://www.dnit.gov.py/web/portal-institucional/w/d-ley-n-6380-19' },
  dec4634: { texto: 'Decreto 4634/2020', url: 'https://impuestospy.com/impuestos/decreto-n-4-634-2020/' },
  consulta465: { texto: 'Consulta vinculante DNIT 465', url: 'https://www.dnit.gov.py/documents/20123/422349/IVA+ACLARACION+DE+LA+APLICACI%C3%93N+DEL+ART+2+DEL+DECRETO+N%C2%B04634_20+465CV.pdf/44d73ed3-dada-492c-b7b2-cd3486a4fccf?t=1707229771242' },
  consulta336: { texto: 'Consulta DNIT 336', url: 'https://www.dnit.gov.py/documents/20123/422352/Enajenacion+de+autovehiculos+usados+N%C2%B0336.pdf/6ce61bdb-14c4-3686-d5b5-e730108699be?t=1691509391702' },
  rg39: { texto: 'RG 39/2020', url: 'https://www.dnit.gov.py/web/portal-institucional/w/resolucion-general-n-39-20' },
  nt13: { texto: 'SIFEN, Nota Técnica 13', url: 'https://www.dnit.gov.py/documents/20123/420595/NT_E_KUATIA_013_MT_V150.pdf/ba73ec3b-5901-ae28-5d8c-9bed5632ab89?t=1687353747529' }
}

/**
 * IVA de una venta con base parcial. proporcion: 0,3 o 1; tasa: 0,05 o 0,10.
 * metodo 'sin-iva': el 30 % se toma sobre el precio sin IVA (Ley 6380, art. 85, último párrafo; fórmula del SIFEN).
 * metodo 'precio':  el 30 % se toma sobre el precio con IVA y el impuesto sale de adentro (÷ 11 o ÷ 21).
 */
export const ivaParcial = (precio, { proporcion, tasa, incluido = true, metodo = 'sin-iva' }) => {
  const p = Number(precio) || 0
  if (!proporcion || !tasa) return { total: n0(p), sinIva: n0(p), exenta: n0(p), gravada: 0, base: 0, iva: 0 }
  if (incluido && metodo === 'precio') {
    const gravada = p * proporcion
    const iva = n0(gravada / (1 + 1 / tasa))
    return { total: n0(p), sinIva: n0(p) - iva, exenta: n0(p) - n0(gravada), gravada: n0(gravada), base: n0(gravada) - iva, iva }
  }
  const sinIva = incluido ? p / (1 + proporcion * tasa) : p
  const total = incluido ? n0(p) : n0(sinIva * (1 + proporcion * tasa))
  const exenta = n0(sinIva * (1 - proporcion))
  const iva = n0(sinIva * proporcion * tasa)
  // lo que no es exento va en la columna gravada, con su IVA adentro
  return { total, sinIva: total - iva, exenta, gravada: total - exenta, base: total - exenta - iva, iva }
}

/** IRP-RGC de una venta: 8 % de la menor entre el 30 % del precio y la ganancia documentada (arts. 59 y 60) */
export const irpVenta = (precioSinIva, { costo = 0, gastos = 0, documentado = false } = {}) => {
  const presunta = n0(n0(precioSinIva) * 0.3)
  const real = documentado ? n0(precioSinIva) - n0(costo) - n0(gastos) : null
  const neta = Math.max(real == null ? presunta : Math.min(presunta, real), 0)
  return { presunta, real, neta, impuesto: n0(neta * 0.08) }
}

export const MINIMO_MUEBLES_IRP = 20000000

/**
 * tipoBien: inmueble | vehiculo · tipoContribuyente: no-contribuyente | prestador-servicios | ire-resimple | ire-simple | ire-general | playa-vehiculos
 * esActivoEmpresa: si | no (solo empresas) · estadoVehiculo: usado | nuevo | importado (primera venta de un usado importado)
 * usoCredito: el prestador usó el IVA de la compra · costo: compra o valor fiscal neto · otrasVentas: otros bienes muebles vendidos en el año
 */
export const ventaDeBien = (f) => {
  const inmueble = f.tipoBien === 'inmueble'
  const playa = f.tipoContribuyente === 'playa-vehiculos'
  const empresa = playa || f.tipoContribuyente === 'ire-simple' || f.tipoContribuyente === 'ire-general'
  const enActivo = playa || (empresa && f.esActivoEmpresa === 'si')
  const prestador = f.tipoContribuyente === 'prestador-servicios'
  const normas = []
  const fuentes = [FUENTE.ley]
  let proporcion = 0
  let tasa = 0

  const ireSimple = f.tipoContribuyente === 'ire-simple'
  if (inmueble) {
    if (enActivo && ireSimple) {
      normas.push('IRE Simple: la venta del inmueble va con factura exenta, sin IVA, y tributa IRP con retención del escribano (Ley 6380, art. 30; criterio de Cáceres & Schneider).')
    } else if (enActivo) {
      proporcion = 0.3; tasa = 0.05
      normas.push('Factura con el 30 % gravado y el 70 % exento; el IVA es del 5 % sobre ese 30 % (Ley 6380, art. 85 num. 3 y art. 90 inc. b).')
    } else {
      normas.push('Sin IVA: la persona física solo es contribuyente por sus servicios, por alquilar inmuebles o por vender bienes del activo de su empresa (art. 82).')
      normas.push('Si vende inmuebles en forma habitual y organizada puede ser empresa unipersonal, y ahí sí corresponde IVA e IRE (art. 3).')
    }
  } else if (enActivo) {
    tasa = 0.1
    if (f.estadoVehiculo === 'usado') {
      proporcion = 0.3
      normas.push('Todo contribuyente del IVA que vende un vehículo usado aplica el 10 % sobre el 30 % del precio, sin importar su actividad ni cómo lo compró.')
      normas.push('Alcanza también a la maquinaria autopropulsada: tractores, cosechadoras, montacargas.')
      fuentes.push(FUENTE.dec4634, FUENTE.consulta465, FUENTE.consulta336)
    } else {
      proporcion = 1
      normas.push(f.estadoVehiculo === 'importado'
        ? 'La primera venta de un usado importado queda fuera del régimen del 30 %: paga el 10 % sobre todo el precio (Decreto 4634, art. 1).'
        : 'Un 0 km paga el 10 % sobre todo el precio (art. 90 inc. g).')
      if (f.estadoVehiculo === 'importado') fuentes.push(FUENTE.dec4634, FUENTE.consulta465)
    }
  } else if (prestador && f.usoCredito) {
    proporcion = 0.3; tasa = 0.1
    normas.push('El prestador que usó el IVA de la compra como crédito paga el 10 % sobre el 30 % del valor (art. 85 num. 9 y RG 39/2020, art. 6).')
    fuentes.push(FUENTE.rg39, FUENTE.consulta336)
  } else if (prestador) {
    normas.push('Sin IVA: la venta solo se grava si se usó el IVA de la compra como crédito (Decreto 3107, art. 10, y RG 39/2020, art. 6).')
    fuentes.push(FUENTE.rg39, FUENTE.consulta336)
  } else {
    normas.push('Sin IVA: no es un bien del activo de una empresa (art. 82).')
  }
  if (proporcion === 0.3) fuentes.push(FUENTE.nt13)

  const iva = ivaParcial(f.monto, { proporcion, tasa, incluido: f.ivaIncluido !== false, metodo: f.metodoIva })
  // la unipersonal (IRE General o Simple) factura exento aunque el bien no esté en el activo
  const debeFacturar = enActivo || empresa || (prestador && !inmueble)
  const modo = !debeFacturar ? (inmueble ? 'Escritura y retención del escribano' : 'Escritura, sin factura del vendedor')
    : !tasa ? (inmueble ? 'Factura exenta y retención del escribano' : 'Factura exenta')
      : proporcion === 1 ? 'Gravado al 10 % por el total' : `30 % gravado al ${tasa * 100} % y 70 % exento`
  if (!debeFacturar && inmueble) normas.push('Alcanza con la escritura y el comprobante de retención del escribano (criterio de consultoras; confirmalo con la escribanía).')
  if (!debeFacturar && inmueble && prestador) normas.push('Como contribuyente de IVA o de IRP puede emitir una factura exenta, pero es opcional.')
  if (!debeFacturar && !inmueble) normas.push('El vendedor no factura: el comprador documenta la compra con autofactura.')

  /* ── renta ── */
  let renta
  const costo = n0(f.costo)
  const gastos = n0(f.gastos)
  if (enActivo && f.tipoContribuyente === 'ire-general') {
    const real = iva.sinIva - costo - gastos
    const presunta = inmueble ? n0(iva.sinIva * 0.3) : null
    const neta = Math.max(presunta == null ? real : Math.min(real, presunta), 0)
    renta = { impuesto: 'IRE General', real, presunta, neta, tasa: 10, monto: n0(neta * 0.1), conCosto: costo > 0 }
    normas.push('El resultado es el precio menos el costo, neto de las depreciaciones admitidas, y tributa al 10 % (art. 8 num. 1).')
    if (inmueble) normas.push('En inmuebles del activo fijo se puede optar por el 30 % del valor de venta como renta neta (art. 19).')
  } else if (enActivo && (playa || (f.tipoContribuyente === 'ire-simple' && !inmueble))) {
    renta = {
      impuesto: 'IRE', nota: playa
        ? 'La venta es parte de los ingresos del año: el IRE se liquida sobre el resultado del ejercicio.'
        : 'El precio sin IVA suma a los ingresos del año. El IRE Simple es el 10 % de la menor entre la renta real y el 30 % de la facturación (art. 26).'
    }
  } else {
    const exonerada = !inmueble && iva.sinIva + n0(f.otrasVentas) <= MINIMO_MUEBLES_IRP
    const r = irpVenta(iva.sinIva, { costo, gastos, documentado: Boolean(f.documentado) && costo > 0 })
    renta = { ...r, impuesto: 'IRP ganancias de capital', tasa: 8, monto: exonerada ? 0 : r.impuesto, exonerada }
    normas.push('IRP del 8 % sobre la menor entre el 30 % del precio y la ganancia real. La real exige comprobantes o la escritura inscripta (arts. 59 y 60).')
    normas.push(inmueble
      ? 'El escribano retiene el 2,4 % del valor, que equivale al 30 % × 8 %. Si la ganancia real es menor, se calcula sobre ella.'
      : 'La venta de bienes muebles está exonerada si la suma del año no supera ₲ 20.000.000; si la supera, tributa completa (art. 56 num. 3).')
    if (!inmueble && !exonerada && !debeFacturar) normas.push('Supera los ₲ 20.000.000: el vendedor debe inscribirse en IRP Ganancias de Capital (obligación 716) dentro de los 30 días.')
    normas.push('Si el bien se dedujo antes en el IRP, su costo no se puede restar (arts. 64 y 66).')
    if (f.tipoContribuyente === 'ire-simple' && inmueble) normas.push('En el IRE Simple, la venta de inmuebles del dueño de una unipersonal sigue las reglas del IRP (art. 30).')
  }

  return { ...iva, proporcion, tasa: n0(tasa * 100), debeFacturar, modo, enActivo, empresa, renta, normas, fuentes }
}
