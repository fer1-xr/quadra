import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Plus, Pencil, Trash2, X, Check, Search, FileDown, ChevronLeft, ChevronRight, AlertTriangle, Sparkles } from 'lucide-react'
import PageHead from '../PageHead'
import { useContable } from './ContableContext'
import { SyncEstado, exportarExcel, fueraDe } from './ui'
import { Buscador } from './AsientosManuales'
import CampoDnit from '../CampoDnit'
import { rucDnitExacto, buscarRucDnit, listarRucDnit, consultable, estadoDnit } from '../../services/rucDnit'
import { IDENTIFICACIONES } from '../../services/irp'
import { analizarRuc, dvRuc } from '../../services/contabilidad'
import { cuentaAsignada, cuentaDePersona, cuentaSugerida, conCuentas } from '../../services/cuentasPorRuc'
import '../../styles/Catastros.css'

const TIPOS_PERSONA = [
  { id: 'proveedor', label: 'Proveedor' },
  { id: 'cliente', label: 'Cliente' },
  { id: 'ambos', label: 'Cliente y proveedor' }
]
const DOCUMENTOS = IDENTIFICACIONES.filter((d) => d.id !== 'innominado')
const docLabel = (id) => IDENTIFICACIONES.find((d) => d.id === (id || 'ruc'))?.label || 'Otra'
const POR_PAGINA = 50
const POR_PAGINA_PADRON = 100
const normalizar = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const VACIA = { tipoDoc: 'ruc', rucBase: '', dv: '', nombre: '', tipo: 'proveedor', telefono: '', ciudad: '', email: '', direccion: '', ctaCompra: '', ctaVenta: '' }

/* ── ventana ────────────────────────────────────────────────── */

function ModalPersona({ inicial, onCerrar }) {
  const { personas, imputables, plan, contribuyente } = useContable()
  const clienteId = String(contribuyente.clienteId)
  const [form, setForm] = useState(inicial)
  const [errores, setErrores] = useState([])
  const set = (c) => { setForm((f) => ({ ...f, ...c })); setErrores([]) }
  const esRuc = form.tipoDoc === 'ruc'
  const base = esRuc ? String(form.rucBase || '').replace(/\D/g, '') : String(form.rucBase || '').trim()
  const ruc = esRuc ? `${base}-${form.dv}` : base
  const opciones = useMemo(() => imputables.map((c) => ({ value: c.codigo, code: c.codigo, text: c.nombre, label: `${c.codigo} · ${c.nombre}`, search: `${c.codigo} ${c.nombre}` })), [imputables])
  const sugerida = esRuc ? cuentaSugerida(base, form.nombre) : ''
  const nombreCta = (cod) => plan.find((c) => c.codigo === cod)?.nombre

  const desdeDnit = (r) => set({ rucBase: r.base, dv: String(r.dv), nombre: r.nombre })
  // RUC escrito completo y sin nombre: lo trae del padrón de la DNIT
  const completarNombre = async () => {
    if (!esRuc || base.length < 5 || form.nombre.trim()) return
    const r = await rucDnitExacto(base)
    if (r) setForm((f) => (!f.nombre.trim() && f.rucBase === base ? { ...f, dv: String(r.dv), nombre: r.nombre } : f))
  }

  const guardar = (e) => {
    e?.preventDefault()
    const errs = []
    if (esRuc) {
      if (base.length < 3) errs.push('El RUC (sin dígito verificador) tiene entre 3 y 9 dígitos.')
      if (!/^\d$/.test(String(form.dv))) errs.push('Indicá el dígito verificador.')
    } else if (!base) errs.push('Indicá el número de documento.')
    if (!form.nombre.trim()) errs.push('Escribí el nombre o razón social.')
    if (personas.items.some((p) => p.ruc === ruc && p.id !== form.id)) errs.push(`El documento ${ruc} ya está registrado.`)
    if (errs.length) { setErrores(errs); return }
    const { rucBase, dv, ctaCompra, ctaVenta, ...resto } = form
    personas.guardar(conCuentas(
      { ...resto, ruc, nombre: form.nombre.trim(), valido: esRuc ? analizarRuc(ruc).valido : true },
      { compra: ctaCompra, venta: ctaVenta }, clienteId,
      (cod) => Boolean(plan.find((c) => c.codigo === cod)?.base)
    ))
    onCerrar()
  }

  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') onCerrar() }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { document.getElementById('pe-ruc')?.focus() }, [])

  return createPortal(
    <div className="q-content am-overlay" role="presentation" onMouseDown={(e) => fueraDe(e, onCerrar)}>
      <form className="am-modal cat-modal" role="dialog" aria-modal="true" aria-labelledby="pe-titulo" onSubmit={guardar} noValidate>
        <header className="am-modal__head">
          <h2 id="pe-titulo" className="am-modal__title">{form.id ? 'Modificar persona' : 'Nueva persona'}</h2>
          <button type="button" className="q-ghost-icon" onClick={onCerrar} aria-label="Cerrar"><X size={18} strokeWidth={1.7} /></button>
        </header>
        <div className="cat-modal__body">
          <div className="cat-grid">
            <div className="q-field">
              <label className="q-label" htmlFor="pe-doc">Tipo de documento</label>
              <select id="pe-doc" className="q-input ct-select" value={form.tipoDoc} onChange={(e) => set({ tipoDoc: e.target.value })}>
                {DOCUMENTOS.map((d) => <option key={d.id} value={d.id}>{d.label}</option>)}
              </select>
            </div>
            <div className="q-field">
              <label className="q-label" htmlFor="pe-ruc">Nº</label>
              {esRuc ? (
                <div className="ct-ruc">
                  <CampoDnit id="pe-ruc" className="q-input q-input--num" inputMode="numeric" maxLength={9} value={form.rucBase} placeholder="80012345"
                    onChange={(t) => { const v = t.replace(/\D/g, ''); set({ rucBase: v, dv: v.length >= 3 ? String(dvRuc(v)) : form.dv }) }}
                    onElegir={desdeDnit} inputProps={{ onBlur: completarNombre }} />
                  <span aria-hidden="true">−</span>
                  <input className="q-input q-input--num ct-dv" inputMode="numeric" maxLength={1} value={form.dv} aria-label="Dígito verificador" onChange={(e) => set({ dv: e.target.value.replace(/\D/g, '') })} />
                </div>
              ) : <input id="pe-ruc" className="q-input q-input--num" value={form.rucBase} onChange={(e) => set({ rucBase: e.target.value })} />}
              {esRuc && base.length >= 3 && String(dvRuc(base)) !== String(form.dv) && <small className="ct-hint is-warn">El DV calculado es {dvRuc(base)}.</small>}
            </div>
            <div className="q-field">
              <label className="q-label" htmlFor="pe-tipo">Es</label>
              <select id="pe-tipo" className="q-input ct-select" value={form.tipo} onChange={(e) => set({ tipo: e.target.value })}>
                {TIPOS_PERSONA.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </div>
            <div className="q-field cat-ancho">
              <label className="q-label" htmlFor="pe-nom">Razón social</label>
              {esRuc
                ? <CampoDnit id="pe-nom" value={form.nombre} onChange={(t) => set({ nombre: t })} onElegir={desdeDnit} placeholder="Escribí para buscar en el padrón de la DNIT" />
                : <input id="pe-nom" className="q-input" value={form.nombre} onChange={(e) => set({ nombre: e.target.value })} />}
            </div>
            {[['telefono', 'Teléfono'], ['ciudad', 'Ciudad'], ['email', 'Correo']].map(([k, t]) => (
              <div key={k} className="q-field">
                <label className="q-label" htmlFor={`pe-${k}`}>{t}</label>
                <input id={`pe-${k}`} className="q-input" value={form[k] || ''} onChange={(e) => set({ [k]: e.target.value })} />
              </div>
            ))}
            <div className="q-field cat-ancho">
              <label className="q-label" htmlFor="pe-dir">Dirección</label>
              <input id="pe-dir" className="q-input" value={form.direccion || ''} onChange={(e) => set({ direccion: e.target.value })} />
            </div>
          </div>

          <fieldset className="cat-cuentas">
            <legend>Cuenta contable</legend>
            <p className="ct-hint">Se completa sola al cargar sus comprobantes; en cada carga la podés cambiar.</p>
            <div className="cat-dos">
              <div className="q-field">
                <label className="q-label" htmlFor="pe-cc">En compras</label>
                <Buscador id="pe-cc" items={opciones} valor={form.ctaCompra} onElegir={(v) => set({ ctaCompra: v || '' })}
                  placeholder={sugerida ? `Sugerida: ${sugerida} · ${nombreCta(sugerida) || ''}` : 'Sin cuenta fija'} ariaLabel="Cuenta en compras" />
                {sugerida && form.ctaCompra && form.ctaCompra !== sugerida && (
                  <button type="button" className="ct-link" onClick={() => set({ ctaCompra: '' })}>Volver a la sugerida ({sugerida})</button>
                )}
              </div>
              <div className="q-field">
                <label className="q-label" htmlFor="pe-cv">En ventas</label>
                <Buscador id="pe-cv" items={opciones} valor={form.ctaVenta} onElegir={(v) => set({ ctaVenta: v || '' })} placeholder="Sin cuenta fija" ariaLabel="Cuenta en ventas" />
              </div>
            </div>
          </fieldset>
        </div>
        {errores.length > 0 && <div className="am-error" role="alert"><AlertTriangle size={18} strokeWidth={2} aria-hidden="true" /><ul>{errores.map((e) => <li key={e}>{e}</li>)}</ul></div>}
        <footer className="am-modal__foot">
          <button type="button" className="q-btn q-btn--line" onClick={onCerrar}><X size={15} strokeWidth={1.8} /> Cancelar</button>
          <button type="submit" className="q-btn q-btn--primary"><Check size={15} strokeWidth={2} /> Guardar</button>
        </footer>
      </form>
    </div>,
    document.querySelector('.q-app') || document.body
  )
}

/* ── padrón de la DNIT, de a páginas ────────────────────────── */

function usePadron(activo, q) {
  const [cursores, setCursores] = useState([''])
  const [estado, setEstado] = useState({ filas: [], cargando: false, error: '', hayMas: false })
  const busca = q.trim()
  useEffect(() => { setCursores(['']) }, [busca])
  const desde = cursores[cursores.length - 1]
  useEffect(() => {
    if (!activo) return undefined
    if (busca && !consultable(busca)) { setEstado({ filas: [], cargando: false, error: 'Escribí al menos tres dígitos del RUC o tres letras del nombre.', hayMas: false }); return undefined }
    let vigente = true
    setEstado((s) => ({ ...s, cargando: true, error: '' }))
    const t = setTimeout(async () => {
      try {
        const filas = busca ? await buscarRucDnit(busca, 25) : await listarRucDnit(desde, POR_PAGINA_PADRON)
        if (vigente) setEstado({ filas, cargando: false, error: '', hayMas: !busca && filas.length === POR_PAGINA_PADRON })
      } catch {
        if (vigente) setEstado({ filas: [], cargando: false, error: 'No se pudo consultar el padrón de la DNIT. Probá de nuevo.', hayMas: false })
      }
    }, busca ? 280 : 0)
    return () => { vigente = false; clearTimeout(t) }
  }, [activo, busca, desde])
  return {
    ...estado,
    pagina: cursores.length,
    siguiente: () => setCursores((c) => [...c, estado.filas[estado.filas.length - 1].base]),
    anterior: () => setCursores((c) => (c.length > 1 ? c.slice(0, -1) : c))
  }
}

/* ── listado ────────────────────────────────────────────────── */

const COLS = [
  { id: 'doc', label: 'Tipo de documento', valor: (p) => docLabel(p.tipoDoc) },
  { id: 'ruc', label: 'Nº', valor: (p) => p.ruc },
  { id: 'nombre', label: 'Razón social', valor: (p) => p.nombre },
  { id: 'telefono', label: 'Teléfono', valor: (p) => p.telefono },
  { id: 'ciudad', label: 'Ciudad', valor: (p) => p.ciudad }
]

export default function Personas() {
  const { personas, comprobantes, plan, contribuyente } = useContable()
  const clienteId = String(contribuyente.clienteId)
  const [vista, setVista] = useState('mias')
  const [filtro, setFiltro] = useState('todas')
  const [busca, setBusca] = useState('')
  const [orden, setOrden] = useState({ campo: 'nombre', dir: 1 })
  const [pagina, setPagina] = useState(1)
  const [selId, setSelId] = useState(null)
  const [modal, setModal] = useState(null)
  const buscaRef = useRef(null)
  const padron = usePadron(vista === 'padron', busca)

  const usados = useMemo(() => new Set(comprobantes.todos.map((d) => d.personaRuc)), [comprobantes.todos])
  const codigos = useMemo(() => new Map(plan.map((c) => [c.codigo, c.nombre])), [plan])
  const cuentaDe = (p) => cuentaDePersona(p, p.ruc, p.tipo === 'cliente' ? 'venta' : 'compra', clienteId, (c) => codigos.has(c))

  const q = normalizar(busca.trim())
  const lista = useMemo(() => {
    const col = COLS.find((c) => c.id === orden.campo)
    return personas.items
      .filter((p) => filtro === 'todas' || (filtro === 'cuenta' ? cuentaDe(p).cuenta : p.tipo === filtro || p.tipo === 'ambos'))
      .filter((p) => !q || normalizar(`${p.ruc} ${p.nombre} ${p.telefono || ''} ${p.ciudad || ''} ${p.email || ''}`).includes(q))
      .sort((a, b) => String(col.valor(a) || '').localeCompare(String(col.valor(b) || ''), 'es', { numeric: true }) * orden.dir)
  }, [personas.items, filtro, q, orden, codigos]) // eslint-disable-line react-hooks/exhaustive-deps

  const paginas = Math.max(Math.ceil(lista.length / POR_PAGINA), 1)
  const pag = Math.min(pagina, paginas)
  const visibles = lista.slice((pag - 1) * POR_PAGINA, pag * POR_PAGINA)
  const sel = lista.find((p) => p.id === selId) || null
  const registrados = useMemo(() => new Map(personas.items.map((p) => [p.ruc, p])), [personas.items])
  const porRuc = (ruc) => registrados.get(ruc)

  const abrir = (p) => {
    const r = analizarRuc(p.ruc)
    const esRuc = (p.tipoDoc || 'ruc') === 'ruc'
    setModal({ ...VACIA, ...p, tipoDoc: p.tipoDoc || 'ruc', rucBase: esRuc ? r.base : p.ruc, dv: esRuc ? String(r.dv ?? '') : '', ctaCompra: cuentaAsignada(p, 'compra', clienteId), ctaVenta: cuentaAsignada(p, 'venta', clienteId) })
  }
  const nuevo = (extra = {}) => setModal({ ...VACIA, ...extra })
  const eliminar = () => {
    if (!sel || usados.has(sel.ruc)) return
    if (window.confirm(`¿Eliminar a ${sel.nombre}?`)) { personas.eliminar(sel.id); setSelId(null) }
  }
  const abrirPadron = (r) => { const p = porRuc(r.ruc); if (p) abrir(p); else nuevo({ rucBase: r.base, dv: String(r.dv), nombre: r.nombre }) }

  useEffect(() => {
    const onKey = (e) => {
      if (modal) return
      if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); buscaRef.current?.focus() }
      if (e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); nuevo() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  const exportar = () => exportarExcel(`Personas ${contribuyente.ruc || ''}`, 'Personas', [
    ['Tipo de documento', 'Nº', 'Razón social', 'Teléfono', 'Ciudad', 'Correo', 'Dirección', 'Es', 'Cuenta', 'Nombre de la cuenta'],
    ...lista.map((p) => { const c = cuentaDe(p).cuenta; return [docLabel(p.tipoDoc), p.ruc, p.nombre, p.telefono || '', p.ciudad || '', p.email || '', p.direccion || '', TIPOS_PERSONA.find((t) => t.id === p.tipo)?.label || '', c, codigos.get(c) || ''] })
  ])

  const tabla = vista === 'mias'
  const n = (f) => personas.items.filter((p) => f === 'todas' || p.tipo === f || p.tipo === 'ambos').length

  return (
    <div className="q-sheet q-sheet--wide ct-sheet">
      <PageHead title="Personas" />
      <section className="q-card ct-card ct-panel" aria-label="Personas">
        <div className="am-barra">
          <div className="am-barra__acciones" role="toolbar" aria-label="Acciones de personas">
            <button type="button" className="q-btn q-btn--primary" onClick={() => nuevo()} title="Alt+N"><Plus size={15} strokeWidth={2.2} /> <span><u>N</u>uevo</span></button>
            <button type="button" className="q-btn q-btn--line" disabled={!tabla || !sel} onClick={() => abrir(sel)} title="Doble clic sobre la fila"><Pencil size={14} strokeWidth={1.8} /> Modificar</button>
            <button type="button" className="q-btn q-btn--line am-btn-del" disabled={!tabla || !sel || usados.has(sel.ruc)} onClick={eliminar} title={sel && usados.has(sel.ruc) ? 'Tiene comprobantes cargados' : 'Eliminar'}><Trash2 size={14} strokeWidth={1.8} /> Eliminar</button>
            <span className="am-barra__sep" aria-hidden="true" />
            <button type="button" className="q-btn q-btn--line" disabled={!tabla || !lista.length} onClick={exportar}><FileDown size={14} strokeWidth={1.8} /> Excel</button>
          </div>
          <div className="am-barra__filtros">
            <label className="am-buscar">
              <Search size={14} strokeWidth={1.8} aria-hidden="true" />
              <span className="sr-only">Buscar</span>
              <input ref={buscaRef} className="q-input" type="search" value={busca} placeholder="RUC o nombre" onChange={(e) => { setBusca(e.target.value); setPagina(1) }} />
              <kbd className="am-buscar__kbd" aria-hidden="true">Ctrl F</kbd>
            </label>
            <SyncEstado status={personas.status} />
          </div>
        </div>

        <div className="lf-tira">
          <div className="lf-filtros" role="tablist" aria-label="Listado">
            {[['todas', 'Todas'], ['proveedor', 'Proveedores'], ['cliente', 'Clientes'], ['cuenta', 'Con cuenta']].map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={tabla && filtro === id} className={tabla && filtro === id ? 'is-on' : ''} onClick={() => { setVista('mias'); setFiltro(id); setPagina(1) }}>
                {label}{id !== 'cuenta' && <span>{n(id)}</span>}
              </button>
            ))}
            <button type="button" role="tab" aria-selected={!tabla} className={tabla ? '' : 'is-on'} onClick={() => setVista('padron')}>Padrón DNIT</button>
          </div>
        </div>

        <div className="ct-tabla-wrap ct-scroll">
          {tabla ? (
            <table className="q-table ct-tabla am-lista lf-lista">
              <thead><tr>
                {COLS.map((c) => (
                  <th key={c.id} aria-sort={orden.campo === c.id ? (orden.dir > 0 ? 'ascending' : 'descending') : 'none'}>
                    <button type="button" className="am-sort" onClick={() => setOrden({ campo: c.id, dir: orden.campo === c.id ? -orden.dir : 1 })}>{c.label}</button>
                  </th>
                ))}
                <th>Cuenta contable</th>
              </tr></thead>
              <tbody>
                {visibles.map((p) => {
                  const c = cuentaDe(p)
                  const r = analizarRuc(p.ruc)
                  return (
                    <tr key={p.id} className={`am-fila ${selId === p.id ? 'is-sel' : ''}`} aria-selected={selId === p.id} tabIndex={0}
                      onFocus={() => setSelId(p.id)} onClick={() => setSelId(p.id)} onDoubleClick={() => abrir(p)}
                      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); abrir(p) } }}>
                      <td>{docLabel(p.tipoDoc)}</td>
                      <td className="ct-mono">{p.ruc}{(p.tipoDoc || 'ruc') === 'ruc' && !r.valido && <span className="ct-cond is-warn" title={`DV esperado: ${r.esperado ?? '—'}`}>revisar DV</span>}</td>
                      <td className="ct-nombre cat-nombre" title={p.nombre}>{p.nombre}</td>
                      <td className="ct-mono">{p.telefono || ''}</td>
                      <td>{p.ciudad || ''}</td>
                      <td className="cat-cta">{c.cuenta && <><span className="ct-mono">{c.cuenta}</span> {codigos.get(c.cuenta)}{c.origen === 'sugerida' && <span className="cat-sug"><Sparkles size={11} strokeWidth={1.9} aria-hidden="true" /> sugerida</span>}</>}</td>
                    </tr>
                  )
                })}
                {!visibles.length && <tr><td colSpan={6} className="am-vacio">{personas.items.length ? 'Nada coincide con la búsqueda. Probá en el Padrón DNIT.' : 'Todavía no hay personas. Agregá una con Nuevo o elegila del Padrón DNIT.'}</td></tr>}
              </tbody>
            </table>
          ) : (
            <table className="q-table ct-tabla am-lista lf-lista">
              <thead><tr><th>Tipo de documento</th><th>Nº</th><th>Razón social</th><th>Estado</th><th>En Quadra</th></tr></thead>
              <tbody>
                {padron.filas.map((r) => (
                  <tr key={r.ruc} className="am-fila" tabIndex={0} onDoubleClick={() => abrirPadron(r)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); abrirPadron(r) } }}>
                    <td>RUC</td>
                    <td className="ct-mono">{r.ruc}</td>
                    <td className="ct-nombre cat-nombre" title={r.nombre}>{r.nombre}</td>
                    <td>{estadoDnit(r.estado) ? <span className="ct-cond is-warn">{estadoDnit(r.estado)}</span> : 'Activo'}</td>
                    <td><button type="button" className="ct-link" onClick={() => abrirPadron(r)}>{porRuc(r.ruc) ? 'Modificar' : 'Agregar'}</button></td>
                  </tr>
                ))}
                {!padron.filas.length && <tr><td colSpan={5} className="am-vacio">{padron.cargando ? 'Buscando en el padrón de la DNIT…' : padron.error || `Nada coincide con “${busca}”.`}</td></tr>}
              </tbody>
            </table>
          )}
        </div>

        <footer className="cat-pag">
          {tabla
            ? <span>{lista.length ? `${(pag - 1) * POR_PAGINA + 1}–${Math.min(pag * POR_PAGINA, lista.length)} de ${lista.length}` : 'Sin registros'}</span>
            : <span>{padron.cargando ? 'Cargando…' : busca ? 'Primeros 25 resultados' : 'Contribuyentes del país, por RUC'}</span>}
          <div className="cat-pag__nav">
            <button type="button" className="ct-icon" aria-label="Página anterior" disabled={tabla ? pag === 1 : padron.pagina === 1 || padron.cargando || !!busca} onClick={() => (tabla ? setPagina(pag - 1) : padron.anterior())}><ChevronLeft size={15} strokeWidth={2} /></button>
            <span>Página {tabla ? `${pag} de ${paginas}` : padron.pagina}</span>
            <button type="button" className="ct-icon" aria-label="Página siguiente" disabled={tabla ? pag === paginas : !padron.hayMas || padron.cargando} onClick={() => (tabla ? setPagina(pag + 1) : padron.siguiente())}><ChevronRight size={15} strokeWidth={2} /></button>
          </div>
        </footer>
      </section>
      {modal && <ModalPersona key={modal.id || modal.rucBase || 'nueva'} inicial={modal} onCerrar={() => setModal(null)} />}
    </div>
  )
}
