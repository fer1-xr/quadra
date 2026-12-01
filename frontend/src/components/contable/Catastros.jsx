import React, { useMemo, useState } from 'react'
import { Plus, Pencil, X } from 'lucide-react'
import PageHead, { Figures } from '../PageHead'
import { useContable } from './ContableContext'
import { Errores, Vacio } from './ui'
import { PARENTESCOS } from '../../services/irp'
import { TIPOS_TIMBRADO, timbradoValido, timbradoVigente, fechaCorta, hoyISO } from '../../services/contabilidad'

/* ── timbrados ──────────────────────────────────────────────── */

export function Timbrados() {
  const { timbrados, comprobantes } = useContable()
  const [form, setForm] = useState(null)
  const [errores, setErrores] = useState([])
  const hoy = hoyISO()

  const usos = (t) => comprobantes.items.filter((d) => String(d.timbrado) === String(t.numero) && String(d.numero || '').startsWith(`${t.establecimiento}-${t.punto}-`)).length
  const lista = timbrados.items.slice().sort((a, b) => (b.fin || '').localeCompare(a.fin || ''))
  const set = (c) => { setForm((f) => ({ ...f, ...c })); setErrores([]) }

  const guardar = (e) => {
    e.preventDefault()
    const errs = []
    if (!timbradoValido(form.numero)) errs.push('El número de timbrado tiene 8 dígitos.')
    if (!/^\d{3}$/.test(form.establecimiento) || !/^\d{3}$/.test(form.punto)) errs.push('Establecimiento y punto de expedición tienen 3 dígitos (001).')
    if (!form.inicio || !form.fin) errs.push('Indicá el inicio y el fin de vigencia.')
    else if (form.fin < form.inicio) errs.push('El fin de vigencia no puede ser anterior al inicio.')
    if (!(Number(form.desde) > 0) || (form.hasta && Number(form.hasta) < Number(form.desde))) errs.push('Revisá el rango de numeración autorizado.')
    if (timbrados.items.some((t) => t.id !== form.id && t.numero === form.numero && t.tipo === form.tipo && t.establecimiento === form.establecimiento && t.punto === form.punto)) errs.push('Ese timbrado ya está cargado para este documento y punto de expedición.')
    if (errs.length) { setErrores(errs); return }
    timbrados.guardar({ ...form, desde: Number(form.desde), hasta: form.hasta ? Number(form.hasta) : null })
    setForm(null)
  }

  return (
    <div className="q-sheet q-sheet--wide ct-sheet">
      <PageHead
        title="Timbrados"
        lede="Los timbrados autorizados por la DNIT para los documentos que emite este contribuyente. Al cargar una venta, nota o recibo, Quadra propone el siguiente número."
        equation={[{ v: 'Nº' }, { op: '=' }, { v: 'Est' }, { op: '−' }, { v: 'Pto' }, { op: '−' }, { v: 'Sec' }]}
        caption="001-001-0000001"
        status={timbrados.status}
      />
      <Figures items={[
        { label: 'Timbrados', value: lista.length },
        { label: 'Vigentes', value: lista.filter((t) => timbradoVigente(t, hoy)).length, tone: 'ok' },
        { label: 'Vencidos', value: lista.filter((t) => t.fin && t.fin < hoy).length, tone: lista.some((t) => t.fin && t.fin < hoy) ? 'err' : undefined }
      ]} />
      <div className="ct-toolbar">
        <div className="ct-toolbar__end">
          {!form && <button type="button" className="q-btn q-btn--primary" onClick={() => { setForm({ numero: '', tipo: 'factura', establecimiento: '001', punto: '001', desde: 1, hasta: '', inicio: hoy, fin: '' }); setErrores([]) }}><Plus size={16} strokeWidth={1.8} /> Nuevo timbrado</button>}
        </div>
      </div>

      {form && (
        <form className="q-card ct-form" onSubmit={guardar} noValidate>
          <div className="ct-form__head">
            <h2 className="ct-form__title">{form.id ? 'Editar timbrado' : 'Nuevo timbrado'}</h2>
            <button type="button" className="q-ghost-icon" onClick={() => setForm(null)} aria-label="Cerrar formulario"><X size={18} strokeWidth={1.7} /></button>
          </div>
          <div className="ct-grid">
            <div className="q-field">
              <label className="q-label" htmlFor="ti-num">Número de timbrado</label>
              <input id="ti-num" className="q-input q-input--num" inputMode="numeric" maxLength={8} value={form.numero} placeholder="12345678" onChange={(e) => set({ numero: e.target.value.replace(/\D/g, '') })} />
            </div>
            <div className="q-field">
              <label className="q-label" htmlFor="ti-tipo">Documento</label>
              <select id="ti-tipo" className="q-input ct-select" value={form.tipo} onChange={(e) => set({ tipo: e.target.value })}>
                {TIPOS_TIMBRADO.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
              </select>
            </div>
            <div className="q-field">
              <label className="q-label" htmlFor="ti-est">Establecimiento</label>
              <input id="ti-est" className="q-input q-input--num" maxLength={3} value={form.establecimiento} onChange={(e) => set({ establecimiento: e.target.value.replace(/\D/g, '') })} onBlur={() => set({ establecimiento: form.establecimiento.padStart(3, '0') })} />
            </div>
            <div className="q-field">
              <label className="q-label" htmlFor="ti-pto">Punto de expedición</label>
              <input id="ti-pto" className="q-input q-input--num" maxLength={3} value={form.punto} onChange={(e) => set({ punto: e.target.value.replace(/\D/g, '') })} onBlur={() => set({ punto: form.punto.padStart(3, '0') })} />
            </div>
            <div className="q-field">
              <label className="q-label" htmlFor="ti-desde">Numeración desde</label>
              <input id="ti-desde" className="q-input q-input--num" inputMode="numeric" value={form.desde} onChange={(e) => set({ desde: e.target.value.replace(/\D/g, '') })} />
            </div>
            <div className="q-field">
              <label className="q-label" htmlFor="ti-hasta">Hasta <small>opcional</small></label>
              <input id="ti-hasta" className="q-input q-input--num" inputMode="numeric" value={form.hasta || ''} onChange={(e) => set({ hasta: e.target.value.replace(/\D/g, '') })} />
            </div>
            <div className="q-field">
              <label className="q-label" htmlFor="ti-ini">Inicio de vigencia</label>
              <input id="ti-ini" className="q-input" type="date" value={form.inicio} onChange={(e) => set({ inicio: e.target.value })} />
            </div>
            <div className="q-field">
              <label className="q-label" htmlFor="ti-fin">Fin de vigencia</label>
              <input id="ti-fin" className="q-input" type="date" value={form.fin} onChange={(e) => set({ fin: e.target.value })} />
            </div>
          </div>
          <Errores lista={errores} />
          <div className="ct-form__actions">
            <button type="submit" className="q-btn q-btn--primary">{form.id ? 'Guardar cambios' : 'Agregar timbrado'}</button>
            <button type="button" className="q-btn q-btn--line" onClick={() => setForm(null)}>Cancelar</button>
          </div>
        </form>
      )}

      {lista.length === 0 ? (
        !form && <Vacio titulo="Sin timbrados cargados">Cargá el timbrado de tus facturas, notas de crédito, notas de débito, recibos y comprobantes de retención.</Vacio>
      ) : (
        <div className="q-card ct-card">
          <div className="ct-tabla-wrap">
            <table className="q-table ct-tabla">
              <thead><tr><th>Timbrado</th><th>Documento</th><th>Est.–Pto.</th><th className="ct-der">Numeración</th><th>Vigencia</th><th className="ct-der">Usados</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr></thead>
              <tbody>
                {lista.map((t) => {
                  const vigente = timbradoVigente(t, hoy)
                  const n = usos(t)
                  return (
                    <tr key={t.id}>
                      <td className="ct-mono ct-strong">{t.numero}</td>
                      <td>{TIPOS_TIMBRADO.find((x) => x.id === t.tipo)?.label}</td>
                      <td className="ct-mono">{t.establecimiento}-{t.punto}</td>
                      <td className="ct-mono">{t.desde}{t.hasta ? ` – ${t.hasta}` : ' en adelante'}</td>
                      <td className="ct-mono">{fechaCorta(t.inicio)} – {fechaCorta(t.fin)}</td>
                      <td className="ct-num">{n}</td>
                      <td><span className={`ct-estado ${vigente ? 'is-ok' : t.fin && t.fin < hoy ? 'is-err' : 'is-warn'}`}>{vigente ? 'Vigente' : t.fin && t.fin < hoy ? 'Vencido' : 'Aún no vigente'}</span></td>
                      <td className="ct-acciones">
                        <button type="button" className="ct-icon" onClick={() => { setForm({ ...t, hasta: t.hasta || '' }); setErrores([]) }} aria-label={`Editar timbrado ${t.numero}`} title="Editar"><Pencil size={14} strokeWidth={1.8} /></button>
                        <button type="button" className="ct-icon ct-icon--del" disabled={n > 0} title={n ? 'Tiene comprobantes emitidos' : 'Eliminar'} onClick={() => window.confirm(`¿Eliminar el timbrado ${t.numero}?`) && timbrados.eliminar(t.id)} aria-label={`Eliminar timbrado ${t.numero}`}><X size={14} strokeWidth={1.8} /></button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

/* ── dependientes (IRP) ─────────────────────────────────────── */

export function Dependientes() {
  const { dependientes, comprobantes } = useContable()
  const [form, setForm] = useState(null)
  const [errores, setErrores] = useState([])
  const usos = useMemo(() => {
    const m = new Map()
    comprobantes.items.forEach((d) => { if (d.comprador) m.set(d.comprador, (m.get(d.comprador) || 0) + 1) })
    return m
  }, [comprobantes.items])
  const lista = [...dependientes.items].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const set = (c) => { setForm((f) => ({ ...f, ...c })); setErrores([]) }

  const guardar = (e) => {
    e.preventDefault()
    const ci = String(form.ci || '').replace(/[^\dA-Za-z-]/g, '')
    const errs = []
    if (!ci) errs.push('Indicá la cédula de identidad.')
    if (!form.nombre.trim()) errs.push('Escribí el nombre.')
    if (dependientes.items.some((p) => p.ci === ci && p.id !== form.id)) errs.push(`La cédula ${ci} ya está cargada.`)
    if (errs.length) { setErrores(errs); return }
    dependientes.guardar({ ...form, ci, nombre: form.nombre.trim() })
    setForm(null)
  }
  const eliminar = (p) => {
    const n = usos.get(p.id)
    if (window.confirm(n ? `${p.nombre} figura como comprador en ${n} ${n === 1 ? 'egreso' : 'egresos'}. ¿Eliminar igual?` : `¿Eliminar a ${p.nombre}?`)) dependientes.eliminar(p.id)
  }

  return (
    <div className="q-sheet q-sheet--wide ct-sheet">
      <PageHead title="Dependientes" lede="Familiares a cargo del contribuyente. Aparecen como comprador al cargar un egreso del IRP." status={dependientes.status} />
      <div className="ct-toolbar">
        <div className="ct-toolbar__end">
          {!form && <button type="button" className="q-btn q-btn--primary" onClick={() => { setForm({ ci: '', nombre: '', parentesco: PARENTESCOS[0] }); setErrores([]) }}><Plus size={16} strokeWidth={1.8} /> Nuevo dependiente</button>}
        </div>
      </div>

      {form && (
        <form className="q-card ct-form" onSubmit={guardar} noValidate>
          <div className="ct-form__head">
            <h2 className="ct-form__title">{form.id ? 'Editar dependiente' : 'Nuevo dependiente'}</h2>
            <button type="button" className="q-ghost-icon" onClick={() => setForm(null)} aria-label="Cerrar formulario"><X size={18} strokeWidth={1.7} /></button>
          </div>
          <div className="ct-grid">
            <div className="q-field">
              <label className="q-label" htmlFor="dp-ci">C.I.</label>
              <input id="dp-ci" className="q-input q-input--num" value={form.ci} autoFocus onChange={(e) => set({ ci: e.target.value })} />
            </div>
            <div className="q-field ct-span-2">
              <label className="q-label" htmlFor="dp-nom">Nombre</label>
              <input id="dp-nom" className="q-input" value={form.nombre} onChange={(e) => set({ nombre: e.target.value })} />
            </div>
            <div className="q-field">
              <label className="q-label" htmlFor="dp-par">Parentesco</label>
              <select id="dp-par" className="q-input ct-select" value={form.parentesco} onChange={(e) => set({ parentesco: e.target.value })}>
                {PARENTESCOS.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
          </div>
          <Errores lista={errores} />
          <div className="ct-form__actions">
            <button type="button" className="q-btn q-btn--line" onClick={() => setForm(null)}>Cancelar</button>
            <button type="submit" className="q-btn q-btn--primary">Guardar</button>
          </div>
        </form>
      )}

      {!lista.length ? (
        <Vacio titulo="Sin dependientes">Cargá a los familiares a cargo para registrar sus gastos a nombre de quien compró.</Vacio>
      ) : (
        <div className="q-card ct-card">
          <div className="ct-tabla-wrap">
            <table className="q-table ct-tabla">
              <thead><tr><th>C.I.</th><th>Nombre</th><th>Parentesco</th><th className="ct-der">Egresos</th><th /></tr></thead>
              <tbody>
                {lista.map((p) => (
                  <tr key={p.id}>
                    <td className="ct-mono">{p.ci}</td>
                    <td className="ct-nombre">{p.nombre}</td>
                    <td>{p.parentesco}</td>
                    <td className="ct-num">{usos.get(p.id) || 0}</td>
                    <td>
                      <button type="button" className="ct-icon" onClick={() => { setForm({ ...p }); setErrores([]) }} aria-label={`Editar a ${p.nombre}`}><Pencil size={14} strokeWidth={1.8} /></button>
                      <button type="button" className="ct-icon ct-icon--del" onClick={() => eliminar(p)} aria-label={`Eliminar a ${p.nombre}`}><X size={14} strokeWidth={1.8} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}
