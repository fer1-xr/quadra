import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import axios from 'axios'
import {
  Plus, Pencil, Trash2, Upload, Download, X, Check, Search, ChevronUp, ChevronDown, AlertTriangle,
  FileSpreadsheet, FileDown, Sparkles, ScanLine, Split, Wand2, RefreshCw, Zap, BadgeCheck
} from 'lucide-react'
import PageHead from '../PageHead'
import { useContable, useCuentaHabitual } from './ContableContext'
import { MontoInput, AsientoPreview, exportarExcel, MesStepper, SyncEstado, InfoCarga } from './ui'
import { Buscador } from './AsientosManuales'
import { rucDnitExacto } from '../../services/rucDnit'
import { buscarTimbradoConocido } from '../../services/timbradosConocidos'
import { API_BASE_URL, authHeaders } from '../../services/api'
import { consultarSifen, leerXmlSifen } from '../../services/sifen'
import {
  TIPOS, CTA, totalesDe, lineasDe, gs, fechaCorta, hoyISO, formatearNumero, mascaraNumero, completarNumero, numeroValido, timbradoValido,
  siguienteNumero, correlatividad, timbradoVigente, analizarRuc, n0, MESES, leerCDC, formatearCDC, fechaRapida, dvRuc,
  TIPOS_GASTO, etiquetaGasto
} from '../../services/contabilidad'
import { leerLibro } from '../../services/importarLibro'
import { filasCapital, RUBROS_CAPITAL } from '../../services/formularios'
import { librosObligatorios } from '../../services/informes'
import {
  cargaIrp, imputacionesPara, imputacionDefecto, imputacionDe, marcasDe, destinoIrp, SUBTIPOS, subtipoDe, etiquetaDoc, IDENTIFICACIONES,
  EGRESOS, INGRESOS, conceptoPorId, conceptoIrpDe, etiquetaConcepto, casillaEgreso, casillasIngreso, sinClasificar, hayDistribucion, alertasEgreso
} from '../../services/irp'
import '../../styles/LibroIVA.css'

/* ── constantes ─────────────────────────────────────────────── */

const MONEDAS = [
  { id: 'PYG', label: 'Guaraní', corto: 'GS' },
  { id: 'USD', label: 'Dólar', corto: 'USD' },
  { id: 'BRL', label: 'Real', corto: 'BRL' },
  { id: 'ARS', label: 'Peso argentino', corto: 'ARS' },
  { id: 'EUR', label: 'Euro', corto: 'EUR' }
]

const TIPOS_TIMB = [
  { id: 'preimpreso', label: 'Preimpreso' },
  { id: 'electronico', label: 'Electrónico' },
  { id: 'autoimpresor', label: 'Autoimpresor' }
]

// carácter del comprobante: original, o rectificativa cuando corrige a otro (se indica cuál)
const CARACTER = [
  { id: 'original', label: 'Original' },
  { id: 'rectificativa', label: 'Rectificativa' }
]

const etiquetaCaracter = (d) => (d.caracter || d.formulario145) === 'rectificativa' ? 'Rectificativa' : 'Original'

// consulta pública de la DNIT (pide RUC, timbrado y captcha: la completa el usuario)
const DNIT_VALIDEZ = 'https://servicios.set.gov.py/eset-publico/consultarValidezDocumentos.do'

const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
const mesActual = () => String(new Date().getMonth() + 1).padStart(2, '0')
const nuevaKey = () => `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`

/** lado del asiento donde va el neto (gasto o ingreso) */
const ladoNeto = (tipo) => (['compra', 'nd-compra', 'nc-venta'].includes(tipo) ? 'debe' : 'haber')

/* ── formulario ─────────────────────────────────────────────── */

const formVacio = (tipo, fecha = '') => ({
  tipo,
  cdc: '',
  tipoTimbrado: 'preimpreso',
  timbrado: '',
  numero: '',
  personaRuc: '',
  personaNombre: '',
  fecha,
  fechaTxt: fecha ? fechaCorta(fecha) : '',
  condicion: 'contado',
  cuentaPago: CTA.CAJA,
  moneda: 'PYG',
  cambio: 1,
  g10: '',
  g5: '',
  ex: '',
  cuenta: TIPOS[tipo].cuenta,
  imputaciones: [],
  asociado: '',
  concepto: '',
  caracter: 'original',
  gasto: 'directo'
})

/** campos propios del IRP para un comprobante nuevo del contribuyente */
const camposIrp = (contribuyente) => ({
  imputaA: imputacionDefecto(contribuyente),
  subtipo: 'factura',
  conceptoIrp: '',
  destinoIrp: 'personal',
  comprador: '',
  personaIdTipo: 'ruc',
  noGravado: '',
  otroDoc: '',
  nroCuenta: '',
  institucion: '',
  rubroCapital: 1,
  distribucion: {}
})

const formDesdeDoc = (d, contribuyente) => {
  const orig = d.montosOrig
  const irp = cargaIrp(contribuyente)
  const imps = contribuyente.impuestos || []
  // de un comprobante sin imputar no se supone nada que cambie a dónde iba
  const irpDe = irp ? {
    ...camposIrp(contribuyente),
    ...d,
    imputaA: imputacionDe(d, imps) || imputacionDefecto(contribuyente),
    conceptoIrp: conceptoIrpDe(d),
    rubroCapital: d.rubroCapital || 1,
    distribucion: { ...(d.distribucion || {}) }
  } : d
  const ng = irp ? n0(d.noGravado) : 0
  return {
    ...formVacio(d.tipo, d.fecha),
    ...irpDe,
    fechaTxt: fechaCorta(d.fecha),
    moneda: d.moneda || 'PYG',
    cambio: d.cambio || 1,
    g10: orig ? orig.g10 : d.gravada10,
    g5: orig ? orig.g5 : d.gravada5,
    ex: orig ? orig.ex : n0(d.exenta) - ng,
    ...(irp ? { noGravado: orig ? orig.noGravado || '' : ng || '' } : {}),
    imputaciones: (d.imputaciones || []).map((i) => ({ ...i, key: nuevaKey() })),
    cuentaPago: d.cuentaPago || CTA.CAJA
  }
}

/** montos del formulario convertidos a guaraníes, con la forma de un comprobante */
const aDoc = (f) => {
  const tc = f.moneda === 'PYG' ? 1 : Number(f.cambio) || 0
  const conv = (v) => Math.round(n0(v) * tc)
  return {
    ...f,
    numero: subtipoDe(f).timbrado ? formatearNumero(f.numero) : String(f.numero || '').trim(),
    gravada10: conv(f.g10),
    gravada5: conv(f.g5),
    // lo no gravado por el IRP (aguinaldo, jubilación…) es parte del total
    exenta: conv(f.ex) + conv(f.noGravado),
    ...(f.noGravado !== undefined ? { noGravado: conv(f.noGravado) } : {}),
    imputaciones: f.imputaciones.map(({ key, ...i }) => ({ ...i, monto: n0(i.monto) }))
  }
}

/* ── ventana de carga ───────────────────────────────────────── */

function ModalComprobante({ inicial, tipos, onCerrar, mesRef }) {
  const { comprobantes, timbrados, personas, imputables, nombreCuenta, ejercicio, contribuyente, quienTimbro, dependientes } = useContable()
  const [f, setF] = useState(inicial)
  const [tab, setTab] = useState('encabezado')
  const [errores, setErrores] = useState([])
  const [sugerido, setSugerido] = useState(null)
  const [cargados, setCargados] = useState(0)
  const [cotizando, setCotizando] = useState('')
  const [personaNueva, setPersonaNueva] = useState(false)
  // proveedor completado a partir del timbrado (lo que se aprendió de otras cargas)
  const [porTimbrado, setPorTimbrado] = useState(null)
  // factura traída por CDC o XML: { estado: 'cargando' | 'ok' | 'aviso', texto, avisos }
  const [sifen, setSifen] = useState(null)
  // pedido vigente: una respuesta que llega tarde no pisa otra factura
  const pedidoSifen = useRef(0)
  const archivoXml = useRef(null)
  const panel = useRef(null)
  const primerCampo = useRef(null)
  const cuentaHabitual = useCuentaHabitual()
  // cuenta puesta por Quadra según la persona: se puede reemplazar al elegir otra
  const cuentaAuto = useRef('')
  const [ultimo, setUltimo] = useState('')

  const t = TIPOS[f.tipo]
  const esCompra = t.lado === 'compra'
  const quien = esCompra ? 'Proveedor' : 'Cliente'
  const set = (c) => { setF((x) => ({ ...x, ...c })); setErrores([]) }

  /* carga del IRP: imputación, respaldo, concepto y distribución */
  const irp = cargaIrp(contribuyente)
  const impuestos = contribuyente.impuestos || []
  // sin Libro Diario obligatorio no se muestran cuentas ni asiento
  const conAsiento = !irp || librosObligatorios(contribuyente).includes('ct-diario')
  const esFactura = f.tipo === 'compra' || f.tipo === 'venta'
  const sub = irp && esFactura ? subtipoDe(f) : subtipoDe({})
  const marcas = irp ? marcasDe(f.imputaA, impuestos) : null
  const llevaIva = !irp || Boolean(marcas?.iva)
  const esRsp = irp && String(f.imputaA).startsWith('irp')
  const esCapital = irp && f.imputaA === 'capital'
  const conRuc = !irp || !f.personaIdTipo || f.personaIdTipo === 'ruc'

  const otros = comprobantes.items.filter((d) => d.id !== f.id)
  // quien ya facturó con este timbrado suele repetir establecimiento y punto de expedición
  const prefijoNumero = useMemo(() => {
    const previo = f.timbrado ? otros.filter((d) => d.timbrado === f.timbrado && TIPOS[d.tipo]?.lado === t.lado && numeroValido(d.numero))
      .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))[0] : null
    return previo ? previo.numero.slice(0, 8) : '001-001-'
  }, [f.timbrado, comprobantes.items, f.id, t.lado]) // eslint-disable-line react-hooks/exhaustive-deps
  const fCompleto = sub.timbrado ? { ...f, numero: completarNumero(f.numero, prefijoNumero) } : f
  const doc = irp ? { ...aDoc(fCompleto), imputa: marcas } : aDoc(fCompleto)
  const x = totalesDe(doc)
  // el IVA de un egreso que no se imputa al IVA es parte del gasto
  const neto = esCompra && !llevaIva ? x.total : x.base10 + x.base5 + x.ex
  const lineas = lineasDe(doc)

  const misTimbrados = timbrados.items.filter((m) => m.tipo === t.timbradoTipo)
  const timbradoSel = misTimbrados.find((m) => m.numero === f.timbrado && String(f.numero || '').startsWith(`${m.establecimiento}-${m.punto}-`)) || misTimbrados.find((m) => m.numero === f.timbrado)
  // ventas: numeración y fechas correlativas
  const correl = t.emitido && sub.timbrado ? correlatividad(doc, otros, timbradoSel) : { errores: [], avisos: [], ultima: null }

  // avisos en vivo
  const repetido = f.numero && f.personaRuc
    ? otros.find((d) => d.tipo === f.tipo && d.numero === doc.numero && d.personaRuc === f.personaRuc)
    : null
  const timbradoDeOtro = esCompra && timbradoValido(f.timbrado) && f.personaRuc
    ? otros.find((d) => TIPOS[d.tipo]?.lado === 'compra' && d.timbrado === f.timbrado && d.personaRuc && d.personaRuc !== f.personaRuc)
    : null
  const rucInfo = analizarRuc(f.personaRuc)

  const opcionesPersona = useMemo(() => personas.items
    .filter((p) => p.tipo === 'ambos' || p.tipo === (esCompra ? 'proveedor' : 'cliente') || !p.tipo)
    .concat(personas.items.filter((p) => p.tipo && p.tipo !== 'ambos' && p.tipo !== (esCompra ? 'proveedor' : 'cliente')))
    .map((p) => ({ value: p.ruc, code: p.ruc, text: p.nombre, label: `${p.ruc} · ${p.nombre}`, search: `${p.ruc} ${p.nombre}` }))
    // persona elegida del padrón de la DNIT que todavía no está en Personas
    .concat(f.personaRuc && f.personaNombre && !personas.items.some((p) => p.ruc === f.personaRuc)
      ? [{ value: f.personaRuc, code: f.personaRuc, text: f.personaNombre, label: `${f.personaRuc} · ${f.personaNombre}`, search: `${f.personaRuc} ${f.personaNombre}`, extra: 'nuevo' }]
      : []), [personas.items, esCompra, f.personaRuc, f.personaNombre])
  const concepto = conceptoPorId(f.conceptoIrp, t.lado)
  const casillaTxt = !esRsp || !concepto ? '' : esCompra
    ? (casillaEgreso(f) ? `Casilla ${casillaEgreso(f)} del Formulario 515.` : 'Se registra y no se deduce.')
    : (casillasIngreso(f).gravado ? `Casilla ${casillasIngreso(f).gravado} del Formulario 515${casillasIngreso(f).exonerado ? ` (lo no gravado, en la ${casillasIngreso(f).exonerado})` : ''}.` : '')
  const alertasIrp = esRsp && esCompra ? alertasEgreso(f, otros) : []
  const distribuido = Object.values(f.distribucion || {}).reduce((s, v) => s + n0(v), 0)
  const ponerSubtipo = (id) => {
    const s = SUBTIPOS[f.tipo].find((o) => o.id === id)
    const soloDirecta = s.soloIrp && impuestos.some((i) => i === 'irp' || i === 'irp_rsp') ? { imputaA: 'irp' } : {}
    set({
      subtipo: id,
      ...soloDirecta,
      ...(s.concepto ? { conceptoIrp: s.concepto } : {}),
      ...(!s.timbrado ? { timbrado: '', cdc: '' } : {}),
      ...(!s.timbrado && f.timbrado ? { numero: '' } : {}),
      ...(s.unico && (n0(f.g10) || n0(f.g5)) ? { ex: n0(f.g10) + n0(f.g5) + n0(f.ex), g10: '', g5: '' } : {})
    })
  }
  const opcionesCuenta = useMemo(() => imputables.map((c) => ({
    value: c.codigo, code: c.codigo, text: c.nombre, label: `${c.codigo} · ${c.nombre}`, search: `${c.codigo} ${c.nombre}`
  })), [imputables])

  /* navegación con Enter: pasa al siguiente campo marcado con data-nav */
  const siguiente = (desde) => {
    const actual = desde || document.activeElement
    // con el CDC leído, saltar los campos que ya se completaron: nombre → timbrado → condición
    if (leerCDC(f.cdc) && ['lf-cdc', 'lf-nombre', 'lf-timbrado'].includes(actual?.id)) {
      const pendiente = ['lf-nombre', 'lf-timbrado'].map((id) => document.getElementById(id)).find((el) => el && el !== actual && !el.value)
      const destino = pendiente || document.getElementById('lf-cond')
      if (destino) { destino.focus(); destino.select?.(); return }
    }
    // factura en papel: del CDC vacío se pasa directo al timbrado (lo de en medio ya viene puesto)
    if (actual?.id === 'lf-cdc' && !f.cdc && esCompra && !irp) {
      const timb = document.getElementById('lf-timbrado')
      if (timb) { timb.focus(); timb.select?.(); return }
    }
    // con el proveedor tomado del timbrado, del número se pasa directo a la fecha
    if (actual?.id === 'lf-numero' && porTimbrado && f.personaRuc === porTimbrado.ruc) {
      const fecha = document.getElementById('lf-fecha')
      if (fecha) { fecha.focus(); fecha.select?.(); return }
    }
    const campos = [...(panel.current?.querySelectorAll('[data-nav]:not([disabled])') || [])]
    const i = campos.indexOf(actual)
    const prox = campos[i + 1]
    if (prox) { prox.focus(); prox.select?.() } else guardar(false)
  }
  const alEnter = (e) => {
    if (e.key === 'Enter' && !e.ctrlKey && !e.altKey && !e.shiftKey) { e.preventDefault(); siguiente(e.currentTarget) }
  }
  const nav = { 'data-nav': true, onKeyDown: alEnter }

  /* memoria por persona: completa con lo que se usó la última vez */
  const recordar = (ruc, base) => {
    const previo = otros
      .filter((d) => d.personaRuc === ruc && TIPOS[d.tipo]?.lado === t.lado && d.tipo !== 'nc-compra' && d.tipo !== 'nc-venta')
      .sort((a, b) => (b.fecha || '').localeCompare(a.fecha || ''))[0]
    const persona = personas.items.find((x) => x.ruc === ruc)
    const c = { ...base }
    if (persona?.tipoDoc && persona.tipoDoc !== 'ruc') c.personaIdTipo = persona.tipoDoc
    else if (c.personaIdTipo && c.personaIdTipo !== 'ruc') c.personaIdTipo = 'ruc'
    const usados = []
    // la cuenta de la persona (Personas, última carga o proveedor conocido), si no se eligió otra a mano
    if (base.cuenta === TIPOS[base.tipo].cuenta || base.cuenta === cuentaAuto.current) {
      const habitual = cuentaHabitual(ruc, t.lado, base.personaNombre)
      c.cuenta = habitual || TIPOS[base.tipo].cuenta
      cuentaAuto.current = habitual || ''
      if (habitual) usados.push('cuenta')
    }
    if (!previo) { setSugerido(null); return c }
    if (esCompra && !base.timbrado && previo.timbrado) { c.timbrado = previo.timbrado; c.tipoTimbrado = previo.tipoTimbrado || c.tipoTimbrado; usados.push('timbrado') }
    if (previo.condicion) { c.condicion = previo.condicion; c.cuentaPago = previo.cuentaPago || CTA.CAJA; usados.push('condición') }
    // en IRP, el mismo proveedor suele ser el mismo concepto
    if (irp && !base.conceptoIrp && conceptoIrpDe(previo) && String(base.imputaA).startsWith('irp')) {
      c.conceptoIrp = conceptoIrpDe(previo)
      c.destinoIrp = previo.destinoIrp || 'personal'
      c.comprador = previo.comprador || ''
      if (previo.imputaA?.startsWith('irp') && subtipoDe(base).id === subtipoDe(previo).id) c.imputaA = previo.imputaA
      usados.push('concepto')
    }
    if (previo.moneda && previo.moneda !== 'PYG' && base.moneda === 'PYG') { c.moneda = previo.moneda; usados.push('moneda') }
    setSugerido(usados.length ? { fecha: previo.fecha, numero: previo.numero, usados } : null)
    return c
  }

  // `item.dnit`: viene del padrón de RUC de la DNIT, se agrega a Personas al guardar
  const elegirPersona = (ruc, item) => {
    if (!ruc) { set({ personaRuc: '', personaNombre: '' }); return }
    const p = personas.items.find((x) => x.ruc === ruc)
    setPersonaNueva(false)
    setPorTimbrado(null)
    setF((prev) => recordar(ruc, { ...prev, personaRuc: ruc, personaNombre: p?.nombre || (item?.dnit ? item.text : prev.personaNombre) }))
    setErrores([])
    setTimeout(() => siguiente(document.getElementById('lf-persona')), 0)
  }

  /** RUC escrito que no está en Personas: completa el DV y pide el nombre */
  const rucLibre = async (texto) => {
    const limpio = String(texto || '').trim()
    // vacío o ya elegido (por el timbrado, el CDC o una carga anterior): Enter solo avanza
    if (!limpio || (f.personaRuc && limpio.startsWith(f.personaRuc))) { siguiente(document.getElementById('lf-persona')); return }
    let ruc = limpio
    if (/^\d{3,9}$/.test(limpio)) ruc = `${limpio}-${dvRuc(limpio)}`
    if (!analizarRuc(ruc).formato) { setErrores(['Escribí un RUC (80012345-6) o buscá por nombre.']); return }
    const p = personas.items.find((x) => x.ruc === ruc)
    if (p) { elegirPersona(ruc); return }
    const enPadron = await rucDnitExacto(ruc)
    if (enPadron) { elegirPersona(enPadron.ruc, { dnit: true, text: enPadron.nombre }); return }
    setF((prev) => recordar(ruc, { ...prev, personaRuc: ruc, personaNombre: '' }))
    setPersonaNueva(true)
    setTimeout(() => document.getElementById('lf-nombre')?.focus(), 0)
  }

  // último timbrado escrito: una respuesta del padrón que llega tarde no pisa uno nuevo
  const timbradoEscrito = useRef(f.timbrado)

  /**
   * timbrado de compra completo: trae el proveedor que ya lo usó en otra carga del estudio
   * o, si no, del padrón de timbrados que Quadra arma con las conciliaciones RG90
   */
  const aplicarTimbrado = async (numero) => {
    if (!esCompra || t.emitido || leerCDC(f.cdc)) return
    const q = quienTimbro(numero) || await buscarTimbradoConocido(numero)
    if (timbradoEscrito.current !== numero) return
    const autollenado = porTimbrado && f.personaRuc === porTimbrado.ruc
    if (!q) {
      // el proveedor lo había puesto otro timbrado: no dejarlo colgado
      if (autollenado) set({ personaRuc: '', personaNombre: '' })
      setPorTimbrado(null)
      return
    }
    // si el usuario ya eligió otro proveedor a mano, no se pisa (queda el aviso «timbrado de otro RUC»)
    if (f.personaRuc && f.personaRuc !== q.ruc && !autollenado) return
    const p = personas.items.find((x) => x.ruc === q.ruc)
    setF((prev) => recordar(q.ruc, { ...prev, timbrado: numero, personaRuc: q.ruc, personaNombre: p?.nombre || q.nombre }))
    setPersonaNueva(false)
    setPorTimbrado(q)
    setErrores([])
  }

  const tipoSegun = (tipoDoc, previo) => {
    const tp = { 'nota-credito': esCompra ? 'nc-compra' : 'nc-venta', 'nota-debito': esCompra ? 'nd-compra' : 'nd-venta' }[tipoDoc] || (esCompra ? 'compra' : 'venta')
    return !f.id && tipos.includes(tp) ? tp : previo
  }

  /** completa el formulario con los datos leídos del XML de la factura */
  const aplicarFactura = (d) => {
    const parte = esCompra ? d.emisor : d.receptor
    const p = personas.items.find((x) => x.ruc === parte.ruc)
    const avisos = [...(d.avisos || [])]
    let { moneda, cambio } = d
    let montos = [d.gravada10, d.gravada5, d.exenta]
    if (!MONEDAS.some((m) => m.id === moneda)) {
      avisos.push(`La factura está en ${moneda}, que Quadra no maneja: cargá los importes a mano.`)
      moneda = 'PYG'; cambio = 1; montos = ['', '', '']
    } else if (moneda !== 'PYG' && montos.some((m) => !Number.isInteger(m))) {
      // los importes del formulario son enteros: con centavos se carga convertida para no perderlos
      if (cambio) {
        montos = montos.map((m) => Math.round(m * cambio))
        avisos.push(`${moneda} ${d.total.toLocaleString('es-PY')} × ${cambio}: cargada en guaraníes para no perder los centavos.`)
        moneda = 'PYG'; cambio = 1
      } else {
        montos = ['', '', '']
        avisos.push('Los importes tienen centavos y falta el tipo de cambio: cargalos a mano.')
      }
    }
    if (!parte.ruc) avisos.push('La factura no tiene RUC del cliente: completalo.')
    setF((prev) => {
      const tipo = tipoSegun(d.tipoDoc, prev.tipo)
      const b = {
        ...prev,
        tipo,
        cuenta: prev.cuenta === TIPOS[prev.tipo].cuenta ? TIPOS[tipo].cuenta : prev.cuenta,
        personaRuc: parte.ruc || prev.personaRuc,
        personaNombre: parte.ruc ? (p?.nombre || parte.nombre) : prev.personaNombre
      }
      return {
        ...(parte.ruc ? recordar(parte.ruc, b) : b),
        cdc: d.cdc,
        tipoTimbrado: 'electronico',
        timbrado: d.timbrado,
        numero: d.numero,
        fecha: d.fecha,
        fechaTxt: fechaCorta(d.fecha),
        condicion: d.condicion || b.condicion,
        moneda,
        cambio: cambio || '',
        g10: montos[0],
        g5: montos[1],
        ex: montos[2],
        imputaciones: [],
        asociado: d.asociado || b.asociado,
        concepto: b.concepto || d.concepto
      }
    })
    timbradoEscrito.current = d.timbrado
    setPersonaNueva(false)
    setPorTimbrado(null)
    setErrores([])
    setCotizando('')
    setSifen({
      estado: 'ok',
      texto: d.origen === 'sifen' ? 'Factura traída de SIFEN' : 'Factura leída del XML; no se verificó en SIFEN',
      avisos
    })
    if (['lf-cdc', 'lf-nombre', 'lf-timbrado', 'lf-g10'].includes(document.activeElement?.id) || document.activeElement === document.body) {
      setTimeout(() => document.getElementById('lf-cuenta')?.focus(), 0)
    }
  }

  const traerDeSifen = async (cdc) => {
    const id = ++pedidoSifen.current
    setSifen({ estado: 'cargando', texto: 'Consultando SIFEN…', avisos: [] })
    const r = await consultarSifen(cdc, contribuyente.clienteId, t.lado)
    if (pedidoSifen.current !== id) return
    if (r.error) {
      setSifen({
        estado: 'aviso',
        texto: r.error.codigo === 'SIN_CERTIFICADO' ? 'SIFEN todavía no está conectado. Cargá el XML de la factura o completá el resto a mano.' : r.error.message,
        avisos: []
      })
    } else if (r.data.cancelado) {
      setSifen({ estado: 'aviso', texto: 'Esta factura figura cancelada en SIFEN: no corresponde cargarla.', avisos: [] })
    } else aplicarFactura(r.data)
  }

  const cargarXml = async (archivo) => {
    if (!archivo) return
    const id = ++pedidoSifen.current
    if (archivo.size > 2 * 1024 * 1024) { setSifen({ estado: 'aviso', texto: 'El archivo es demasiado grande para ser el XML de una factura.', avisos: [] }); return }
    setSifen({ estado: 'cargando', texto: 'Leyendo el XML…', avisos: [] })
    const xml = await archivo.text().catch(() => '')
    const r = await leerXmlSifen(xml, contribuyente.clienteId, t.lado)
    if (pedidoSifen.current !== id) return
    if (r.error) setSifen({ estado: 'aviso', texto: r.error.message, avisos: [] })
    else aplicarFactura(r.data)
  }

  const aplicarCDC = (texto) => {
    const c = leerCDC(texto)
    if (!c) {
      if (String(texto).replace(/\D/g, '').length) setErrores(['El CDC tiene 44 dígitos. Copialo completo del KuDE o del correo de la factura.'])
      return false
    }
    if (String(dvRuc(c.cdc.slice(0, 43))) !== c.cdc[43]) {
      setErrores(['El dígito verificador del CDC no coincide. Revisá que esté bien copiado.'])
      return false
    }
    const p = personas.items.find((x) => x.ruc === c.ruc)
    setF((prev) => recordar(c.ruc, {
      ...prev,
      cdc: c.cdc,
      tipo: tipoSegun(c.tipoDoc, prev.tipo),
      tipoTimbrado: 'electronico',
      numero: c.numero,
      personaRuc: esCompra ? c.ruc : prev.personaRuc,
      personaNombre: esCompra ? (p?.nombre || '') : prev.personaNombre,
      fecha: c.fecha || prev.fecha,
      fechaTxt: c.fecha ? fechaCorta(c.fecha) : prev.fechaTxt
    }))
    setPersonaNueva(esCompra && !p)
    setErrores([])
    // con el CDC solo falta el timbrado (si no lo recordamos) y los importes
    setTimeout(() => {
      const destino = esCompra && !p ? 'lf-nombre' : 'lf-timbrado'
      const el = document.getElementById(destino)
      if (el && !el.value) el.focus()
      else document.getElementById('lf-g10')?.focus()
    }, 0)
    // el nombre sale del padrón de la DNIT aunque SIFEN no responda
    if (esCompra && !p) {
      rucDnitExacto(c.ruc).then((r) => {
        if (!r) return
        setF((prev) => (prev.cdc === c.cdc && !prev.personaNombre ? { ...prev, personaNombre: r.nombre } : prev))
      })
    }
    traerDeSifen(c.cdc)
    return true
  }

  const fijarFecha = (txt) => {
    const iso = fechaRapida(txt, ejercicio, mesRef || (f.fecha ? f.fecha.slice(5, 7) : mesActual()))
    set({ fechaTxt: iso ? fechaCorta(iso) : txt, fecha: iso })
    return iso
  }

  // timbrado propio y número siguiente en ventas
  const elegirTimbradoPropio = (id) => {
    const tim = misTimbrados.find((m) => m.id === id)
    set({ timbrado: tim ? tim.numero : '', numero: tim ? siguienteNumero(tim, otros) : f.numero })
  }
  const cargandoVentas = timbrados.status === 'loading' || comprobantes.status === 'loading'
  useEffect(() => {
    if (!t.emitido || f.id || f.timbrado || !sub.timbrado || cargandoVentas) return
    // el timbrado vigente que se usó en la última carga; si no hay ninguno registrado, el de la última venta
    const recientes = otros.filter((d) => d.tipo === f.tipo && d.timbrado && numeroValido(d.numero))
      .sort((x, y) => (y.creadoEn || '').localeCompare(x.creadoEn || '') || (y.fecha || '').localeCompare(x.fecha || ''))
    const usoDe = (m) => { const i = recientes.findIndex((d) => d.timbrado === m.numero && d.numero.startsWith(`${m.establecimiento}-${m.punto}-`)); return i < 0 ? Infinity : i }
    const orden = [...misTimbrados].sort((x, y) => usoDe(x) - usoDe(y))
    const vig = orden.find((m) => timbradoVigente(m, f.fecha || hoyISO())) || orden[0]
    if (vig) elegirTimbradoPropio(vig.id)
    else if (recientes[0]) {
      const [establecimiento, punto] = recientes[0].numero.split('-')
      set({ timbrado: recientes[0].timbrado, tipoTimbrado: recientes[0].tipoTimbrado || f.tipoTimbrado, numero: siguienteNumero({ numero: recientes[0].timbrado, establecimiento, punto, tipo: t.timbradoTipo }, otros) })
    }
  }, [f.tipo, f.subtipo, cargandoVentas, misTimbrados.length]) // eslint-disable-line react-hooks/exhaustive-deps

  const traerCotizacion = async () => {
    if (f.moneda === 'PYG') return
    if (!f.fecha) { setErrores(['Indicá la fecha para traer la cotización de la DNIT.']); return }
    setCotizando('…')
    try {
      const auth = await authHeaders()
      const r = await axios.post(`${API_BASE_URL}/api/cotizacion`, { fecha: f.fecha, moneda: f.moneda }, { headers: { ...auth } })
      if (r.data?.success) {
        const v = esCompra ? r.data.data.vendedor : r.data.data.comprador
        set({ cambio: v })
        setCotizando(`DNIT ${esCompra ? 'vendedor' : 'comprador'} del ${fechaCorta(r.data.data.fecha)}`)
      } else setCotizando(r.data?.message || 'Sin cotización')
    } catch (err) {
      setCotizando(err.response?.data?.message || 'No se pudo consultar la DNIT; cargalo a mano.')
    }
  }

  /* reparto del neto en varias cuentas */
  const repartido = f.imputaciones.reduce((s, i) => s + n0(i.monto), 0)
  const setImp = (lista) => set({ imputaciones: lista })

  const guardar = (yNuevo) => {
    const d = aDoc(fCompleto)
    const errs = []
    if (!d.fecha) errs.push('Indicá la fecha (podés escribir solo el día, p. ej. «15»).')
    else if (!d.fecha.startsWith(String(ejercicio))) errs.push(`La fecha tiene que estar dentro del ejercicio ${ejercicio}.`)
    if (sub.timbrado && !timbradoValido(d.timbrado)) errs.push('El timbrado tiene 8 dígitos.')
    if (sub.timbrado && !numeroValido(d.numero)) errs.push('El número tiene el formato 001-001-0000001.')
    if (!sub.timbrado && !d.numero) errs.push('Indicá el número del comprobante.')
    if (conRuc && (!f.personaIdTipo || f.personaIdTipo === 'ruc') && !analizarRuc(d.personaRuc).formato) errs.push(`Indicá el RUC del ${quien.toLowerCase()}.`)
    if (!conRuc && f.personaIdTipo !== 'innominado' && !String(d.personaRuc || '').trim()) errs.push(`Indicá el documento del ${quien.toLowerCase()}.`)
    if (sub.otro && !String(f.otroDoc || '').trim()) errs.push('Indicá qué documento es.')
    if (esRsp && esFactura && !concepto) errs.push(`Elegí el tipo de ${esCompra ? 'egreso' : 'ingreso'} para el IRP.`)
    if (esCapital && esFactura && distribuido !== neto) errs.push(`La distribución en el Formulario 516 suma ₲ ${gs(distribuido)} y el importe sin IVA es ₲ ${gs(neto)}.`)
    if (!String(d.personaNombre || '').trim()) errs.push(`Escribí el nombre o razón social del ${quien.toLowerCase()}.`)
    if (!totalesDe(d).total) errs.push('Cargá al menos un importe: gravada 10%, gravada 5% o exenta.')
    if (f.moneda !== 'PYG' && !(Number(f.cambio) > 0)) errs.push('Indicá el tipo de cambio.')
    if (!d.cuenta) errs.push('Elegí la cuenta de imputación.')
    if (d.imputaciones.length && repartido !== neto) errs.push(`El reparto en cuentas suma ₲ ${gs(repartido)} y el neto es ₲ ${gs(neto)}.`)
    if (t.asociado && d.asociado && !numeroValido(formatearNumero(d.asociado))) errs.push('La factura asociada tiene el formato 001-001-0000001.')
    if (d.caracter === 'rectificativa' && !numeroValido(formatearNumero(d.asociado))) errs.push('Si es rectificativa, indicá la factura original que corrige (formato 001-001-0000001).')
    if (repetido) errs.push(`Ya está cargado: ${TIPOS[repetido.tipo].label.toLowerCase()} ${repetido.numero} del ${fechaCorta(repetido.fecha)}.`)
    if (t.emitido && sub.timbrado) errs.push(...correlatividad(d, otros, timbradoSel).errores)
    if (errs.length) { setErrores(errs); setTab(errs.length === 1 && errs[0].startsWith('La distribución') ? 'distribucion' : 'encabezado'); return }

    if (conRuc) personas.asegurar(d.personaRuc, d.personaNombre.trim(), esCompra ? 'proveedor' : 'cliente')
    const { fechaTxt, g10, g5, ex, ...resto } = d
    if (irp) {
      Object.assign(resto, {
        imputa: marcas,
        timbrado: sub.timbrado ? resto.timbrado : '',
        conceptoIrp: esRsp ? resto.conceptoIrp : '',
        noGravado: esRsp && !esCompra ? resto.noGravado : 0,
        distribucion: esCapital ? Object.fromEntries(Object.entries(f.distribucion || {}).filter(([, v]) => n0(v))) : {}
      })
      delete resto.egresoIrp
    }
    comprobantes.guardar({
      ...resto,
      personaNombre: d.personaNombre.trim(),
      asociado: d.asociado ? formatearNumero(d.asociado) : '',
      cuentaPago: d.condicion === 'contado' ? d.cuentaPago : null,
      montosOrig: f.moneda === 'PYG' ? null : { g10: n0(g10), g5: n0(g5), ex: n0(ex), ...(irp ? { noGravado: n0(f.noGravado) } : {}) },
      editadoEn: f.id ? new Date().toISOString() : null
    })

    if (!yNuevo) { onCerrar(true); return }
    // guardar y seguir: conserva tipo, fecha, moneda; en ventas también el timbrado
    const base = { ...formVacio(f.tipo, f.fecha), moneda: f.moneda, cambio: f.cambio, tipoTimbrado: f.tipoTimbrado, ...(irp ? { ...camposIrp(contribuyente), imputaA: f.imputaA, subtipo: f.subtipo, comprador: f.comprador, rubroCapital: f.rubroCapital } : {}) }
    if (t.emitido && f.timbrado && sub.timbrado) {
      const [establecimiento, punto] = String(d.numero).split('-')
      base.timbrado = f.timbrado
      base.numero = siguienteNumero(timbradoSel || { numero: f.timbrado, establecimiento, punto, tipo: t.timbradoTipo }, [...otros, { ...resto }])
    }
    setF(base)
    pedidoSifen.current++
    setSifen(null)
    setCargados((n) => n + 1)
    setUltimo(`${d.numero} · ${d.personaNombre.trim()}`)
    cuentaAuto.current = ''
    setSugerido(null)
    setPersonaNueva(false)
    setPorTimbrado(null)
    setTab('encabezado')
    setTimeout(() => (t.emitido ? document.getElementById('lf-persona') : primerCampo.current)?.focus(), 0)
  }

  // Mayús sola (tocar y soltar) guarda; con otra tecla o con el mouse sigue siendo Mayús
  const toqueMayus = useRef(0)
  const guardarRef = useRef(() => {})
  guardarRef.current = () => guardar(!f.id)
  useEffect(() => {
    const baja = (e) => { toqueMayus.current = e.key === 'Shift' && !e.ctrlKey && !e.altKey && !e.metaKey ? (e.repeat ? toqueMayus.current : Date.now()) : 0 }
    const sube = (e) => {
      if (e.key !== 'Shift') return
      const desde = toqueMayus.current
      toqueMayus.current = 0
      if (desde && Date.now() - desde < 2000) guardarRef.current()
    }
    const anular = () => { toqueMayus.current = 0 }
    document.addEventListener('keydown', baja, true)
    document.addEventListener('keyup', sube, true)
    document.addEventListener('pointerdown', anular, true)
    window.addEventListener('blur', anular)
    return () => {
      document.removeEventListener('keydown', baja, true)
      document.removeEventListener('keyup', sube, true)
      document.removeEventListener('pointerdown', anular, true)
      window.removeEventListener('blur', anular)
    }
  }, [])

  // atajos de la ventana
  useEffect(() => {
    const onKey = (e) => {
      const k = String(e.key || '').toLowerCase()
      // que el navegador no use la tecla (Alt+D va a la barra de direcciones) aunque acá no haya pestaña
      if (e.altKey && ['d', 'h', 'i'].includes(k)) e.preventDefault()
      if (e.altKey && k === 'e') { e.preventDefault(); setTab('encabezado') }
      if (e.altKey && k === 'i' && esCapital) { e.preventDefault(); setTab('distribucion') }
      if (e.altKey && k === 'd' && conAsiento) { e.preventDefault(); setTab('debe') }
      if (e.altKey && k === 'h' && conAsiento) { e.preventDefault(); setTab('haber') }
      if (e.altKey && k === 'r') { e.preventDefault(); setTab('registro') }
      if (e.altKey && k === 'g') { e.preventDefault(); guardar(false) }
      if (e.ctrlKey && !e.altKey && !e.repeat && (k === 'enter' || k === 's')) { e.preventDefault(); guardar(!f.id) }
      if (k === 'escape') onCerrar(cargados > 0)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  useEffect(() => { (t.emitido ? document.getElementById('lf-persona') : primerCampo.current)?.focus() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // al cambiar de pestaña con el teclado desaparece el campo enfocado: se enfoca el primero de la nueva
  const tabPrevia = useRef(tab)
  useEffect(() => {
    if (tabPrevia.current === tab) return
    tabPrevia.current = tab
    if (document.activeElement && document.activeElement !== document.body) return
    const campo = panel.current?.querySelector('.lf-body input:not([disabled]):not([hidden]), .lf-body select:not([disabled])')
    ;(campo || panel.current?.querySelector('[role="tab"].is-on'))?.focus()
  }, [tab])

  const TABS = [
    { id: 'encabezado', label: 'Encabezado', tecla: 'E' },
    ...(esCapital ? [{ id: 'distribucion', label: 'Distribución de importes', tecla: 'i', n: Object.values(f.distribucion || {}).filter((v) => n0(v)).length }] : []),
    ...(conAsiento ? [
      { id: 'debe', label: 'Asiento Debe', tecla: 'D', n: lineas.filter((l) => l.debe).length },
      { id: 'haber', label: 'Asiento Haber', tecla: 'H', n: lineas.filter((l) => l.haber).length }
    ] : []),
    { id: 'registro', label: 'Registro', tecla: 'R' }
  ]
  const conTecla = (tb) => {
    const i = tb.label.indexOf(tb.tecla)
    return <span>{tb.label.slice(0, i)}<u>{tb.tecla}</u>{tb.label.slice(i + 1)}</span>
  }
  const mon = MONEDAS.find((m) => m.id === f.moneda)

  /* pestaña de distribución en el Formulario 516 (ganancia de capital) */
  const pestDistribucion = () => {
    const filas = filasCapital(t.lado).filter((r) => r.rubro === Number(f.rubroCapital))
    const poner = (casilla, v) => set({ distribucion: { ...f.distribucion, [casilla]: v } })
    return (
      <div className="lf-asiento">
        <div className="lf-dist__head">
          <label className="q-field">
            <span className="q-label">Rubro del Formulario 516</span>
            <select className="q-input ct-select" value={f.rubroCapital} onChange={(e) => set({ rubroCapital: Number(e.target.value), distribucion: {} })}>
              {RUBROS_CAPITAL.slice(0, esCompra ? 3 : 4).map((r) => <option key={r.id} value={r.id}>{r.id} · {r.label}</option>)}
            </select>
          </label>
          <span className={`lf-reparto__estado ${distribuido === neto && neto ? 'is-ok' : 'is-err'}`}>{gs(distribuido)} / {gs(neto)} {llevaIva ? 'sin IVA' : ''}</span>
        </div>
        <table className="q-table ct-tabla ct-tabla--mini lf-dist">
          <thead><tr><th>Inc.</th><th>Descripción</th><th>Casilla</th><th className="ct-der">{esCompra ? 'Costo' : 'Importe'}</th></tr></thead>
          <tbody>
            {filas.map((r) => (
              <tr key={r.casilla}>
                <td className="ct-mono">{r.rubro}.{r.inc}</td>
                <td className="lf-dist__txt">{r.txt}</td>
                <td className="ct-mono">{r.casilla}</td>
                <td><div className="lf-dist__monto">
                  <MontoInput value={f.distribucion?.[r.casilla] ?? ''} aria-label={`Importe en la casilla ${r.casilla}`} onChange={(v) => poner(r.casilla, v)} />
                  {neto > distribuido && <button type="button" className="am-cuadrar" title="Poner lo que falta" onClick={() => poner(r.casilla, n0(f.distribucion?.[r.casilla]) + neto - distribuido)}><Wand2 size={13} strokeWidth={1.8} /><span className="sr-only">Poner lo que falta en la casilla {r.casilla}</span></button>}
                </div></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )
  }

  /* pestaña de asiento (debe / haber) */
  const ladoAsiento = (lado) => {
    const propias = lineas.filter((l) => (lado === 'debe' ? l.debe : l.haber))
    const editable = ladoNeto(f.tipo) === lado
    const cuentasNeto = new Set(f.imputaciones.length ? f.imputaciones.map((i) => i.cuenta) : [f.cuenta])
    const automaticas = editable ? propias.filter((l) => !cuentasNeto.has(l.cuenta)) : propias
    return (
      <div className="lf-asiento">

        {editable && (
          <section className="lf-reparto" aria-label="Imputación del neto">
            <header className="lf-reparto__head">
              <h3>Neto ₲ {gs(neto)}</h3>
              {f.imputaciones.length ? (
                <button type="button" className="ct-link" onClick={() => setImp([])}>Una sola cuenta</button>
              ) : (
                <button type="button" className="q-btn q-btn--line lf-mini" onClick={() => setImp([{ key: nuevaKey(), cuenta: f.cuenta, monto: neto }, { key: nuevaKey(), cuenta: '', monto: '' }])}>
                  <Split size={14} strokeWidth={1.8} /> Repartir
                </button>
              )}
            </header>
            {!f.imputaciones.length ? (
              <div className="lf-reparto__una">
                <Buscador id="lf-cta-tab" items={opcionesCuenta} valor={f.cuenta} onElegir={(v) => v && set({ cuenta: v })} placeholder="Cuenta de imputación" ariaLabel="Cuenta de imputación" />
                <strong className="ct-num">₲ {gs(neto)}</strong>
              </div>
            ) : (
              <>
                {f.imputaciones.map((i, n) => (
                  <div key={i.key} className="lf-reparto__fila">
                    <Buscador id={`lf-imp-${i.key}`} items={opcionesCuenta} valor={i.cuenta} onElegir={(v) => setImp(f.imputaciones.map((y) => (y.key === i.key ? { ...y, cuenta: v } : y)))} placeholder={`Cuenta ${n + 1}`} ariaLabel={`Cuenta ${n + 1}`} />
                    <MontoInput value={i.monto} aria-label={`Monto de la cuenta ${n + 1}`} onChange={(v) => setImp(f.imputaciones.map((y) => (y.key === i.key ? { ...y, monto: v } : y)))} />
                    <button type="button" className="ct-icon ct-icon--del" onClick={() => setImp(f.imputaciones.filter((y) => y.key !== i.key))} aria-label={`Quitar cuenta ${n + 1}`}><Trash2 size={14} strokeWidth={1.8} /></button>
                  </div>
                ))}
                <div className="lf-reparto__pie">
                  <button type="button" className="ct-link" onClick={() => setImp([...f.imputaciones, { key: nuevaKey(), cuenta: '', monto: neto - repartido > 0 ? neto - repartido : '' }])}>
                    <Plus size={13} strokeWidth={2} /> Agregar cuenta
                  </button>
                  <span className={`lf-reparto__estado ${repartido === neto ? 'is-ok' : 'is-err'}`}>
                    {gs(repartido)} / {gs(neto)}
                  </span>
                  {repartido !== neto && neto - repartido > 0 && f.imputaciones.length > 0 && (
                    <button type="button" className="am-cuadrar" onClick={() => {
                      const ult = f.imputaciones[f.imputaciones.length - 1]
                      setImp(f.imputaciones.map((y) => (y.key === ult.key ? { ...y, monto: n0(y.monto) + (neto - repartido) } : y)))
                    }}><Wand2 size={13} strokeWidth={1.8} /> ₲ {gs(neto - repartido)}</button>
                  )}
                </div>
              </>
            )}
          </section>
        )}

        <table className="q-table ct-tabla ct-tabla--mini lf-asiento__tabla">
          <thead><tr><th>Código</th><th>Cuenta</th><th className="ct-der">{lado === 'debe' ? 'Debe' : 'Haber'}</th><th /></tr></thead>
          <tbody>
            {(editable ? propias : automaticas).map((l, i) => (
              <tr key={i}>
                <td className="ct-mono ct-cod">{l.cuenta}</td>
                <td>{nombreCuenta(l.cuenta)}</td>
                <td className="ct-num">{gs(lado === 'debe' ? l.debe : l.haber)}</td>
                <td />
              </tr>
            ))}
            {!propias.length && <tr><td colSpan={4} className="am-vacio">Sin datos</td></tr>}
          </tbody>
          <tfoot>
            <tr className="ct-total"><td colSpan={2}>Total {lado === 'debe' ? 'Debe' : 'Haber'}</td><td className="ct-num">{gs(propias.reduce((s, l) => s + (lado === 'debe' ? l.debe : l.haber), 0))}</td><td /></tr>
          </tfoot>
        </table>
      </div>
    )
  }

  return createPortal(
    <div className="q-content am-overlay lf-overlay" role="presentation">
      <div className="am-modal lf-modal" role="dialog" aria-modal="true" aria-labelledby="lf-titulo" ref={panel}>
        <header className="am-modal__head">
          <div>
            <h2 id="lf-titulo" className="am-modal__title">{f.id ? 'Modificar' : 'Registrar'} {irp && esFactura ? (esCompra ? 'egreso' : 'ingreso') : t.label.toLowerCase()}</h2>
            {cargados > 0 && <p className="am-modal__eyebrow lf-ultimo" role="status"><Check size={13} strokeWidth={2.4} aria-hidden="true" /> {cargados} {cargados === 1 ? 'guardado' : 'guardados'} · último {ultimo}</p>}
          </div>
          <button type="button" className="q-ghost-icon" onClick={() => onCerrar(cargados > 0)} aria-label="Cerrar"><X size={18} strokeWidth={1.7} /></button>
        </header>

        <div className="am-tabs" role="tablist">
          {TABS.map((tb) => (
            <button key={tb.id} type="button" role="tab" aria-selected={tab === tb.id} className={tab === tb.id ? 'is-on' : ''} onClick={() => setTab(tb.id)}>
              {conTecla(tb)}{tb.n !== undefined && <span className="am-tabs__n">{tb.n}</span>}
            </button>
          ))}
        </div>

        <div className="am-modal__body lf-body">
          {tab === 'encabezado' && (
            <div className="lf-cab">
              <div className="lf-campos">
                {/* CDC: pegar y listo */}
                {sub.cdc && <div className="lf-cdc">
                  <label className="q-label" htmlFor="lf-cdc">CDC</label>
                  <div className="lf-cdc__row">
                    <ScanLine size={16} strokeWidth={1.8} aria-hidden="true" className="lf-cdc__ico" />
                    <input
                      id="lf-cdc" ref={primerCampo} className="q-input q-input--num lf-cdc__input" inputMode="numeric" autoComplete="off"
                      value={formatearCDC(f.cdc)} placeholder=""
                      data-nav
                      onChange={(e) => {
                        const d = e.target.value.replace(/\D/g, '').slice(0, 44)
                        if (d === f.cdc) return
                        pedidoSifen.current++
                        setSifen(null)
                        set({ cdc: d })
                        if (d.length === 44) aplicarCDC(d)
                      }}
                      onKeyDown={(e) => {
                        if (e.key !== 'Enter') return
                        e.preventDefault()
                        // ya traída o en camino: Enter sólo avanza; si falló, vuelve a consultar
                        if (!f.cdc || ['ok', 'cargando'].includes(sifen?.estado) || !aplicarCDC(f.cdc)) siguiente(e.currentTarget)
                      }}
                    />
                    {leerCDC(f.cdc) && <span className="lf-cdc__ok"><BadgeCheck size={15} strokeWidth={1.9} /> Leído</span>}
                    <button type="button" className="q-btn q-btn--line lf-mini" onClick={() => archivoXml.current?.click()} disabled={sifen?.estado === 'cargando'}>
                      <Upload size={14} strokeWidth={1.8} /> Cargar XML
                    </button>
                    <input ref={archivoXml} type="file" accept=".xml,text/xml,application/xml" hidden aria-label="XML de la factura electrónica"
                      onChange={(e) => { const a = e.target.files?.[0]; e.target.value = ''; cargarXml(a) }} />
                  </div>
                  {sifen && (
                    <div className={`lf-sifen is-${sifen.estado}`} role="status">
                      <span>{sifen.texto}</span>
                      {sifen.avisos.map((a) => <small key={a}>{a}</small>)}
                    </div>
                  )}
                </div>}

                <div className="lf-grid">
                  <div className="q-field">
                    <label className="q-label" htmlFor="lf-tipo">Tipo de doc.</label>
                    <select id="lf-tipo" className="q-input ct-select" value={f.tipo} disabled={!!f.id || tipos.length === 1} {...nav}
                      onChange={(e) => { const tp = e.target.value; set({ tipo: tp, cuenta: f.cuenta === TIPOS[f.tipo].cuenta ? TIPOS[tp].cuenta : f.cuenta, ...(TIPOS[tp].emitido ? { timbrado: '', numero: '' } : {}) }) }}>
                      {tipos.map((id) => <option key={id} value={id}>{TIPOS[id].label}</option>)}
                    </select>
                  </div>
                  {irp && esFactura && (
                    <div className="q-field">
                      <label className="q-label" htmlFor="lf-sub">Documento</label>
                      <select id="lf-sub" className="q-input ct-select" value={sub.id} onChange={(e) => ponerSubtipo(e.target.value)} {...nav}>
                        {SUBTIPOS[f.tipo].map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                      </select>
                    </div>
                  )}
                  {irp && (
                    <div className="q-field">
                      <label className="q-label" htmlFor="lf-imputa">Imputa a</label>
                      <select id="lf-imputa" className="q-input ct-select" value={f.imputaA} onChange={(e) => set({ imputaA: e.target.value })} {...nav}>
                        {imputacionesPara(impuestos).filter((o) => !sub.soloIrp || !o.id.includes('iva') || o.id === f.imputaA).map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                      </select>
                    </div>
                  )}
                  {sub.timbrado && <div className="q-field">
                    <label className="q-label" htmlFor="lf-caracter">Carácter</label>
                    <select id="lf-caracter" className="q-input ct-select" value={f.caracter || 'original'} onChange={(e) => set({ caracter: e.target.value })} {...nav}>
                      {CARACTER.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                    </select>
                  </div>}
                  {irp && esCompra && (
                    <div className="q-field">
                      <label className="q-label" htmlFor="lf-comprador">Comprador</label>
                      <select id="lf-comprador" className="q-input ct-select" value={f.comprador || ''} onChange={(e) => set({ comprador: e.target.value })} {...nav}>
                        <option value="">El contribuyente</option>
                        {dependientes.items.map((p) => <option key={p.id} value={p.id}>{p.nombre} · {p.parentesco}</option>)}
                      </select>
                    </div>
                  )}
                  {esRsp && (
                    <div className={`q-field ${esCompra && sub.timbrado ? 'lf-span-3' : 'lf-span-4'}`}>
                      <label className="q-label" htmlFor="lf-concepto">Tipo de {esCompra ? 'egreso' : 'ingreso'}</label>
                      <select id="lf-concepto" className="q-input ct-select" value={f.conceptoIrp || ''} onChange={(e) => set({ conceptoIrp: e.target.value })} {...nav}>
                        <option value="">Elegí…</option>
                        {esCompra
                          ? EGRESOS.map((g) => <optgroup key={g.grupo} label={g.grupo}>{g.items.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</optgroup>)
                          : INGRESOS.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
                      </select>
                      {concepto && <small className="ct-hint">{[casillaTxt, concepto.ayuda].filter(Boolean).join(' ')}</small>}
                    </div>
                  )}
                  {esRsp && esCompra && concepto?.elige && (
                    <div className="q-field lf-span-2">
                      <label className="q-label" htmlFor="lf-destino">Destino</label>
                      <select id="lf-destino" className="q-input ct-select" value={f.destinoIrp || 'personal'} onChange={(e) => set({ destinoIrp: e.target.value })} {...nav}>
                        <option value="personal">Personal o familiar (casilla 16)</option>
                        <option value="actividad">De la actividad gravada (casilla 15)</option>
                      </select>
                    </div>
                  )}
                  {sub.otro && (
                    <div className="q-field lf-span-2">
                      <label className="q-label" htmlFor="lf-otro">Qué documento es</label>
                      <input id="lf-otro" className="q-input" value={f.otroDoc || ''} onChange={(e) => set({ otroDoc: e.target.value })} {...nav} />
                    </div>
                  )}
                  {sub.cuenta && (
                    <>
                      <div className="q-field lf-span-2">
                        <label className="q-label" htmlFor="lf-nrocta">Nro. de cuenta</label>
                        <input id="lf-nrocta" className="q-input q-input--num" value={f.nroCuenta || ''} onChange={(e) => set({ nroCuenta: e.target.value })} {...nav} />
                      </div>
                      <div className="q-field lf-span-2">
                        <label className="q-label" htmlFor="lf-inst">Institución</label>
                        <input id="lf-inst" className="q-input" value={f.institucion || ''} onChange={(e) => set({ institucion: e.target.value })} {...nav} />
                      </div>
                    </>
                  )}
                  {esCompra && llevaIva && (
                    <div className="q-field">
                      <label className="q-label" htmlFor="lf-gasto" title={TIPOS_GASTO.find((g) => g.id === (f.gasto || 'directo'))?.ayuda}>{irp ? 'Formulario 120' : 'Tipo de gasto'}</label>
                      <select id="lf-gasto" className="q-input ct-select" value={f.gasto || 'directo'} onChange={(e) => set({ gasto: e.target.value })} {...nav}>
                        {TIPOS_GASTO.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}
                      </select>
                    </div>
                  )}
                  {sub.timbrado && <>
                  <div className="q-field">
                    <label className="q-label" htmlFor="lf-tt">Tipo timbrado</label>
                    <select id="lf-tt" className="q-input ct-select" value={f.tipoTimbrado} onChange={(e) => set({ tipoTimbrado: e.target.value })} {...nav}>
                      {TIPOS_TIMB.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                    </select>
                  </div>
                  <div className="q-field">
                    <label className="q-label" htmlFor="lf-timbrado">Timbrado</label>
                    {t.emitido && misTimbrados.length > 0 ? (
                      <select id="lf-timbrado" className="q-input ct-select" value={timbradoSel?.id || (f.timbrado ? 'otro' : '')} onChange={(e) => elegirTimbradoPropio(e.target.value)} {...nav}>
                        <option value="">Elegí…</option>
                        {f.timbrado && !timbradoSel && <option value="otro">{f.timbrado} · sin registrar</option>}
                        {misTimbrados.map((m) => <option key={m.id} value={m.id}>{m.numero} · {m.establecimiento}-{m.punto}{timbradoVigente(m, f.fecha || hoyISO()) ? '' : ' (vencido)'}</option>)}
                      </select>
                    ) : (
                      <input id="lf-timbrado" className={`q-input q-input--num ${timbradoDeOtro ? 'is-warn' : ''}`} inputMode="numeric" maxLength={8} value={f.timbrado} placeholder="12345678"
                        onChange={(e) => {
                          const v = e.target.value.replace(/\D/g, '').slice(0, 8)
                          set({ timbrado: v })
                          timbradoEscrito.current = v
                          if (v.length === 8) aplicarTimbrado(v)
                        }} {...nav} />
                    )}
                  </div>
                  </>}
                  <div className={`q-field ${t.emitido && !irp ? 'lf-span-2' : ''}`}>
                    <label className="q-label" htmlFor="lf-numero">{f.tipo.startsWith('nc') ? 'Nota de crédito' : f.tipo.startsWith('nd') ? 'Nota de débito' : sub.id === 'factura' ? 'Factura' : 'Comprobante'} Nº</label>
                    <input id="lf-numero" className={`q-input q-input--num ${repetido || correl.errores.length ? 'is-invalid' : ''}`} value={f.numero} placeholder={sub.timbrado ? '001-001-0000001' : ''}
                      inputMode="numeric" autoComplete="off"
                      onChange={(e) => set({ numero: sub.timbrado ? mascaraNumero(e.target.value, f.numero, e.target.selectionStart === e.target.value.length) : e.target.value })} onBlur={() => set({ numero: doc.numero })}
                      data-nav onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); set({ numero: doc.numero }); siguiente(e.currentTarget) } }} />
                    {correl.ultima && <small className="ct-hint">Última: {correl.ultima.numero} del {fechaCorta(correl.ultima.fecha)}</small>}
                  </div>

                  {irp && (
                    <div className="q-field">
                      <label className="q-label" htmlFor="lf-idtipo">Identificación</label>
                      <select id="lf-idtipo" className="q-input ct-select" value={f.personaIdTipo || 'ruc'} {...nav}
                        onChange={(e) => { setPersonaNueva(false); setPorTimbrado(null); set({ personaIdTipo: e.target.value, personaRuc: e.target.value === 'innominado' ? 'X' : '', personaNombre: e.target.value === 'innominado' ? 'Sin nombre' : '' }) }}>
                        {IDENTIFICACIONES.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                      </select>
                    </div>
                  )}
                  {!conRuc && (
                    <>
                      <div className="q-field">
                        <label className="q-label" htmlFor="lf-docid">Número</label>
                        <input id="lf-docid" className="q-input q-input--num" value={f.personaRuc} disabled={f.personaIdTipo === 'innominado'} onChange={(e) => set({ personaRuc: e.target.value.trim() })} {...nav} />
                      </div>
                      <div className="q-field lf-span-2">
                        <label className="q-label" htmlFor="lf-docnom">{quien}</label>
                        <input id="lf-docnom" className="q-input" value={f.personaNombre} onChange={(e) => set({ personaNombre: e.target.value })} {...nav} />
                      </div>
                    </>
                  )}
                  {conRuc && <div className="q-field lf-span-3">
                    <label className="q-label" htmlFor="lf-persona">{quien}</label>
                    <Buscador
                      id="lf-persona"
                      items={opcionesPersona}
                      valor={f.personaRuc}
                      onElegir={elegirPersona}
                      onEnterVacio={rucLibre}
                      dnit
                      onTexto={() => { setPersonaNueva(false); setPorTimbrado(null) }}
                      placeholder="RUC o nombre"
                      ariaLabel={quien}
                      inputProps={{ 'data-nav': true }}
                    />
                    {f.personaRuc && rucInfo.formato && !rucInfo.valido && <small className="ct-hint is-warn">DV {rucInfo.esperado}</small>}
                    {porTimbrado && f.personaRuc === porTimbrado.ruc && (
                      <small className={`ct-hint lf-portimb ${porTimbrado.otros.length ? 'is-warn' : ''}`}>
                        <Sparkles size={12} strokeWidth={1.8} aria-hidden="true" />
                        {porTimbrado.otros.length
                          ? ` Por el timbrado (también figura con ${porTimbrado.otros.map((o) => o.nombre).join(', ')}).`
                          : porTimbrado.compartido
                            ? ` Por el timbrado ${f.timbrado}, visto en ${porTimbrado.usos} ${porTimbrado.usos === 1 ? 'conciliación' : 'conciliaciones'} RG90 de Quadra.`
                            : ` Por el timbrado ${f.timbrado}, usado en ${porTimbrado.usos} ${porTimbrado.usos === 1 ? 'carga' : 'cargas'}.`}
                        {' '}<a href={DNIT_VALIDEZ} target="_blank" rel="noreferrer" className="ct-link">Verificar en la DNIT</a>
                      </small>
                    )}
                  </div>}
                  <div className="q-field">
                    <label className="q-label" htmlFor="lf-fecha">Fecha</label>
                    <input id="lf-fecha" className="q-input q-input--num" value={f.fechaTxt} placeholder="dd/mm/aaaa" autoComplete="off"
                      onChange={(e) => set({ fechaTxt: e.target.value, fecha: fechaRapida(e.target.value, ejercicio, mesRef || mesActual()) || '' })}
                      onBlur={(e) => fijarFecha(e.target.value)}
                      data-nav onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); fijarFecha(e.currentTarget.value); siguiente(e.currentTarget) } }} />
                  </div>

                  {personaNueva && (
                    <div className="q-field lf-span-4 lf-nueva">
                      <label className="q-label" htmlFor="lf-nombre">Razón social</label>
                      <input id="lf-nombre" className="q-input" value={f.personaNombre} onChange={(e) => set({ personaNombre: e.target.value })} {...nav} />
                    </div>
                  )}

                  <div className="q-field">
                    <span className="q-label" id="lf-cond-l">Condición</span>
                    <button type="button" id="lf-cond" className="lf-toggle" aria-labelledby="lf-cond-l" aria-pressed={f.condicion === 'credito'}
                      onClick={() => set({ condicion: f.condicion === 'contado' ? 'credito' : 'contado' })}
                      data-nav
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') { e.preventDefault(); siguiente(e.currentTarget) }
                        if (['ArrowLeft', 'ArrowRight'].includes(e.key)) { e.preventDefault(); set({ condicion: f.condicion === 'contado' ? 'credito' : 'contado' }) }
                      }}>
                      <span className={f.condicion === 'contado' ? 'is-on' : ''}>Contado</span>
                      <span className={f.condicion === 'credito' ? 'is-on' : ''}>Crédito</span>
                    </button>
                  </div>
                  {!conAsiento ? null : f.condicion === 'contado' ? (
                    <div className="q-field">
                      <label className="q-label" htmlFor="lf-pago">{esCompra ? 'Pagado desde' : 'Cobrado en'}</label>
                      <select id="lf-pago" className="q-input ct-select" value={f.cuentaPago} onChange={(e) => set({ cuentaPago: e.target.value })} {...nav}>
                        {imputables.filter((c) => c.codigo.startsWith('1.1.01.')).map((c) => <option key={c.codigo} value={c.codigo}>{c.nombre}</option>)}
                      </select>
                    </div>
                  ) : <div className="q-field lf-credito"><span className="q-label">Cuenta</span><span className="lf-credito__txt">{nombreCuenta(esCompra ? CTA.PROVEEDORES : CTA.DEUDORES)}</span></div>}
                  <div className="q-field">
                    <label className="q-label" htmlFor="lf-moneda">Moneda</label>
                    <select id="lf-moneda" className="q-input ct-select" value={f.moneda} onChange={(e) => { set({ moneda: e.target.value, cambio: e.target.value === 'PYG' ? 1 : '' }); setCotizando('') }} {...nav}>
                      {MONEDAS.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                    </select>
                  </div>
                  <div className="q-field">
                    <label className="q-label" htmlFor="lf-cambio">Cambio</label>
                    <div className="lf-cambio">
                      <input id="lf-cambio" className="q-input q-input--num" inputMode="decimal" value={f.moneda === 'PYG' ? 1 : f.cambio} disabled={f.moneda === 'PYG'}
                        onChange={(e) => set({ cambio: e.target.value.replace(',', '.') })} {...nav} />
                      {f.moneda !== 'PYG' && (
                        <button type="button" className="ct-icon" onClick={traerCotizacion} title="Traer cotización de la DNIT" aria-label="Traer cotización de la DNIT"><RefreshCw size={14} strokeWidth={1.8} /></button>
                      )}
                    </div>
                    {cotizando && <small className="ct-hint">{cotizando}</small>}
                  </div>

                  {!sub.unico && <>
                  <div className="q-field">
                    <label className="q-label" htmlFor="lf-g10">Grav. 10%</label>
                    <MontoInput id="lf-g10" value={f.g10} onChange={(v) => set({ g10: v })} {...nav} />
                  </div>
                  <div className="q-field">
                    <label className="q-label" htmlFor="lf-g5">Grav. 5%</label>
                    <MontoInput id="lf-g5" value={f.g5} onChange={(v) => set({ g5: v })} {...nav} />
                  </div>
                  </>}
                  <div className="q-field">
                    <label className="q-label" htmlFor="lf-ex">{sub.unico ? (esRsp && !esCompra ? 'Ingreso gravado' : 'Importe') : 'Exentas'}</label>
                    <MontoInput id="lf-ex" value={f.ex} onChange={(v) => set({ ex: v })} {...nav} />
                  </div>
                  {esRsp && !esCompra && casillasIngreso(f).exonerado && (
                    <div className="q-field">
                      <label className="q-label" htmlFor="lf-ng">No gravado por el IRP</label>
                      <MontoInput id="lf-ng" value={f.noGravado ?? ''} onChange={(v) => set({ noGravado: v })} {...nav} />
                    </div>
                  )}
                  {(t.asociado || f.caracter === 'rectificativa') ? (
                    <div className="q-field">
                      <label className="q-label" htmlFor="lf-asoc">{t.asociado ? 'Factura asociada' : 'Factura original que rectifica'}</label>
                      <input id="lf-asoc" className="q-input q-input--num" value={f.asociado} placeholder="001-001-0000001" onChange={(e) => set({ asociado: mascaraNumero(e.target.value, f.asociado, e.target.selectionStart === e.target.value.length) })} onBlur={() => set({ asociado: completarNumero(f.asociado, prefijoNumero) })} {...nav} />
                    </div>
                  ) : irp ? null : <div className="lf-hueco" />}

                  {conAsiento && <div className="q-field lf-media">
                    <label className="q-label" htmlFor="lf-cuenta">Cuenta</label>
                    {f.imputaciones.length ? (
                      <button type="button" className="q-input lf-repartida" onClick={() => setTab(ladoNeto(f.tipo))} data-nav onKeyDown={alEnter}>
                        {f.imputaciones.map((i) => i.cuenta).filter(Boolean).join(' · ')}
                      </button>
                    ) : (
                      <Buscador id="lf-cuenta" items={opcionesCuenta} valor={f.cuenta}
                        onElegir={(v) => { if (v) { set({ cuenta: v }); setTimeout(() => siguiente(document.getElementById('lf-cuenta')), 0) } }}
                        onEnterVacio={() => siguiente(document.getElementById('lf-cuenta'))}
                        placeholder="Código o nombre" ariaLabel="Cuenta de imputación" inputProps={{ 'data-nav': true }} />
                    )}
                  </div>}
                  <div className={`q-field ${conAsiento ? 'lf-media' : 'lf-span-4'}`}>
                    <label className="q-label" htmlFor="lf-obs">Observación</label>
                    <input id="lf-obs" className="q-input" value={f.concepto} onChange={(e) => set({ concepto: e.target.value })} {...nav} />
                  </div>
                </div>
              </div>

              {/* previsualización del comprobante, para controlar antes de guardar */}
              <div className="lf-lado">
              <aside className="lf-liq lf-ticket" aria-label="Control del comprobante">
                <p className="lf-ticket__cab">{irp && esFactura && sub.id !== 'factura' ? etiquetaDoc(f) : t.label}</p>
                <div className="lf-ticket__razon">
                  <b>{esCompra ? 'Razón social' : 'Cliente'}</b>
                  <strong className={f.personaNombre ? '' : 'is-vacio'}>{f.personaNombre || '—'}</strong>
                </div>
                <dl className="lf-ticket__datos">
                  <div><dt>{conRuc && (!f.personaIdTipo || f.personaIdTipo === 'ruc') ? 'RUC' : 'Documento'}</dt><dd>{f.personaRuc || '—'}</dd></div>
                  <div><dt>Fecha</dt><dd>{f.fecha ? fechaCorta(f.fecha) : '—'}</dd></div>
                  {sub.timbrado && <div><dt>Timbrado</dt><dd>{f.timbrado || '—'}</dd></div>}
                  <div><dt>{esFactura && sub.id === 'factura' ? 'Factura Nº' : 'Número'}</dt><dd>{doc.numero || '—'}</dd></div>
                  <div><dt>Condición</dt><dd>{f.condicion === 'credito' ? 'Crédito' : 'Contado'}</dd></div>
                  {conAsiento && !f.imputaciones.length && f.cuenta && <div className="lf-ticket__cta"><dt>Cuenta</dt><dd>{nombreCuenta(f.cuenta)}</dd></div>}
                </dl>
                <dl className="lf-ticket__montos">
                  <div><dt>Gravado 10%</dt><dd>{gs(x.base10)}</dd></div>
                  <div><dt>IVA 10%</dt><dd>{gs(x.iva10)}</dd></div>
                  <div><dt>Gravado 5%</dt><dd>{gs(x.base5)}</dd></div>
                  <div><dt>IVA 5%</dt><dd>{gs(x.iva5)}</dd></div>
                  <div><dt>Exentas</dt><dd>{gs(x.ex)}</dd></div>
                  <div className="lf-liq__iva"><dt>Total IVA</dt><dd>{gs(x.iva10 + x.iva5)}</dd></div>
                </dl>
                <div className="lf-liq__total">
                  <span>Total {f.moneda !== 'PYG' ? 'en guaraníes' : ''}</span>
                  <strong className="ct-num">₲ {gs(x.total)}</strong>
                  {f.moneda !== 'PYG' && <small className="ct-num">{mon.corto} {(n0(f.g10) + n0(f.g5) + n0(f.ex)).toLocaleString('es-PY')} × {f.cambio || 0}</small>}
                </div>
              </aside>
                {sugerido && (
                  <p className="lf-memoria"><Sparkles size={13} strokeWidth={1.8} aria-hidden="true" /> Datos de la factura {sugerido.numero}</p>
                )}
                {irp && esCompra && !llevaIva && x.iva10 + x.iva5 > 0 && <p className="lf-memoria">El IVA no es crédito fiscal: se suma al egreso.</p>}
                {esCapital && neto > 0 && distribuido !== neto && <p className="lf-alerta"><AlertTriangle size={13} strokeWidth={2} aria-hidden="true" /> Falta distribuir ₲ {gs(neto - distribuido)} en el Formulario 516.</p>}
                {alertasIrp.map((a) => <p key={a} className="lf-alerta"><AlertTriangle size={13} strokeWidth={2} aria-hidden="true" /> {a}</p>)}
                {repetido && <p className="lf-alerta is-err"><AlertTriangle size={13} strokeWidth={2} aria-hidden="true" /> Ya cargaste este número el {fechaCorta(repetido.fecha)}.</p>}
                {timbradoDeOtro && <p className="lf-alerta"><AlertTriangle size={13} strokeWidth={2} aria-hidden="true" /> El timbrado {f.timbrado} ya figura con otro RUC ({timbradoDeOtro.personaNombre}). Revisalo.</p>}
                {f.fecha && !f.fecha.startsWith(String(ejercicio)) && <p className="lf-alerta is-err"><AlertTriangle size={13} strokeWidth={2} aria-hidden="true" /> La fecha está fuera del ejercicio {ejercicio}.</p>}
                {correl.errores.map((e) => <p key={e} className="lf-alerta is-err"><AlertTriangle size={13} strokeWidth={2} aria-hidden="true" /> {e}</p>)}
                {correl.avisos.map((e) => <p key={e} className="lf-alerta"><AlertTriangle size={13} strokeWidth={2} aria-hidden="true" /> {e}</p>)}
              </div>
            </div>
          )}
          {tab === 'distribucion' && esCapital && pestDistribucion()}
          {tab === 'debe' && ladoAsiento('debe')}
          {tab === 'haber' && ladoAsiento('haber')}
          {tab === 'registro' && <InfoCarga doc={f} />}
        </div>

        {errores.length > 0 && (
          <div className="am-error" role="alert">
            <AlertTriangle size={18} strokeWidth={2} aria-hidden="true" />
            <ul>{errores.map((e) => <li key={e}>{e}</li>)}</ul>
          </div>
        )}

        <footer className="am-modal__foot">
          <p className="am-atajos"><kbd>Enter</kbd> siguiente campo · <kbd>⇧ Shift</kbd> o <kbd>Ctrl S</kbd> {f.id ? 'guardar' : 'guardar y cargar otra'} · <kbd>Alt G</kbd> guardar y cerrar · <kbd>Esc</kbd> salir</p>
          <button type="button" className="q-btn q-btn--line" onClick={() => onCerrar(cargados > 0)}><X size={15} strokeWidth={1.8} /> Cancelar</button>
          {!f.id && <button type="button" className="q-btn q-btn--line" onClick={() => guardar(true)} title="Shift (tocar y soltar) o Ctrl+S"><Zap size={15} strokeWidth={1.8} /> Guardar y otro</button>}
          <button type="button" className="q-btn q-btn--primary" onClick={() => guardar(false)}><Check size={15} strokeWidth={2} /> <span><u>G</u>uardar</span></button>
        </footer>
      </div>
    </div>,
    document.querySelector('.q-app') || document.body
  )
}

/* ── grilla del libro ───────────────────────────────────────── */

const COLUMNAS = [
  { id: 'numero', label: 'Factura', valor: (r) => r.d.numero, cls: 'ct-mono' },
  { id: 'timbrado', label: 'Timbrado', valor: (r) => r.d.timbrado, cls: 'ct-mono' },
  { id: 'tipo', label: 'Tipo', valor: (r) => etiquetaDoc(r.d) },
  { id: 'caracter', label: 'Carácter', valor: (r) => etiquetaCaracter(r.d) },
  { id: 'gasto', label: 'Gasto', valor: (r) => (TIPOS[r.d.tipo].lado === 'compra' ? etiquetaGasto(r.d.gasto || 'directo') : '—') },
  { id: 'concepto', label: 'Concepto IRP', valor: (r) => r.concepto },
  { id: 'fecha', label: 'Fecha', valor: (r) => r.d.fecha, cls: 'ct-mono' },
  { id: 'ruc', label: 'RUC', valor: (r) => r.d.personaRuc, cls: 'ct-mono' },
  { id: 'nombre', label: null, valor: (r) => r.d.personaNombre },
  { id: 'cond', label: 'C.V.', valor: (r) => r.d.condicion },
  { id: 'moneda', label: 'Mon.', valor: (r) => r.d.moneda || 'PYG' },
  { id: 'iva', label: 'IVA', valor: (r) => r.iva, num: true },
  { id: 'total', label: 'Total', valor: (r) => r.total, num: true },
  { id: 'cdc', label: 'CDC', valor: (r) => (r.d.cdc ? 1 : 0) }
]

export default function RegistroFiscal({ titulo, lede, tipos, libro = false }) {
  const { comprobantes, ejercicio, contribuyente, personas } = useContable()
  const irp = cargaIrp(contribuyente)
  const impuestos = contribuyente.impuestos || []
  const lado = TIPOS[tipos[0]].lado
  const esCompra = lado === 'compra'
  const [mes, setMes] = useState(() => (String(new Date().getFullYear()) === String(ejercicio) ? mesActual() : ''))
  const [busca, setBusca] = useState('')
  const [orden, setOrden] = useState({ campo: 'fecha', dir: 1 })
  const [filtroTipo, setFiltroTipo] = useState('todos')
  const [soloPendientes, setSoloPendientes] = useState(false)
  const [masivo, setMasivo] = useState('')
  const [selId, setSelId] = useState(null)
  const [modal, setModal] = useState(null)
  const [aviso, setAviso] = useState(null)
  const buscaRef = useRef(null)
  const archivoRef = useRef(null)

  const q = normalizar(busca)
  const filas = useMemo(() => comprobantes.items
    .filter((d) => tipos.includes(d.tipo) && String(d.fecha || '').startsWith(mes ? `${ejercicio}-${mes}` : String(ejercicio)))
    .filter((d) => filtroTipo === 'todos' || d.tipo.split('-')[0] === filtroTipo)
    .filter((d) => !soloPendientes || sinClasificar(d, impuestos))
    .filter((d) => !q || normalizar(`${d.numero} ${d.timbrado} ${d.personaRuc} ${d.personaNombre} ${d.concepto || ''} ${d.cdc || ''}`).includes(q))
    .map((d) => {
      const s = TIPOS[d.tipo].signo
      const x = totalesDe(d)
      const conIva = !irp || !d.imputaA || Boolean(d.imputa?.iva)
      const dest = irp ? destinoIrp(d, impuestos) : null
      const concepto = !irp ? '' : dest === 'rgc' ? (hayDistribucion(d) ? `Capital · cas. ${Object.keys(d.distribucion).join(', ')}` : 'Capital · sin distribuir')
        : dest === 'rsp' ? etiquetaConcepto(d) : d.imputa?.ninguno ? 'No imputa' : d.imputa?.ire ? 'IRE' : 'Solo IVA'
      return { d, s, x, concepto, iva: conIva ? s * (x.iva10 + x.iva5) : 0, total: s * x.total }
    }), [comprobantes.items, tipos, ejercicio, mes, q, filtroTipo, soloPendientes, irp, contribuyente]) // eslint-disable-line react-hooks/exhaustive-deps

  const cols = COLUMNAS.filter((c) => (c.id === 'concepto' ? irp : c.id === 'gasto' ? esCompra && !irp : c.id !== 'caracter' || !irp))
  const pendientes = irp ? comprobantes.items.filter((d) => tipos.includes(d.tipo) && String(d.fecha || '').startsWith(mes ? `${ejercicio}-${mes}` : String(ejercicio)) && sinClasificar(d, impuestos)).length : 0
  const clasificables = irp ? filas.filter((r) => sinClasificar(r.d, impuestos) && destinoIrp(r.d, impuestos) === 'rsp') : []
  const clasificar = () => {
    const c = conceptoPorId(masivo, lado)
    if (!c || !clasificables.length) return
    if (!window.confirm(`¿Clasificar ${clasificables.length} ${clasificables.length === 1 ? 'comprobante' : 'comprobantes'} como «${c.label}»?`)) return
    clasificables.forEach(({ d }) => {
      const imputaA = imputacionDe(d, impuestos)
      comprobantes.guardar({ ...d, ...(imputaA ? { imputaA } : {}), conceptoIrp: masivo })
    })
    setAviso({ tono: 'ok', texto: `${clasificables.length} clasificados.` })
    setMasivo('')
    setSoloPendientes(false)
  }

  const col = COLUMNAS.find((c) => c.id === orden.campo)
  const ordenadas = filas.slice().sort((a, b) => {
    const va = col.valor(a)
    const vb = col.valor(b)
    const v = typeof va === 'number' ? va - vb : String(va || '').localeCompare(String(vb || ''))
    return (v || (a.d.fecha || '').localeCompare(b.d.fecha || '') || (a.d.numero || '').localeCompare(b.d.numero || '')) * orden.dir
  })

  const tot = filas.reduce((t, r) => ({
    iva: t.iva + r.iva,
    base10: t.base10 + r.s * r.x.base10, iva10: t.iva10 + r.s * r.x.iva10, base5: t.base5 + r.s * r.x.base5,
    iva5: t.iva5 + r.s * r.x.iva5, ex: t.ex + r.s * r.x.ex, total: t.total + r.total
  }), { iva: 0, base10: 0, iva10: 0, base5: 0, iva5: 0, ex: 0, total: 0 })

  const sel = filas.find((r) => r.d.id === selId)?.d || null
  const sinTimbrado = filas.filter((r) => !r.d.timbrado && subtipoDe(r.d).timbrado).length

  const fechaDefecto = () => {
    const hoy = hoyISO()
    if (hoy.startsWith(String(ejercicio)) && (!mes || hoy.slice(5, 7) === mes)) return hoy
    return mes ? `${ejercicio}-${mes}-01` : ''
  }

  const nuevo = () => { setAviso(null); setModal({ ...formVacio(tipos[0], fechaDefecto()), ...(irp ? camposIrp(contribuyente) : {}) }) }
  const modificar = (d = sel) => { if (d) { setAviso(null); setModal(formDesdeDoc(d, contribuyente)) } }
  const eliminar = () => {
    if (!sel) return
    if (window.confirm(`¿Eliminar ${TIPOS[sel.tipo].label.toLowerCase()} ${sel.numero} de ${sel.personaNombre}? También se quita su asiento del Diario y del Mayor.`)) {
      comprobantes.eliminar(sel.id)
      setSelId(null)
      setAviso({ tono: 'ok', texto: 'Eliminado.' })
    }
  }

  const recordarCuenta = useCuentaHabitual()

  const importar = async (file, origen) => {
    if (!file) return
    try {
      const r = await leerLibro(file, { lado, tipos, ejercicio, existentes: comprobantes.items, recordarCuenta, irp: irp ? impuestos : null })
      r.docs.forEach((d) => {
        if (!d.personaIdTipo) personas.asegurar(d.personaRuc, d.personaNombre, esCompra ? 'proveedor' : 'cliente')
        comprobantes.guardar(d)
      })
      const partes = [`${r.docs.length} importados`]
      if (r.duplicados) partes.push(`${r.duplicados} duplicados omitidos`)
      // lo importado ya está emitido: no se bloquea, pero se avisa lo que no es correlativo
      const todos = [...comprobantes.items, ...r.docs.map((d, i) => ({ ...d, id: `imp-${i}` }))]
      const noCorrelativas = r.docs.map((d, i) => correlatividad({ ...d, id: `imp-${i}` }, todos).errores[0]).filter(Boolean)
      if (noCorrelativas.length) r.errores.push(...noCorrelativas)
      setAviso({
        tono: r.errores.length ? (r.docs.length ? 'warn' : 'err') : 'ok',
        texto: `${partes.join(' · ')}${r.errores.length ? ` · ${r.errores.length} para revisar:` : ''}`,
        lista: r.errores.slice(0, 12)
      })
    } catch (err) {
      setAviso({ tono: 'err', texto: err.message || 'No pude leer el archivo.' })
    }
    if (archivoRef.current) archivoRef.current.value = ''
  }
  const [origenImport, setOrigenImport] = useState('Excel')
  const abrirImport = (origen) => { setOrigenImport(origen); archivoRef.current?.click() }

  const exportar = () => {
    const cab = ['Fecha', 'Tipo', 'Timbrado', 'Número', 'RUC', esCompra ? 'Proveedor' : 'Cliente', 'Condición', 'Moneda', 'Gravada 10%', 'IVA 10%', 'Gravada 5%', 'IVA 5%', 'Exenta', 'Total', 'Cuenta', 'CDC', 'Carácter', 'Tipo de gasto', ...(irp ? ['Documento', 'Concepto IRP'] : [])]
    const data = ordenadas.map((r) => [fechaCorta(r.d.fecha), TIPOS[r.d.tipo].label, r.d.timbrado, r.d.numero, r.d.personaRuc, r.d.personaNombre, r.d.condicion === 'credito' ? 'Crédito' : 'Contado', r.d.moneda || 'PYG', r.s * r.x.base10, r.s * r.x.iva10, r.s * r.x.base5, r.s * r.x.iva5, r.s * r.x.ex, r.total, r.d.cuenta, r.d.cdc || '', etiquetaCaracter(r.d), TIPOS[r.d.tipo].lado === 'compra' ? etiquetaGasto(r.d.gasto || 'directo') : '—', ...(irp ? [etiquetaDoc(r.d), r.concepto] : [])])
    exportarExcel(`${titulo} ${contribuyente.ruc} ${ejercicio}${mes ? `-${mes}` : ''}`, titulo, [[`${titulo} · ${contribuyente.razonSocial} · RUC ${contribuyente.ruc}`], [], cab, ...data, ['', '', '', '', '', 'TOTAL', '', '', tot.base10, tot.iva10, tot.base5, tot.iva5, tot.ex, tot.total]])
  }

  const descargarModelo = () => exportarExcel(`Modelo ${titulo}`, titulo, [
    ['Fecha', 'Tipo', 'Timbrado', 'Numero', 'RUC', 'Razon social', 'Condicion', 'Gravada 10%', 'Gravada 5%', 'Exenta', 'Cuenta', 'CDC'],
    [`05/${mes || '01'}/${ejercicio}`, 'Factura', '12345678', '001-001-0000123', '80012345-6', 'Proveedor Ejemplo S.A.', 'Contado', 1100000, 0, 0, esCompra ? '5.1.01.02' : '4.1.01.01', '']
  ])

  useEffect(() => {
    const onKey = (e) => {
      if (modal) return
      const k = String(e.key || '').toLowerCase()
      const activo = document.activeElement
      // sobre una fila, o con nada enfocado
      const enLista = !activo || activo === document.body || activo.matches?.('.lf-lista tr')
      if (e.ctrlKey && k === 'f') { e.preventDefault(); buscaRef.current?.focus() }
      if (e.altKey && k === 'n') { e.preventDefault(); nuevo() }
      if (e.altKey && k === 'm') { e.preventDefault(); modificar() }
      if (e.altKey && k === 'e') { e.preventDefault(); eliminar() }
      if (sel && k === 'enter' && enLista) { e.preventDefault(); modificar() }
      if (sel && k === 'delete' && enLista) { e.preventDefault(); eliminar() }
      if (['arrowdown', 'arrowup'].includes(k) && enLista && ordenadas.length) {
        e.preventDefault()
        const i = ordenadas.findIndex((r) => r.d.id === selId)
        const n = ordenadas[Math.min(Math.max(i + (k === 'arrowdown' ? 1 : -1), 0), ordenadas.length - 1)]
        if (n) { setSelId(n.d.id); document.getElementById(`lf-row-${n.d.id}`)?.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  const cerrarModal = (huboCambios) => {
    if (huboCambios) setAviso({ tono: 'ok', texto: modal?.id ? 'Modificado.' : 'Registrado.' })
    setModal(null)
    // de vuelta en la lista, para seguir con el teclado
    if (selId) setTimeout(() => document.getElementById(`lf-row-${selId}`)?.focus(), 0)
  }

  const th = (c) => (
    <th key={c.id} className={c.num ? 'ct-der' : ''} aria-sort={orden.campo === c.id ? (orden.dir > 0 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" className="am-sort" onClick={() => setOrden({ campo: c.id, dir: orden.campo === c.id ? -orden.dir : 1 })}>
        {c.label || (esCompra ? 'Proveedor' : 'Cliente')}
        {orden.campo === c.id ? (orden.dir > 0 ? <ChevronUp size={13} strokeWidth={2} /> : <ChevronDown size={13} strokeWidth={2} />) : <ChevronDown size={13} strokeWidth={2} className="am-sort__off" />}
      </button>
    </th>
  )

  return (
    <div className="q-sheet q-sheet--wide ct-sheet">
      <PageHead title={titulo} />

      <section className="q-card ct-card ct-panel" aria-label={titulo}>
        <div className="am-barra">
          <div className="am-barra__acciones" role="toolbar" aria-label="Acciones del libro">
            <button type="button" className="q-btn q-btn--primary" onClick={nuevo} title="Alt+N"><Plus size={15} strokeWidth={2.2} /> <span><u>N</u>uevo</span></button>
            <button type="button" className="q-btn q-btn--line" onClick={() => modificar()} disabled={!sel} title="Alt+M, Enter o doble clic sobre la fila"><Pencil size={14} strokeWidth={1.8} /> <span><u>M</u>odificar</span></button>
            <button type="button" className="q-btn q-btn--line am-btn-del" onClick={eliminar} disabled={!sel} title="Alt+E o Supr sobre la fila"><Trash2 size={14} strokeWidth={1.8} /> <span><u>E</u>liminar</span></button>
            <span className="am-barra__sep" aria-hidden="true" />
            {libro && (
              <>
                <button type="button" className="q-btn q-btn--line lf-btn-mrg" onClick={() => abrirImport('Marangatu')} title="Registro de comprobantes descargado de Marangatu (RG90), .xlsx o .csv">
                  <Download size={14} strokeWidth={1.8} /> Marangatu
                </button>
                <button type="button" className="q-btn q-btn--line" onClick={() => abrirImport('Excel')} title="Planilla con el modelo de Quadra">
                  <Upload size={14} strokeWidth={1.8} /> Importar
                </button>
                <button type="button" className="ct-icon" onClick={descargarModelo} title="Descargar modelo Excel" aria-label="Descargar modelo Excel"><FileSpreadsheet size={14} strokeWidth={1.8} /></button>
              </>
            )}
            <button type="button" className="q-btn q-btn--line" onClick={exportar} disabled={!filas.length} title="Exportar lo filtrado a Excel"><FileDown size={14} strokeWidth={1.8} /> Excel</button>
            <input ref={archivoRef} type="file" accept=".xlsx,.xls,.csv" hidden onChange={(e) => importar(e.target.files[0], origenImport)} />
          </div>
          <div className="am-barra__filtros">
            <MesStepper ejercicio={ejercicio} mes={mes} onChange={(v) => { setMes(v); setSelId(null) }} />
            <label className="am-buscar">
              <Search size={14} strokeWidth={1.8} aria-hidden="true" />
              <span className="sr-only">Buscar</span>
              <input ref={buscaRef} className="q-input" type="search" value={busca} placeholder="Buscar…" onChange={(e) => setBusca(e.target.value)} />
              <kbd className="am-buscar__kbd" aria-hidden="true">Ctrl F</kbd>
            </label>
            <SyncEstado status={comprobantes.status} />
          </div>
        </div>

        <div className="lf-tira">
          {tipos.length > 1 && (
            <div className="lf-filtros" role="tablist" aria-label="Filtrar por tipo">
              {[{ id: 'todos', label: 'Todos' }, { id: lado, label: 'Facturas' }, { id: 'nc', label: 'Notas de crédito' }, { id: 'nd', label: 'Notas de débito' }].map((o) => (
                <button key={o.id} type="button" role="tab" aria-selected={filtroTipo === o.id} className={filtroTipo === o.id ? 'is-on' : ''} onClick={() => setFiltroTipo(o.id)}>
                  {o.label}
                  <span>{comprobantes.items.filter((d) => tipos.includes(d.tipo) && String(d.fecha || '').startsWith(mes ? `${ejercicio}-${mes}` : String(ejercicio)) && (o.id === 'todos' || d.tipo.split('-')[0] === o.id)).length}</span>
                </button>
              ))}
            </div>
          )}
          {pendientes > 0 && (
            <div className="lf-filtros">
              <button type="button" aria-pressed={soloPendientes} className={soloPendientes ? 'is-on' : ''} onClick={() => setSoloPendientes(!soloPendientes)}>Sin clasificar <span>{pendientes}</span></button>
            </div>
          )}
          {soloPendientes && clasificables.length > 0 && (
            <div className="lf-masivo">
              <select className="q-input ct-select" value={masivo} aria-label="Concepto del IRP para los listados" onChange={(e) => setMasivo(e.target.value)}>
                <option value="">Clasificar los {clasificables.length} como…</option>
                {esCompra
                  ? EGRESOS.map((g) => <optgroup key={g.grupo} label={g.grupo}>{g.items.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}</optgroup>)
                  : INGRESOS.map((i) => <option key={i.id} value={i.id}>{i.label}</option>)}
              </select>
              <button type="button" className="q-btn q-btn--line lf-mini" disabled={!masivo} onClick={clasificar}><Check size={14} strokeWidth={2} /> Aplicar</button>
            </div>
          )}
          {sinTimbrado > 0 && <span className="lf-filtros__aviso"><AlertTriangle size={13} strokeWidth={2} /> {sinTimbrado} sin timbrado</span>}
          {filas.length > 0 && (
            <dl className="lf-resumen" aria-label={`Liquidación ${mes ? `de ${MESES[Number(mes) - 1].toLowerCase()}` : 'del ejercicio'}`}>
              <div><dt>Gravado 10%</dt><dd>{gs(tot.base10)}</dd></div>
              <div><dt>Gravado 5%</dt><dd>{gs(tot.base5)}</dd></div>
              <div><dt>Exenta</dt><dd>{gs(tot.ex)}</dd></div>
              <div className="is-iva"><dt>{esCompra ? 'IVA crédito' : 'IVA débito'}</dt><dd>{gs(tot.iva)}</dd></div>
            </dl>
          )}
        </div>

        {aviso && (
          <div className={`q-alert ${aviso.tono === 'ok' ? 'q-alert--ok' : ''} ${aviso.tono === 'warn' ? 'am-alert--warn' : ''} am-alert`} role="status">
            <div>
              <p>{aviso.texto}</p>
              {aviso.lista?.length > 0 && <ul>{aviso.lista.map((e) => <li key={e}>{e}</li>)}</ul>}
            </div>
            <button type="button" className="ct-icon" onClick={() => setAviso(null)} aria-label="Cerrar aviso"><X size={14} strokeWidth={1.8} /></button>
          </div>
        )}

        <div className="ct-tabla-wrap ct-scroll">
          <table className="q-table ct-tabla am-lista lf-lista">
            <thead><tr>{cols.map(th)}</tr></thead>
            <tbody>
              {ordenadas.length === 0 ? (
                <tr><td colSpan={cols.length} className="am-vacio">{busca ? `Nada coincide con “${busca}”.` : `Sin comprobantes ${mes ? `en ${MESES[Number(mes) - 1].toLowerCase()}` : 'en el ejercicio'}. Cargá uno con Nuevo (Alt+N)${libro ? ' o importalo de Marangatu' : ''}.`}</td></tr>
              ) : ordenadas.map((r) => (
                <tr key={r.d.id} id={`lf-row-${r.d.id}`} className={`am-fila ${selId === r.d.id ? 'is-sel' : ''} ${r.s < 0 ? 'ct-neg' : ''}`} aria-selected={selId === r.d.id}
                  tabIndex={0} onFocus={() => setSelId(r.d.id)}
                  onClick={() => setSelId(r.d.id)} onDoubleClick={() => modificar(r.d)}>
                  <td className="ct-mono">{r.d.numero}</td>
                  <td className="ct-mono">{r.d.timbrado || (subtipoDe(r.d).timbrado ? <span className="lf-falta">falta</span> : '—')}</td>
                  <td><span className={`ct-chip is-${r.d.tipo.split('-')[0]}`}>{etiquetaDoc(r.d)}</span></td>
                  {!irp && <td>{etiquetaCaracter(r.d)}</td>}
                  {esCompra && !irp && <td>{etiquetaGasto(r.d.gasto || 'directo')}</td>}
                  {irp && <td className="ct-nombre lf-concepto" title={r.concepto}>{r.concepto || <span className="lf-falta">sin clasificar</span>}</td>}
                  <td className="ct-mono">{fechaCorta(r.d.fecha)}</td>
                  <td className="ct-mono">{r.d.personaRuc}</td>
                  <td className="ct-nombre" title={r.d.personaNombre}>{r.d.personaNombre}</td>
                  <td><span className={`lf-cv ${r.d.condicion === 'credito' ? 'is-cr' : ''}`} title={r.d.condicion === 'credito' ? 'Crédito' : 'Contado'}>{r.d.condicion === 'credito' ? 'CR' : 'CO'}</span></td>
                  <td className="ct-mono">{MONEDAS.find((m) => m.id === (r.d.moneda || 'PYG'))?.corto}</td>
                  <td className="ct-num">{gs(r.iva)}</td>
                  <td className="ct-num ct-strong">{gs(r.total)}</td>
                  <td>{r.d.cdc ? <span className="lf-cdc-si" title={formatearCDC(r.d.cdc)}><BadgeCheck size={14} strokeWidth={1.9} /><span className="sr-only">Con CDC</span></span> : ''}</td>
                </tr>
              ))}
            </tbody>
            {ordenadas.length > 0 && (
              <tfoot>
                <tr className="ct-total">
                  <td colSpan={cols.length - 3}>{filas.length} {filas.length === 1 ? 'comprobante' : 'comprobantes'} · totales {mes ? `de ${MESES[Number(mes) - 1].toLowerCase()}` : 'del ejercicio'}</td>
                  <td className="ct-num">{gs(tot.iva)}</td>
                  <td className="ct-num">{gs(tot.total)}</td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </section>

      {sel && (!irp || librosObligatorios(contribuyente).includes('ct-diario')) && (
        <section className="q-card ct-form am-detalle-sel" aria-label="Detalle del comprobante seleccionado">
          <header className="am-detalle-sel__head">
            <div>
              <h3>{sel.numero} · {sel.personaNombre}</h3>
            </div>
          </header>
          <AsientoPreview lineas={lineasDe(sel)} titulo="Asiento" />
        </section>
      )}

      {modal && <ModalComprobante key={modal.id || 'nuevo'} inicial={modal} tipos={tipos} onCerrar={cerrarModal} mesRef={mes} />}
    </div>
  )
}
