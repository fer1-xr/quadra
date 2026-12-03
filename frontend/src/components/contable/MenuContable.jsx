import React, { useEffect, useMemo, useRef, useState } from 'react'
import '../../styles/Contabilidad.css'
import { FolderOpen, ArrowLeftRight, BarChart3, ArrowDownUp, FileText, ChevronDown, ChevronRight, ExternalLink } from 'lucide-react'
import { LIBROS, librosObligatorios, tieneRegla } from '../../services/informes'
import { llevaRegistroBienes } from '../../services/tiposActivo'
import { tieneReportes } from '../../services/reportes'
import { cargaIrp, soloIrp } from '../../services/irp'
import { formulariosPara } from '../../services/formularios'
import { ContableProvider } from './ContableContext'
import DescargaFormulario from './Formularios'

const MENUS = [
  {
    id: 'catastros',
    label: 'Catastros',
    icon: FolderOpen,
    items: [
      { id: 'cotizacion', label: 'Cotizaciones' },
      {
        label: 'Revalúo & Depreciación',
        items: [
          { id: 'ct-activos', label: 'Bienes del activo fijo' },
          { id: 'ct-revaluo', label: 'Cuadro de depreciación' }
        ]
      },
      // reemplaza a Revalúo & Depreciación en IVA, IRP, IRP-RSP e IRP-RGC
      { id: 'ct-bienes', label: 'Bienes de activo fijo', hint: 'tipos del Decreto 6105/2021' },
      { id: 'ct-dependientes', label: 'Dependientes', hint: 'familiares a cargo, IRP' },
      { id: 'ct-personas', label: 'Personas' },
      { id: 'ct-plan', label: 'Plan de Cuentas' },
      { id: 'ct-timbrados', label: 'Timbrados' }
    ]
  },
  {
    id: 'movimientos',
    label: 'Movimientos',
    icon: ArrowLeftRight,
    items: [
      { id: 'ct-libro-compras', label: 'Compras', hint: 'facturas, ND y NC recibidas' },
      { id: 'ct-libro-ventas', label: 'Ventas', hint: 'facturas, ND y NC emitidas' },
      { id: 'ct-ingresos-egresos', label: 'Ingresos y Egresos', hint: 'IRP-RSP y RESIMPLE' },
      { id: 'ct-asientos', label: 'Asientos Manuales' },
      {
        label: 'Notas de Crédito',
        items: [
          { id: 'ct-nc-compra', label: 'Por compra (recibidas)' },
          { id: 'ct-nc-venta', label: 'Por venta (emitidas)' }
        ]
      },
      {
        label: 'Notas de Débito',
        items: [
          { id: 'ct-nd-compra', label: 'Por compra (recibidas)' },
          { id: 'ct-nd-venta', label: 'Por venta (emitidas)' }
        ]
      },
      {
        label: 'Recibos',
        items: [
          { id: 'ct-recibo-cobro', label: 'De cobro (emitidos)' },
          { id: 'ct-recibo-pago', label: 'De pago (recibidos)' }
        ]
      },
      {
        label: 'Retenciones I.V.A.',
        items: [
          { id: 'ct-ret-emitida', label: 'Emitidas' },
          { id: 'ct-ret-recibida', label: 'Recibidas' }
        ]
      }
    ]
  },
  {
    id: 'informes',
    label: 'Informes',
    icon: BarChart3,
    items: [
      {
        label: 'Balance General',
        items: [
          { id: 'ct-bal-49', label: 'Balance Resolución 49/14', hint: 'Anexos 1 y 2, comparativo' },
          { id: 'ct-bal-5', label: 'Balance 49/14 a 5 años', hint: 'o más ejercicios' },
          { id: 'ct-bal-sumas', label: 'Balance Sumas y Saldos' },
          { id: 'ct-flujo-efectivo', label: 'Estado de Flujo de Efectivo', hint: 'Anexo 3, método directo' },
          { id: 'ct-flujo-nic7', label: 'Estado de Flujos de Efectivo NIIF', hint: 'NIC 7, directo o indirecto' },
          { id: 'ct-anexo5', label: 'Anexo 5 – Notas', hint: 'Word y PDF' }
        ]
      },
      {
        label: 'Informes financieros',
        items: [
          { id: 'ct-fin-rentabilidad', label: 'Rentabilidad', hint: 'márgenes, ROA y ROE' },
          { id: 'ct-fin-liquidez', label: 'Liquidez y endeudamiento', hint: 'corriente, ácida, solvencia' },
          { id: 'ct-fin-actividad', label: 'Actividad y ciclo de efectivo', hint: 'días de cobro, pago y stock' },
          { id: 'ct-fin-equilibrio', label: 'Punto de equilibrio', hint: 'costos fijos y variables' }
        ]
      },
      {
        label: 'Documentos',
        items: [
          { id: 'ct-pend-pago', label: 'Facturas pendientes de pago', hint: 'a proveedores' },
          { id: 'ct-pend-cobro', label: 'Facturas pendientes de cobro', hint: 'de clientes' }
        ]
      },
      {
        label: 'Libros',
        // se completa con los libros del régimen del contribuyente (menusPara)
        items: []
      },
      { id: 'ct-inf-retenciones', label: 'Retenciones', hint: 'emitidas y recibidas' },
      { id: 'ct-inf-ing-egr', label: 'Resumen Ingresos y Egresos', hint: 'por cuenta' },
      { id: 'ct-inf-activos', label: 'Bienes del Activo Fijo' },
      {
        label: 'Recibos',
        items: [
          { id: 'ct-inf-recibo-cobro', label: 'De cobro (emitidos)' },
          { id: 'ct-inf-recibo-pago', label: 'De pago (recibidos)' }
        ]
      },
      {
        label: 'Timbrados',
        items: [
          { id: 'ct-inf-timbrados', label: 'Vigencia y uso', hint: 'por vencer y disponibles' },
          { id: 'ct-inf-numeracion', label: 'Control de numeración', hint: 'faltantes y repetidos' }
        ]
      },
      { id: 'ct-inf-usuarios', label: 'Movimientos por Usuarios' },
      { id: 'ct-inf-auditoria', label: 'Auditoría de movimientos' },
      {
        label: 'Informe RG 55/2020',
        items: [
          { id: 'ct-rg55-venta', label: 'Ventas e ingresos' },
          { id: 'ct-rg55-compra', label: 'Compras y egresos' }
        ]
      },
      { id: 'ct-f145', label: 'Formulario 145 · planilla rectificativa', hint: 'facturas rectificativas en Excel' },
      {
        label: 'Informes Auxiliares',
        items: [
          { id: 'ct-resumen-iva', label: 'Resumen general de IVA', hint: 'PDF con gráficos' },
          { id: 'ct-resumen-irp', label: 'Resumen de IRP-RSP', hint: 'servicios personales, PDF' },
          { id: 'ct-resumen-rgc', label: 'Resumen de IRP-RGC', hint: 'ganancia de capital, PDF' },
          { id: 'ct-balance', label: 'Balance General' },
          { id: 'ct-resultados', label: 'Estado de Resultados' },
          { id: 'ct-revision', label: 'Revisión de documentos', hint: 'errores y pendientes antes de presentar' }
        ]
      }
    ]
  },
  {
    id: 'formularios',
    label: 'Formularios',
    icon: FileText,
    // se completa con los formularios de los impuestos del contribuyente (menusPara)
    items: []
  },
  {
    id: 'impexp',
    label: 'Importar-Exportar',
    icon: ArrowDownUp,
    items: [
      { id: 'ct-importar', label: 'Importar', hint: 'Marangatu, Excel o respaldo' },
      { id: 'ct-exportar', label: 'Exportar', hint: 'libros, respaldo y plantillas' }
    ]
  }
]

// vistas que dependen del régimen: cada una se muestra solo si el impuesto la pide
const REGISTROS = ['ct-libro-compras', 'ct-libro-ventas', 'ct-ingresos-egresos', 'ct-asientos', 'ct-nc-compra', 'ct-nc-venta', 'ct-recibo-pago', 'ct-ret-emitida', 'ct-ret-recibida']
// en Informes, Compras y Ventas abren el generador de informes, no la carga
const INFORME_DE = { 'ct-libro-compras': 'ct-inf-compras', 'ct-libro-ventas': 'ct-inf-ventas' }
// Documentos e Informes auxiliares: clientes con IVA y/o IRP (cualquier modalidad)
const REPORTES = ['ct-pend-pago', 'ct-pend-cobro', 'ct-resumen-iva', 'ct-resumen-irp', 'ct-resumen-rgc']
const LIBRO_CONTABLE = new Set(LIBROS.filter((l) => l.clase === 'contable').map((l) => l.id))
// Revalúo & Depreciación (y su informe): no aplica a quien solo tributa IVA, IRP, IRP-RSP o IRP-RGC;
// a ellos se les muestra el registro simple de bienes (ct-bienes)
const ACTIVO_FIJO = ['ct-activos', 'ct-revaluo', 'ct-inf-activos']
// Informes → Balance General: para quien lleva contabilidad (Libro Inventario y Balances)
const BALANCES = ['ct-bal-49', 'ct-bal-5', 'ct-bal-sumas', 'ct-flujo-efectivo', 'ct-flujo-nic7', 'ct-anexo5']
// índices sobre ventas, costos y gastos: para quien lleva contabilidad
const FINANCIEROS = ['ct-fin-rentabilidad', 'ct-fin-liquidez', 'ct-fin-actividad', 'ct-fin-equilibrio']

/**
 * Menús según el impuesto elegido al ingresar: Movimientos e Informes muestran
 * solo lo que pide el régimen. Sin regla para el impuesto, se ve todo.
 */
export const menusPara = (contribuyente) => {
  const regla = tieneRegla(contribuyente)
  const obl = new Set(librosObligatorios(contribuyente))
  // los recibos de cobro acompañan a los de pago
  if (obl.has('ct-recibo-pago')) obl.add('ct-recibo-cobro')
  // con IRP se cargan ingresos y egresos con sus notas, aunque el libro obligatorio sea otro
  const irp = cargaIrp(contribuyente)
  const cargas = new Set([...obl, ...(irp ? ['ct-libro-compras', 'ct-libro-ventas', 'ct-nc-compra', 'ct-nc-venta'] : [])])
  const egresos = soloIrp(contribuyente)
  const conBalance = !regla || obl.has('ct-inventario')
  const conReportes = !(contribuyente?.impuestos || []).length || tieneReportes(contribuyente)
  const imps = contribuyente?.impuestos || []
  const conRenta = !imps.length || imps.some((id) => /^(irp|ire)/.test(id))
  const conActivoFijo = !llevaRegistroBienes(contribuyente)
  const ver = (id) => {
    if (ACTIVO_FIJO.includes(id)) return conActivoFijo
    if (id === 'ct-bienes') return !conActivoFijo
    if (id === 'ct-dependientes') return irp
    // los resúmenes del IRP son de quien liquida ese impuesto
    if (id === 'ct-resumen-irp') return conReportes && (!imps.length || imps.some((i) => i === 'irp' || i === 'irp_rsp'))
    if (id === 'ct-resumen-rgc') return conReportes && (!imps.length || imps.some((i) => i === 'irp' || i === 'irp_rgc'))
    if (id === 'ct-inf-ing-egr') return !imps.some((i) => i === 'ire_general' || i === 'ire_simple')
    if (REPORTES.includes(id)) return conReportes
    if (id === 'ct-inf-retenciones') return !regla || obl.has('ct-ret-emitida') || obl.has('ct-ret-recibida')
    if (id === 'ct-inf-recibo-cobro' || id === 'ct-inf-recibo-pago') return !regla || obl.has('ct-recibo-pago')
    if (id === 'ct-rg55-venta' || id === 'ct-rg55-compra') return conRenta
    if (id === 'ct-balance' || id === 'ct-resultados' || BALANCES.includes(id) || FINANCIEROS.includes(id)) return conBalance
    if (id === 'ct-recibo-cobro' || REGISTROS.includes(id)) return regla ? cargas.has(id) : id !== 'ct-ingresos-egresos'
    return true
  }
  const filtrar = (items) => items
    .map((it) => {
      if (it.label === 'Libros') {
        const ids = (regla ? [...obl] : librosObligatorios(null)).filter((id) => LIBRO_CONTABLE.has(id))
        const items = ids.map((id) => ({ id: INFORME_DE[id] || id, label: LIBROS.find((l) => l.id === id).nombre, hint: INFORME_DE[id] ? 'filtros, rubricada y Excel' : undefined }))
        return { ...it, items: items.length ? [...items, { id: 'ct-rubricas', label: 'Libros rubricados · PDF', hint: 'rúbricas y folios usados' }] : items }
      }
      if (it.items) return { ...it, items: filtrar(it.items) }
      if (!ver(it.id)) return null
      if (egresos && it.id === 'ct-libro-compras') return { ...it, label: 'Egresos', hint: 'con su concepto y casilla del IRP' }
      if (egresos && it.id === 'ct-libro-ventas') return { ...it, label: 'Ingresos', hint: 'con su concepto y casilla del IRP' }
      if (it.id === 'ct-ingresos-egresos' && egresos) return { ...it, label: 'Libro de Ingresos y Egresos' }
      return it
    })
    .filter((it) => it && (!it.items || it.items.length))
  const formularios = formulariosPara(contribuyente).map((f) => ({ id: f.id, label: `Formulario ${f.numero} · ${f.nombre}` }))
  return MENUS
    .map((m) => {
      if (m.id === 'formularios') return { ...m, items: formularios }
      return m.id === 'catastros' || m.id === 'movimientos' || m.id === 'informes' ? { ...m, items: filtrar(m.items) } : m
    })
    .filter((m) => m.items.length)
}

/** ids de todas las hojas que ve el contribuyente en sus menús */
export const vistasDe = (contribuyente) => {
  const ids = new Set()
  const juntar = (items) => items.forEach((it) => (it.items ? juntar(it.items) : ids.add(it.id)))
  menusPara(contribuyente).forEach((m) => juntar(m.items))
  return ids
}

const contiene = (item, vista) => item.id === vista || (item.items || []).some((x) => contiene(x, vista))

/** Isotipo de Marangatu (sistema de gestión tributaria de la DNIT) */
export function MarangatuIcono({ size = 22 }) {
  const nodos = [0, 45, 90, 135, 180, 225, 270, 315].map((a) => {
    const r = (a * Math.PI) / 180
    return [12 + Math.cos(r) * 4.6, 12 + Math.sin(r) * 4.6]
  })
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="q-mrg__icon">
      <defs>
        <linearGradient id="mrg-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#a5cf7e" />
          <stop offset="1" stopColor="#5e8a35" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="url(#mrg-g)" strokeWidth="1.15">
        {[0, 45, 90, 135].map((r) => <ellipse key={r} cx="12" cy="12" rx="10.6" ry="4.4" transform={`rotate(${r} 12 12)`} />)}
        {nodos.map(([x, y], i) => <line key={i} x1="12" y1="12" x2={x} y2={y} />)}
      </g>
      <g fill="#fff" stroke="url(#mrg-g)" strokeWidth="1.1">
        <circle cx="12" cy="12" r="1.35" />
        {nodos.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="1.25" />)}
      </g>
    </svg>
  )
}

function Lista({ items, vista, onElegir, nivel = 0 }) {
  // submenú abierto; el cambio por hover espera un instante para que el cursor
  // pueda cruzar en diagonal hasta el submenú sin que se cierre
  const [sub, setSub] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const hoverA = (label) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setSub(label), sub ? 220 : 60)
  }

  return (
    <ul className={`q-mb__list ${nivel ? 'q-mb__list--sub' : ''}`} role="menu">
      {items.map((it) => (
        <li key={it.id || it.label} role="none" className={`q-mb__li ${it.items ? 'has-sub' : ''} ${sub === it.label ? 'is-open' : ''}`}
          onMouseEnter={() => hoverA(it.items ? it.label : null)}>
          {it.items ? (
            <>
              <button type="button" role="menuitem" aria-haspopup="true" aria-expanded={sub === it.label}
                className={`q-mb__item ${contiene(it, vista) ? 'is-current' : ''}`}
                onClick={() => { clearTimeout(timer.current); setSub(sub === it.label ? null : it.label) }}
                onKeyDown={(e) => { if (e.key === 'ArrowRight') { e.preventDefault(); setSub(it.label) } if (e.key === 'ArrowLeft') setSub(null) }}>
                <span>{it.label}</span>
                <ChevronRight size={14} strokeWidth={1.8} aria-hidden="true" />
              </button>
              {sub === it.label && <Lista items={it.items} vista={vista} onElegir={onElegir} nivel={nivel + 1} />}
            </>
          ) : (
            <button type="button" role="menuitem" className={`q-mb__item ${it.id === vista ? 'is-current' : ''}`} aria-current={it.id === vista ? 'page' : undefined} onClick={() => onElegir(it.id)}>
              <span>{it.label}</span>
              {it.hint && <small className="q-mb__hint">{it.hint}</small>}
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}

/** Acceso directo a Marangatu (DNIT) */
export function MarangatuLink() {
  return (
    <a className="q-mrg" href="https://marangatu.set.gov.py/eset/login" target="_blank" rel="noopener noreferrer" title="Abrir Marangatu (DNIT) en una pestaña nueva">
      <MarangatuIcono size={18} />
      <span className="q-mrg__label">Marangatu</span>
      <ExternalLink size={12} strokeWidth={1.8} aria-hidden="true" className="q-mrg__ext" />
    </a>
  )
}

/** Menús del sistema contable (Catastros / Movimientos / Informes / Formularios / Importar-Exportar) */
export default function MenuContable({ vista, onNavigate, habilitado, contribuyente }) {
  const [abierto, setAbierto] = useState(null)
  // los formularios se descargan desde una ventana, sin cambiar de hoja
  const [formulario, setFormulario] = useState(null)
  const menus = useMemo(() => menusPara(contribuyente), [contribuyente])
  const ref = useRef(null)

  useEffect(() => {
    if (!abierto) return undefined
    const fuera = (e) => { if (ref.current && !ref.current.contains(e.target)) setAbierto(null) }
    const tecla = (e) => { if (e.key === 'Escape') setAbierto(null) }
    document.addEventListener('pointerdown', fuera)
    document.addEventListener('keydown', tecla)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      document.removeEventListener('keydown', tecla)
    }
  }, [abierto])

  const elegir = (id) => {
    setAbierto(null)
    if (id.startsWith('ct-form-')) setFormulario(id)
    else onNavigate(id)
  }

  return (
    <nav className="q-menubar" ref={ref} aria-label="Sistema contable" title={habilitado ? undefined : 'Elegí un contribuyente para usar el sistema contable'}>
      <ul className="q-menubar__menus">
        {menus.map((m) => {
          const Icon = m.icon
          const activo = m.items.some((x) => contiene(x, vista))
          return (
            <li key={m.id} className={`q-mb ${abierto === m.id ? 'is-open' : ''}`}
              onMouseEnter={() => abierto && abierto !== m.id && setAbierto(m.id)}>
              <button type="button" className={`q-mb__top ${activo ? 'is-current' : ''}`} aria-haspopup="true" aria-expanded={abierto === m.id}
                onClick={() => setAbierto(abierto === m.id ? null : m.id)}>
                <Icon size={15} strokeWidth={1.7} aria-hidden="true" />
                {m.label}
                <ChevronDown size={14} strokeWidth={1.8} aria-hidden="true" className="q-mb__caret" />
              </button>
              {abierto === m.id && <Lista items={m.items} vista={vista} onElegir={elegir} />}
            </li>
          )
        })}
      </ul>
      {formulario && contribuyente && (
        <ContableProvider contribuyente={contribuyente} onNavigate={onNavigate}>
          <DescargaFormulario id={formulario} onCerrar={() => setFormulario(null)} />
        </ContableProvider>
      )}
    </nav>
  )
}
