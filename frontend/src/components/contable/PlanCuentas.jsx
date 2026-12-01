import React, { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Plus, Pencil, Trash2, X, Check, Search, FileDown, AlertTriangle, RotateCcw } from 'lucide-react'
import PageHead from '../PageHead'
import { useContable } from './ContableContext'
import { SyncEstado, exportarExcel, fueraDe } from './ui'
import { nivelDe, padreDe, naturaleza, lineasDe } from '../../services/contabilidad'
import { FLUJOS, GRUPOS_FLUJO, etiquetaFlujo, flujoDe, flujoDefecto, esEfectivo, casilla500De, casilla500Defecto, ajuste500De, ajuste500Defecto } from '../../services/destinosCuenta'
import { opcionesCasilla500, opcionesAjuste500 } from '../../services/formularios'
import '../../styles/Catastros.css'

const corto = (t, n = 92) => (t.length > n ? `${t.slice(0, n - 1)}…` : t)

/* ── ventana ────────────────────────────────────────────────── */

function ModalCuenta({ inicial, con500, onCerrar }) {
  const { plan, cuentas } = useContable()
  const [form, setForm] = useState(inicial)
  const [errores, setErrores] = useState([])
  const set = (c) => { setForm((f) => ({ ...f, ...c })); setErrores([]) }
  const nueva = !inicial.codigo
  const padres = plan.filter((c) => nivelDe(c.codigo) <= 3)
  const sugerirCodigo = (padre) => {
    const hijos = plan.filter((c) => padreDe(c.codigo) === padre).map((c) => Number(c.codigo.split('.').pop()))
    const sig = (hijos.length ? Math.max(...hijos) : 0) + 1
    return `${padre}.${nivelDe(padre) >= 2 ? String(sig).padStart(2, '0') : sig}`
  }
  const codigo = form.codigo.trim()
  const imputable = codigo && nivelDe(codigo) >= 4
  const deResultado = imputable && /^[45]/.test(codigo) && con500
  const casilla = deResultado ? casilla500De({ ...form, codigo }) : null
  const opAjuste = deResultado ? opcionesAjuste500(codigo, casilla) : []
  const rot = (lista, c) => lista.find((o) => o.casilla === c)?.rotulo || ''
  const opCasilla = deResultado ? opcionesCasilla500(codigo) : []
  const ajDef = deResultado ? ajuste500Defecto({ ...form, codigo }) : null

  const guardar = (e) => {
    e.preventDefault()
    const destinos = { flujo: form.flujo || '', casilla500: form.casilla500 || '', ajuste500: form.ajuste500 || '' }
    if (form.base) {
      const previo = cuentas.items.find((c) => c.ajuste && c.codigo === form.codigo)
      if (Object.values(destinos).some(Boolean)) cuentas.guardar({ ...previo, codigo: form.codigo, nombre: form.nombre, ajuste: true, ...destinos })
      else if (previo) cuentas.eliminar(previo.id)
      onCerrar()
      return
    }
    const errs = []
    if (!form.padre) errs.push('Elegí el rubro donde va la cuenta.')
    if (!codigo.startsWith(`${form.padre}.`) || nivelDe(codigo) !== nivelDe(form.padre) + 1 || !/^[\d.]+$/.test(codigo)) errs.push(`El código tiene que colgar de ${form.padre}${form.padre ? `, p. ej. ${sugerirCodigo(form.padre)}` : ''}.`)
    if (plan.some((c) => c.codigo === codigo && c.id !== form.id)) errs.push(`El código ${codigo} ya existe.`)
    if (!form.nombre.trim()) errs.push('Escribí el nombre de la cuenta.')
    if (errs.length) { setErrores(errs); return }
    const previa = cuentas.items.find((c) => c.id === form.id)
    cuentas.guardar({ ...previa, id: form.id, codigo, nombre: form.nombre.trim(), imputable: nivelDe(codigo) >= 4, ...destinos })
    onCerrar()
  }

  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') onCerrar() }
    document.addEventListener('keydown', tecla)
    return () => document.removeEventListener('keydown', tecla)
  }, []) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { document.getElementById(nueva ? 'pc-padre' : form.base ? 'pc-flujo' : 'pc-nom')?.focus() }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const cambiado = form.flujo || form.casilla500 || form.ajuste500
  return createPortal(
    <div className="q-content am-overlay" role="presentation" onMouseDown={(e) => fueraDe(e, onCerrar)}>
      <form className="am-modal cat-modal" role="dialog" aria-modal="true" aria-labelledby="pc-titulo" onSubmit={guardar} noValidate>
        <header className="am-modal__head">
          <h2 id="pc-titulo" className="am-modal__title">{nueva ? 'Nueva cuenta contable' : `${form.codigo} · ${form.nombre}`}</h2>
          <button type="button" className="q-ghost-icon" onClick={onCerrar} aria-label="Cerrar"><X size={18} strokeWidth={1.7} /></button>
        </header>
        <div className="cat-modal__body">
          {!form.base && (
            <div className="cat-grid">
              <div className="q-field cat-dos-col">
                <label className="q-label" htmlFor="pc-padre">Rubro (cuenta madre)</label>
                <select id="pc-padre" className="q-input ct-select" value={form.padre} disabled={!nueva}
                  onChange={(e) => set({ padre: e.target.value, codigo: e.target.value ? sugerirCodigo(e.target.value) : '', flujo: '', casilla500: '', ajuste500: '' })}>
                  <option value="">Elegí dónde va…</option>
                  {padres.map((c) => <option key={c.codigo} value={c.codigo}>{'  '.repeat(nivelDe(c.codigo) - 1)}{c.codigo} · {c.nombre}</option>)}
                </select>
              </div>
              <div className="q-field">
                <label className="q-label" htmlFor="pc-cod">Código</label>
                <input id="pc-cod" className="q-input q-input--num" value={form.codigo} disabled={!nueva} onChange={(e) => set({ codigo: e.target.value })} />
              </div>
              <div className="q-field cat-ancho">
                <label className="q-label" htmlFor="pc-nom">Nombre</label>
                <input id="pc-nom" className="q-input" value={form.nombre} placeholder="p. ej. Banco Itaú – cuenta corriente" onChange={(e) => set({ nombre: e.target.value })} />
              </div>
            </div>
          )}
          {codigo && !imputable && <p className="ct-hint">Agrupadora: suma a sus subcuentas y no lleva destinos.</p>}
          {imputable && esEfectivo(codigo) && <p className="ct-hint">Las cuentas de disponibilidades son el efectivo: no van a una línea del flujo.</p>}
          {imputable && !esEfectivo(codigo) && (
            <fieldset className="cat-cuentas">
              <legend>Estado de flujo de efectivo</legend>
              <div className="q-field">
                <label className="q-label" htmlFor="pc-flujo">Los movimientos de esta cuenta van a</label>
                <select id="pc-flujo" className="q-input ct-select" value={form.flujo || ''} onChange={(e) => set({ flujo: e.target.value })}>
                  <option value="">Por defecto: {etiquetaFlujo(flujoDefecto(codigo))}</option>
                  {GRUPOS_FLUJO.map((g) => <optgroup key={g.id} label={g.label}>{FLUJOS.filter((f) => f.grupo === g.id).map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}</optgroup>)}
                </select>
              </div>
            </fieldset>
          )}
          {deResultado && (
            <fieldset className="cat-cuentas">
              <legend>Formulario 500 · IRE General</legend>
              <div className="q-field">
                <label className="q-label" htmlFor="pc-cas">Casilla</label>
                <select id="pc-cas" className="q-input ct-select" value={form.casilla500 || ''} onChange={(e) => set({ casilla500: e.target.value ? Number(e.target.value) : '', ajuste500: form.ajuste500 === 'no' ? 'no' : '' })}>
                  <option value="">Por defecto: {casilla500Defecto(codigo)} · {corto(rot(opCasilla, casilla500Defecto(codigo)))}</option>
                  {opCasilla.map((o) => <option key={o.casilla} value={o.casilla}>{o.casilla} · {corto(o.rotulo)}</option>)}
                </select>
                <small className="ct-hint">{casilla} · {rot(opCasilla, casilla)}</small>
              </div>
              {opAjuste.length > 0 && (
                <div className="q-field">
                  <label className="q-label" htmlFor="pc-aj">{codigo.startsWith('4') ? 'No gravado o de otro régimen' : 'No deducible o de otro régimen'}</label>
                  <select id="pc-aj" className="q-input ct-select" value={form.ajuste500 || ''} onChange={(e) => set({ ajuste500: e.target.value === 'no' ? 'no' : e.target.value ? Number(e.target.value) : '' })}>
                    <option value="">{ajDef ? `Por defecto: casilla ${ajDef} (por su nombre)` : codigo.startsWith('4') ? 'No: es un ingreso gravado' : 'No: es deducible'}</option>
                    {ajDef && <option value="no">Deducible</option>}
                    {opAjuste.map((o) => <option key={o.casilla} value={o.casilla}>{o.casilla} · {corto(o.rotulo)}</option>)}
                  </select>
                </div>
              )}
            </fieldset>
          )}
          {cambiado && imputable && <button type="button" className="ct-link cat-volver" onClick={() => set({ flujo: '', casilla500: '', ajuste500: '' })}><RotateCcw size={13} strokeWidth={1.9} /> Volver a los destinos por defecto</button>}
        </div>
        {errores.length > 0 && <div className="am-error" role="alert"><AlertTriangle size={18} strokeWidth={2} aria-hidden="true" /><ul>{errores.map((e) => <li key={e}>{e}</li>)}</ul></div>}
        <footer className="am-modal__foot">
          <button type="button" className="q-btn q-btn--line" onClick={onCerrar}><X size={15} strokeWidth={1.8} /> Cancelar</button>
          <button type="submit" className="q-btn q-btn--primary" disabled={form.base && !imputable}><Check size={15} strokeWidth={2} /> Guardar</button>
        </footer>
      </form>
    </div>,
    document.querySelector('.q-app') || document.body
  )
}

/* ── listado ────────────────────────────────────────────────── */

export default function PlanCuentas() {
  const { plan, cuentas, comprobantes, contribuyente } = useContable()
  const imps = contribuyente.impuestos || []
  const con500 = !imps.length || imps.includes('ire_general')
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState('todas')
  const [sel, setSel] = useState(null)
  const [modal, setModal] = useState(null)
  const buscaRef = useRef(null)

  const usadas = useMemo(() => {
    const s = new Set()
    comprobantes.items.forEach((d) => lineasDe(d).forEach((l) => s.add(l.cuenta)))
    return s
  }, [comprobantes.items])

  const editada = (c) => Boolean(c.flujo || c.casilla500 || c.ajuste500)
  const q = busca.trim().toLowerCase()
  const visibles = plan
    .filter((c) => !q || `${c.codigo} ${c.nombre}`.toLowerCase().includes(q))
    .filter((c) => filtro === 'todas' || (filtro === 'propias' ? !c.base : filtro === 'editadas' ? editada(c) : c.codigo.startsWith(filtro)))
  const elegida = plan.find((c) => c.codigo === sel) || null

  const abrir = (c) => setModal({ ...c, padre: padreDe(c.codigo) })
  const nueva = () => setModal({ padre: '', codigo: '', nombre: '' })
  const tieneHijas = (c) => plan.some((x) => padreDe(x.codigo) === c.codigo)
  const borrable = elegida && !elegida.base && !usadas.has(elegida.codigo) && !tieneHijas(elegida)
  const eliminar = () => {
    if (borrable && window.confirm(`¿Eliminar la cuenta ${elegida.codigo} ${elegida.nombre}?`)) { cuentas.eliminar(elegida.id); setSel(null) }
  }

  useEffect(() => {
    const onKey = (e) => {
      if (modal) return
      if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); buscaRef.current?.focus() }
      if (e.altKey && e.key.toLowerCase() === 'n') { e.preventDefault(); nueva() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  const exportar = () => exportarExcel(`Plan de cuentas ${contribuyente.ruc || ''}`, 'Plan de cuentas', [
    ['Código', 'Cuenta', 'Tipo', 'Saldo', 'Flujo de efectivo', 'Casilla Form. 500', 'No deducible / no gravado', 'Origen'],
    ...visibles.map((c) => [c.codigo, c.nombre, c.imputable ? 'Imputable' : 'Mayorizador', naturaleza(c.codigo) === 'deudora' ? 'Deudor' : 'Acreedor', c.imputable ? etiquetaFlujo(flujoDe(c)) : '', c.imputable ? casilla500De(c) || '' : '', c.imputable ? ajuste500De(c) || '' : '', c.base ? 'RG 49' : 'Propia'])
  ])

  const FILTROS = [['todas', 'Todas'], ['1', 'Activo'], ['2', 'Pasivo'], ['3', 'Patrimonio'], ['4', 'Ingresos'], ['5', 'Costos y gastos'], ['propias', 'Propias'], ['editadas', 'Con destino propio']]

  return (
    <div className="q-sheet q-sheet--wide ct-sheet">
      <PageHead title="Plan de cuentas" />
      <section className="q-card ct-card ct-panel" aria-label="Plan de cuentas">
        <div className="am-barra">
          <div className="am-barra__acciones" role="toolbar" aria-label="Acciones del plan">
            <button type="button" className="q-btn q-btn--primary" onClick={nueva} title="Alt+N"><Plus size={15} strokeWidth={2.2} /> <span><u>N</u>uevo</span></button>
            <button type="button" className="q-btn q-btn--line" disabled={!elegida || (elegida.base && !elegida.imputable)} onClick={() => abrir(elegida)} title="Enter o doble clic sobre la fila"><Pencil size={14} strokeWidth={1.8} /> Modificar</button>
            <button type="button" className="q-btn q-btn--line am-btn-del" disabled={!borrable} onClick={eliminar} title={elegida?.base ? 'Las cuentas base no se eliminan' : elegida && usadas.has(elegida.codigo) ? 'Tiene asientos registrados' : 'Eliminar'}><Trash2 size={14} strokeWidth={1.8} /> Eliminar</button>
            <span className="am-barra__sep" aria-hidden="true" />
            <button type="button" className="q-btn q-btn--line" onClick={exportar}><FileDown size={14} strokeWidth={1.8} /> Excel</button>
          </div>
          <div className="am-barra__filtros">
            <label className="am-buscar">
              <Search size={14} strokeWidth={1.8} aria-hidden="true" />
              <span className="sr-only">Buscar</span>
              <input ref={buscaRef} className="q-input" type="search" value={busca} placeholder="Código o nombre" onChange={(e) => setBusca(e.target.value)} />
              <kbd className="am-buscar__kbd" aria-hidden="true">Ctrl F</kbd>
            </label>
            <SyncEstado status={cuentas.status} />
          </div>
        </div>
        <div className="lf-tira">
          <div className="lf-filtros" role="tablist" aria-label="Filtrar cuentas">
            {FILTROS.map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={filtro === id} className={filtro === id ? 'is-on' : ''} onClick={() => setFiltro(id)}>{label}</button>)}
          </div>
        </div>
        <div className="ct-tabla-wrap ct-scroll">
          <table className="q-table ct-tabla am-lista lf-lista ct-plan">
            <thead><tr><th>Código</th><th>Cuenta</th><th>Tipo</th><th>Saldo</th><th>Flujo de efectivo</th>{con500 && <th>Form. 500</th>}<th>Origen</th></tr></thead>
            <tbody>
              {visibles.map((c) => {
                const nivel = nivelDe(c.codigo)
                const cas = con500 && c.imputable ? casilla500De(c) : null
                const aj = cas ? ajuste500De(c) : null
                const editable = !c.base || c.imputable
                return (
                  <tr key={c.codigo} className={`am-fila ct-plan__n${nivel} ${sel === c.codigo ? 'is-sel' : ''}`} tabIndex={0} aria-selected={sel === c.codigo}
                    onFocus={() => setSel(c.codigo)} onClick={() => setSel(c.codigo)} onDoubleClick={() => editable && abrir(c)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && editable) { e.preventDefault(); abrir(c) } }}>
                    <td className="ct-mono ct-cod">{c.codigo}</td>
                    <td style={{ paddingLeft: `${10 + (nivel - 1) * 18}px` }}>{c.nombre}</td>
                    <td className="ct-sub">{c.imputable ? 'Imputable' : 'Mayorizador'}</td>
                    <td className="ct-sub">{naturaleza(c.codigo) === 'deudora' ? 'Deudor' : 'Acreedor'}</td>
                    <td className={c.flujo ? 'cat-propio' : 'ct-sub'}>{c.imputable ? (esEfectivo(c.codigo) ? 'Efectivo' : etiquetaFlujo(flujoDe(c))) : ''}</td>
                    {con500 && <td className={c.casilla500 || c.ajuste500 ? 'cat-propio' : 'ct-sub'}>{cas ? <><span className="ct-mono">{cas}</span>{aj && <span className="cat-menos" title="También descuenta en esta casilla">− {aj}</span>}</> : ''}</td>}
                    <td>{c.base ? <span className="ct-cond">RG 49</span> : <span className="ct-cond is-own">Propia</span>}</td>
                  </tr>
                )
              })}
              {!visibles.length && <tr><td colSpan={7} className="am-vacio">Ninguna cuenta coincide.</td></tr>}
            </tbody>
          </table>
        </div>
        <footer className="cat-pag">
          <span>{plan.length} cuentas · {plan.filter((c) => c.imputable).length} imputables · {cuentas.items.filter((c) => !c.ajuste).length} propias</span>
          <span>Doble clic para cambiar a dónde va cada cuenta</span>
        </footer>
      </section>
      {modal && <ModalCuenta key={modal.codigo || 'nueva'} inicial={modal} con500={con500} onCerrar={() => setModal(null)} />}
    </div>
  )
}
