import React, { useEffect, useMemo, useState } from 'react'
import { Check, CalendarClock, Pencil, Settings2, RotateCcw, FileCheck2 } from 'lucide-react'
import PageHead, { Figures } from './PageHead'
import { impuestosDe } from './GestionClientes'
import { useCloudCollection } from '../services/useCloudCollection'
import { calendario } from '../services/vencimientos'
import { grupoSifen } from '../services/normativa'
import '../styles/Vencimientos.css'

const DIA = 86400000
const PASADOS = 31 // días hacia atrás que se siguen mostrando si nadie los marcó

const hoyISO = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
const aFecha = (iso) => new Date(`${iso}T12:00:00`)
const diasHasta = (iso, hoy) => Math.round((aFecha(iso) - aFecha(hoy)) / DIA)
const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1)
const mesDe = (iso) => mayus(aFecha(iso).toLocaleDateString('es-PY', { month: 'long', year: 'numeric' }))
const corta = (iso) => iso.split('-').reverse().join('/')

const ALCANCES = [
  { id: '30', label: 'Próximos 30 días' },
  { id: '90', label: 'Próximos 90 días' },
  { id: 'anio', label: 'Todo el año' }
]

const OPCIONES = [
  { id: 'retieneIva', label: 'Agente de retención de IVA o renta', hint: 'pago hasta el día 7' },
  { id: 'retieneIdu', label: 'Retiene IDU', hint: 'hasta el día 13' },
  { id: 'nomina', label: 'Informa nómina salarial a la DNIT', hint: 'Estado, grandes y medianos: febrero' },
  { id: 'cripto', label: 'Informa criptoactivos', hint: 'más de US$ 5.000 al año: marzo' }
]

const CIERRES = [{ id: 12, label: 'Diciembre' }, { id: 4, label: 'Abril' }, { id: 6, label: 'Junio' }]

/** tono y texto según los días que faltan */
const estadoDe = (v) => {
  if (v.hecho) return { tono: 'ok', texto: 'Presentado' }
  if (v.dias < 0) return { tono: 'err', texto: v.dias === -1 ? 'Venció ayer' : `Venció hace ${-v.dias} días` }
  if (v.dias === 0) return { tono: 'err', texto: 'Vence hoy' }
  if (v.dias <= 7) return { tono: 'warn', texto: v.dias === 1 ? 'Vence mañana' : `Faltan ${v.dias} días` }
  return { tono: '', texto: `Faltan ${v.dias} días` }
}

/**
 * Calendario de vencimientos. Sin `cliente` muestra toda la cartera; con
 * contribuyente activo, solo el suyo. Lo marcado y la configuración se guardan
 * en la ficha del cliente: vencimientos = { hechos, prorrogas, ...opciones }.
 */
function Vencimientos({ cliente = null }) {
  const [clientes, setClientes, status] = useCloudCollection('cliente', 'quadra_clientes')
  const hoy = hoyISO()
  const anioHoy = Number(hoy.slice(0, 4))
  const [alcance, setAlcance] = useState('30')
  const [anio, setAnio] = useState(anioHoy)
  const [filtro, setFiltro] = useState('')
  const [verHechos, setVerHechos] = useState(false)
  const [editando, setEditando] = useState('') // id de la fila cuya fecha se cambia
  const [configId, setConfigId] = useState('')
  const [sifen, setSifen] = useState({})

  const elegidoId = cliente ? String(cliente.clienteId) : filtro
  const visibles = useMemo(
    () => clientes
      .filter((c) => !elegidoId || String(c.id) === elegidoId)
      .sort((a, b) => (a.razonSocial || '').localeCompare(b.razonSocial || '', 'es')),
    [clientes, elegidoId]
  )

  // padrón de la RG 52/2026: se carga aparte, solo al abrir esta vista
  const rucs = visibles.map((c) => `${c.id}:${c.ruc}`).join(',')
  useEffect(() => {
    let vivo = true
    Promise.all(visibles.map(async (c) => [c.id, await grupoSifen(c.ruc)]))
      .then((l) => { if (vivo) setSifen(Object.fromEntries(l)) })
      .catch(() => { if (vivo) setSifen({}) })
    return () => { vivo = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rucs])

  const todos = useMemo(() => {
    const anios = alcance === 'anio' ? [anio] : [anioHoy - 1, anioHoy, anioHoy + 1]
    return visibles.flatMap((c) => {
      const conf = c.vencimientos || {}
      const datos = { ...conf, ruc: c.ruc, impuestos: impuestosDe(c) }
      return anios.flatMap((y) => calendario(datos, y, { prorrogas: conf.prorrogas || {} }))
        .map((v) => ({ ...v, id: `${c.id}|${v.clave}`, cliente: c, hecho: conf.hechos?.[v.clave] || '', dias: diasHasta(v.fecha, hoy) }))
    }).sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.cliente.razonSocial || '').localeCompare(b.cliente.razonSocial || '', 'es'))
  }, [visibles, alcance, anio, anioHoy, hoy])

  const enAlcance = alcance === 'anio' ? todos : todos.filter((v) => v.dias >= -PASADOS && v.dias <= Number(alcance))
  const lista = verHechos ? enAlcance : enAlcance.filter((v) => !v.hecho)
  const pendientes = enAlcance.filter((v) => !v.hecho)
  const meses = lista.reduce((m, v) => {
    const k = v.fecha.slice(0, 7)
    if (!m.has(k)) m.set(k, [])
    return m.set(k, [...m.get(k), v])
  }, new Map())

  const cambiar = (id, fn) => setClientes((l) => l.map((c) => (
    String(c.id) === String(id) ? { ...c, vencimientos: fn(c.vencimientos || {}) } : c
  )))
  const marcar = (v) => cambiar(v.cliente.id, (conf) => {
    const hechos = { ...(conf.hechos || {}) }
    if (hechos[v.clave]) delete hechos[v.clave]; else hechos[v.clave] = hoy
    return { ...conf, hechos }
  })
  const prorrogar = (v, fecha) => {
    cambiar(v.cliente.id, (conf) => {
      const prorrogas = { ...(conf.prorrogas || {}) }
      if (!fecha || fecha === v.original) delete prorrogas[v.clave]; else prorrogas[v.clave] = fecha
      return { ...conf, prorrogas }
    })
    setEditando('')
  }

  const conSifen = visibles.filter((c) => sifen[c.id])
  const sinDatos = visibles.filter((c) => !/\d/.test(c.ruc || '') || !impuestosDe(c).length)
  const config = clientes.find((c) => String(c.id) === String(configId))
  const propio = cliente ? visibles[0] : null
  const abrirConfig = (id) => setConfigId((x) => (x === String(id) ? '' : String(id)))

  return (
    <div className="vc-page">
      <PageHead
        title="Vencimientos"
        lede={cliente
          ? `Declaraciones, pagos y comunicaciones de ${cliente.razonSocial}, según su RUC y sus impuestos.`
          : 'Declaraciones, pagos y comunicaciones de toda tu cartera, según el RUC y los impuestos de cada cliente.'}
        equation={[{ n: `${pendientes.length} ` }, { v: pendientes.length === 1 ? 'pendiente' : 'pendientes' }]}
        caption="calendario perpetuo de la DNIT"
        status={status}
      />

      <Figures items={[
        { label: `Vencidos sin marcar${alcance === 'anio' ? '' : `, ${PASADOS} días`}`, value: pendientes.filter((v) => v.dias < 0).length, tone: pendientes.some((v) => v.dias < 0) ? 'err' : undefined },
        { label: 'Vencen en 7 días', value: pendientes.filter((v) => v.dias >= 0 && v.dias <= 7).length },
        { label: 'Por vencer', value: pendientes.filter((v) => v.dias > 7).length },
        { label: 'Presentados', value: enAlcance.length - pendientes.length, tone: 'ok' }
      ]} />

      {conSifen.length > 0 && (
        <section className="vc-sifen" aria-labelledby="vc-sifen-t">
          <FileCheck2 size={18} strokeWidth={1.7} aria-hidden="true" />
          <div>
            <h2 id="vc-sifen-t">Factura electrónica obligatoria (RG DNIT 52/2026)</h2>
            <ul>
              {conSifen.map((c) => {
                const g = sifen[c.id]
                const d = diasHasta(g.desde, hoy)
                return (
                  <li key={c.id}>
                    {!cliente && <strong>{c.razonSocial}: </strong>}
                    grupo {g.grupo}, {d > 0 ? `desde el ${corta(g.desde)} (faltan ${d} días)` : d === 0 ? 'obligatoria desde hoy' : `obligatoria desde el ${corta(g.desde)}`}
                  </li>
                )
              })}
            </ul>
          </div>
        </section>
      )}

      <div className="vc-barra">
        <div className="vc-seg" role="radiogroup" aria-label="Período">
          {ALCANCES.map((a) => (
            <button key={a.id} type="button" role="radio" aria-checked={alcance === a.id} className={alcance === a.id ? 'is-active' : ''} onClick={() => setAlcance(a.id)}>{a.label}</button>
          ))}
        </div>
        {alcance === 'anio' && (
          <select className="vc-select" value={anio} onChange={(e) => setAnio(Number(e.target.value))} aria-label="Año">
            {[anioHoy - 1, anioHoy, anioHoy + 1].map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        )}
        {!cliente && (
          <select className="vc-select" value={filtro} onChange={(e) => { setFiltro(e.target.value); setConfigId('') }} aria-label="Cliente">
            <option value="">Todos los clientes</option>
            {[...clientes].sort((a, b) => (a.razonSocial || '').localeCompare(b.razonSocial || '', 'es')).map((c) => <option key={c.id} value={String(c.id)}>{c.razonSocial}</option>)}
          </select>
        )}
        <label className="vc-check">
          <input type="checkbox" checked={verHechos} onChange={(e) => setVerHechos(e.target.checked)} /> Ver presentados
        </label>
        {(propio || (filtro && visibles[0])) && (
          <button type="button" className="q-btn q-btn--line vc-conf-btn" aria-expanded={Boolean(config)} onClick={() => abrirConfig((propio || visibles[0]).id)}>
            <Settings2 size={15} strokeWidth={1.8} aria-hidden="true" /> Obligaciones
          </button>
        )}
      </div>

      {config && (
        <Configuracion
          key={config.id}
          cliente={config}
          onCambio={(datos) => cambiar(config.id, (conf) => ({ ...conf, ...datos }))}
          onCerrar={() => setConfigId('')}
        />
      )}

      {sinDatos.length > 0 && (
        <p className="vc-aviso">
          {sinDatos.length === 1 ? `${sinDatos[0].razonSocial} no tiene` : `${sinDatos.length} clientes no tienen`} RUC o impuestos cargados: completalos en Gestión de Clientes para ver sus vencimientos.
        </p>
      )}

      {lista.length === 0 ? (
        <div className="vc-vacio">
          <CalendarClock size={26} strokeWidth={1.5} aria-hidden="true" />
          {status === 'loading'
            ? <p>Cargando la cartera…</p>
            : clientes.length === 0
              ? <p>Todavía no hay clientes. Cargalos en Gestión de Clientes y sus vencimientos aparecen acá.</p>
              : <p>No hay vencimientos pendientes en este período.</p>}
        </div>
      ) : [...meses].map(([k, filas]) => (
        <section key={k} className="vc-mes" aria-labelledby={`vc-${k}`}>
          <h2 id={`vc-${k}`}>{mesDe(`${k}-01`)} <span>{filas.length}</span></h2>
          <ul>
            {filas.map((v) => {
              const e = estadoDe(v)
              const movida = v.fecha !== v.original
              return (
                <li key={v.id} className={`vc-fila ${v.hecho ? 'is-hecho' : ''} ${e.tono ? `is-${e.tono}` : ''}`}>
                  <button
                    type="button"
                    className="vc-marca"
                    aria-pressed={Boolean(v.hecho)}
                    aria-label={`${v.hecho ? 'Quitar la marca de' : 'Marcar como presentado'}: ${v.obligacion}, ${v.periodo}, ${v.cliente.razonSocial}`}
                    title={v.hecho ? `Marcado el ${corta(v.hecho)}` : 'Marcar como presentado'}
                    onClick={() => marcar(v)}
                  >
                    <Check size={14} strokeWidth={2.4} aria-hidden="true" />
                  </button>
                  <div className="vc-fecha">
                    <strong>{v.fecha.slice(8)}</strong>
                    <span>{aFecha(v.fecha).toLocaleDateString('es-PY', { weekday: 'short' }).replace('.', '')}</span>
                  </div>
                  <div className="vc-que">
                    <p>{v.obligacion}</p>
                    <small>
                      {!cliente && <b>{v.cliente.razonSocial} · </b>}
                      {v.periodo} · {v.tabla === 'MTESS' ? 'MTESS' : `DNIT${/^\d+$/.test(v.codigo) ? ` ${v.codigo}` : ''}`}
                      {movida && ` · prórroga, vencía el ${corta(v.original)}`}
                    </small>
                  </div>
                  {editando === v.id ? (
                    <span className="vc-edita">
                      <input type="date" className="vc-select" defaultValue={v.fecha} aria-label="Nueva fecha" autoFocus onKeyDown={(ev) => { if (ev.key === 'Escape') setEditando(''); if (ev.key === 'Enter') prorrogar(v, ev.currentTarget.value) }} onBlur={(ev) => { if (!ev.relatedTarget?.closest?.('.vc-edita')) prorrogar(v, ev.currentTarget.value) }} />
                      {movida && <button type="button" className="vc-icono" title="Volver a la fecha original" aria-label="Volver a la fecha original" onClick={() => prorrogar(v, '')}><RotateCcw size={14} strokeWidth={1.8} /></button>}
                    </span>
                  ) : (
                    <>
                      <span className="vc-estado">{e.texto}</span>
                      <button type="button" className="vc-icono" title="Cambiar la fecha (prórroga)" aria-label={`Cambiar la fecha de ${v.obligacion}, ${v.periodo}`} onClick={() => setEditando(v.id)}><Pencil size={14} strokeWidth={1.8} /></button>
                    </>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}

      <p className="vc-nota">
        Fechas del calendario perpetuo de la DNIT, corridas al primer día hábil. No incluyen prórrogas excepcionales ni feriados trasladados por decreto: cambiá la fecha con el lápiz.
        Los plazos de salarios y aguinaldo del REOP salen de material de clase; confirmalos en el MTESS.
      </p>
    </div>
  )
}

function Configuracion({ cliente, onCambio, onCerrar }) {
  const conf = cliente.vencimientos || {}
  const [patronal, setPatronal] = useState(conf.numeroPatronal || '')
  const imps = impuestosDe(cliente)
  return (
    <section className="vc-conf" aria-label={`Obligaciones de ${cliente.razonSocial}`}>
      <header>
        <h2>Obligaciones de {cliente.razonSocial}</h2>
        <button type="button" className="q-btn q-btn--line" onClick={onCerrar}>Listo</button>
      </header>
      <p>Los impuestos salen de Gestión de Clientes. Acá se agrega lo que no depende de ellos.</p>
      <div className="vc-conf__grid">
        {OPCIONES.map((o) => (
          <label key={o.id} className="vc-opcion">
            <input type="checkbox" checked={Boolean(conf[o.id])} onChange={(e) => onCambio({ [o.id]: e.target.checked })} />
            <span>{o.label}<small>{o.hint}</small></span>
          </label>
        ))}
        {imps.includes('ire_general') && (
          <label className="vc-opcion">
            <input type="checkbox" checked={conf.egdur !== false} onChange={(e) => onCambio({ egdur: e.target.checked })} />
            <span>Presenta la DJI del IDU<small>sexto mes tras el cierre</small></span>
          </label>
        )}
      </div>
      <div className="vc-conf__campos">
        {imps.includes('ire_general') && (
          <label>
            <span className="q-label">Mes de cierre</span>
            <select className="vc-select" value={Number(conf.mesCierre) || 12} onChange={(e) => onCambio({ mesCierre: Number(e.target.value) })}>
              {CIERRES.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
            </select>
          </label>
        )}
        <label>
          <span className="q-label">Número patronal MTESS</span>
          <input className="vc-select" inputMode="numeric" value={patronal} placeholder="Si tiene trabajadores" onChange={(e) => setPatronal(e.target.value.replace(/[^\d-]/g, ''))} onBlur={() => { if (patronal !== (conf.numeroPatronal || '')) onCambio({ numeroPatronal: patronal }) }} />
        </label>
      </div>
    </section>
  )
}

export default Vencimientos
