import React, { useEffect, useMemo, useRef, useState } from 'react'
import { FileDown, Eye, ImagePlus, Trash2, Stamp, Plus, Undo2, BookOpen } from 'lucide-react'
import PageHead, { Figures } from '../PageHead'
import { useLibros } from './Informes'
import { MESES } from '../../services/contabilidad'
import { librosObligatorios } from '../../services/informes'
import {
  LIBROS_RUBRICA, POSICIONES, AUTORIDADES, usoDe, tomosDe, tomoActivo, nuevaRubrica, conEmision,
  errorRubrica, prepararRubrica
} from '../../services/rubricas'
import { libroPdf, armarLibro, textoPeriodo } from './libroPdf'
import '../../styles/LibrosRubricados.css'
import { nombreReporte, periodoArchivo } from '../../services/nombreArchivo'

const ultimoDia = (y, m) => new Date(y, m, 0).getDate()
const mm = (m) => String(m).padStart(2, '0')
const fechaLarga = (iso) => (iso ? new Date(iso).toLocaleDateString('es-PY', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '—')

/** barra de uso del tomo, dibujada como renglones de un libro */
function Uso({ r, chico }) {
  const u = usoDe(r)
  const tono = u.disponibles === 0 ? 'is-lleno' : u.pct > 0.85 ? 'is-poco' : ''
  return (
    <div className={`lr-uso ${tono} ${chico ? 'lr-uso--chico' : ''}`}>
      <div className="lr-uso__barra" role="meter" aria-valuemin={0} aria-valuemax={u.total} aria-valuenow={u.usados} aria-label="Folios usados">
        <span style={{ width: `${Math.min(100, u.pct * 100)}%` }} />
      </div>
      {!chico && <small>{u.usados} de {u.total} folios · quedan {u.disponibles}</small>}
    </div>
  )
}

function Rubrica({ borrador, set }) {
  const input = useRef(null)
  const [quitarFondo, setQuitarFondo] = useState(true)
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  const elegir = async (file) => {
    setError('')
    const e = errorRubrica(file)
    if (e) { setError(e); return }
    setCargando(true)
    try {
      const img = await prepararRubrica(file, { quitarFondo })
      set({ imagen: img.dataUrl, imagenTipo: img.tipo, imagenAncho: img.ancho, imagenAlto: img.alto, imagenNombre: file.name })
    } catch (err) {
      setError(err.message)
    } finally {
      setCargando(false)
      if (input.current) input.current.value = ''
    }
  }

  return (
    <div className="lr-rubrica">
      <div
        className={`lr-rubrica__hoja ${borrador.imagen ? '' : 'is-vacia'}`}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) elegir(f) }}
      >
        {borrador.imagen ? (
          <img src={borrador.imagen} alt="Rúbrica del libro" style={{ opacity: Number(borrador.opacidad) || 0.92 }} />
        ) : (
          <button type="button" className="lr-rubrica__vacio" onClick={() => input.current?.click()}>
            <Stamp size={26} strokeWidth={1.4} aria-hidden="true" />
            <span>Subí la foto o el escaneo de la rúbrica</span>
            <small>JPG, PNG o WebP · podés arrastrarla acá</small>
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={(e) => e.target.files?.[0] && elegir(e.target.files[0])} />
      <div className="lr-rubrica__acciones">
        <button type="button" className="q-btn q-btn--line" onClick={() => input.current?.click()} disabled={cargando}>
          <ImagePlus size={15} strokeWidth={1.8} /> {cargando ? 'Procesando…' : borrador.imagen ? 'Cambiar imagen' : 'Cargar imagen'}
        </button>
        {borrador.imagen && (
          <button type="button" className="q-btn q-btn--ghost" onClick={() => set({ imagen: '', imagenTipo: '', imagenAncho: 0, imagenAlto: 0, imagenNombre: '' })}>
            <Trash2 size={15} strokeWidth={1.8} /> Quitar
          </button>
        )}
        <label className="il-check lr-check">
          <input type="checkbox" checked={quitarFondo} onChange={(e) => setQuitarFondo(e.target.checked)} />
          Volver transparente el papel
        </label>
      </div>
      {error && <p className="lr-error" role="alert">{error}</p>}
      <div className="lr-campos">
        <label className="il-campo">
          <span className="q-label">Ubicación en la hoja</span>
          <select className="q-input" value={borrador.posicion} onChange={(e) => set({ posicion: e.target.value })}>
            {POSICIONES.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
          </select>
        </label>
        <label className="il-campo">
          <span className="q-label">Ancho ({borrador.anchoMm} mm)</span>
          <input type="range" min="20" max="60" step="1" value={borrador.anchoMm} onChange={(e) => set({ anchoMm: Number(e.target.value) })} />
        </label>
        <label className="il-campo">
          <span className="q-label">Intensidad ({Math.round((Number(borrador.opacidad) || 0.92) * 100)} %)</span>
          <input type="range" min="0.4" max="1" step="0.02" value={borrador.opacidad} onChange={(e) => set({ opacidad: Number(e.target.value) })} />
        </label>
      </div>
    </div>
  )
}

function Emitir({ L, libro, r, guardar }) {
  const ej = L.ejercicio
  const anual = libro.id === 'ct-inventario'
  const [m1, setM1] = useState(1)
  const [m2, setM2] = useState(12)
  const [conRubrica, setConRubrica] = useState(true)
  const [cuadricula, setCuadricula] = useState(true)
  const [aviso, setAviso] = useState('')
  const desde = `${ej}-${mm(anual ? 1 : m1)}-01`
  const hasta = `${ej}-${mm(anual ? 12 : m2)}-${ultimoDia(ej, anual ? 12 : m2)}`
  const malo = !anual && m1 > m2
  const u = r ? usoDe(r) : null

  const datos = useMemo(() => (malo ? null : armarLibro(L, libro.id, desde, hasta)), [L, libro.id, desde, hasta, malo])
  const opciones = (folioInicial) => ({
    titulo: libro.nombre,
    contribuyente: L.contribuyente,
    ejercicio: ej,
    periodo: anual ? `Inventario al 31/12/${ej}` : textoPeriodo(desde, hasta),
    folioInicial,
    rubrica: r,
    conRubrica: conRubrica && !!r?.imagen,
    cuadricula,
    orientacion: datos?.orientacion,
    transporte: datos?.transporte,
    totales: datos?.totales,
    folioTexto: !!r
  })
  // cuántas hojas ocupa (se calcula con la misma rutina que arma el PDF)
  const hojas = useMemo(() => {
    if (!datos?.lineas.length) return 0
    try { return libroPdf(datos, opciones(u?.siguiente || 1)).hojas } catch { return 0 }
  }, [datos, conRubrica, cuadricula, r]) // eslint-disable-line react-hooks/exhaustive-deps
  const falta = u && hojas > u.disponibles
  const nombreArchivo = `${nombreReporte('Libro rubricado', libro.nombre, L.contribuyente, anual ? String(ej) : periodoArchivo(desde, hasta))}.pdf`

  const ver = () => {
    const { doc } = libroPdf(datos, opciones(u?.siguiente || 1))
    window.open(doc.output('bloburl'), '_blank')
  }
  const emitir = () => {
    const { doc, hojas: n } = libroPdf(datos, opciones(u?.siguiente || 1))
    doc.save(nombreArchivo)
    if (r) {
      guardar(conEmision(r, { hojas: n, periodo: anual ? `Inventario ${ej}` : textoPeriodo(desde, hasta).replace('Período: ', ''), origen: 'pdf', usuario: L.usuario }))
      setAviso(`Se registraron ${n} ${n === 1 ? 'folio' : 'folios'} (${u.siguiente} a ${u.siguiente + n - 1}). El próximo PDF arranca en el folio ${u.siguiente + n}.`)
    } else {
      setAviso(`PDF descargado (${n} ${n === 1 ? 'hoja' : 'hojas'}). Cargá la rúbrica del libro para numerar los folios y llevar la cuenta de hojas usadas.`)
    }
  }

  return (
    <section className="q-card lr-emitir" aria-labelledby="lr-emitir-t">
      <h3 id="lr-emitir-t" className="lr-h3">Emitir en PDF</h3>
      {anual ? (
        <p className="lr-nota">El Libro Inventario y Balances se emite una vez por ejercicio, al cierre.</p>
      ) : (
        <div className="lr-campos">
          <label className="il-campo">
            <span className="q-label">Desde</span>
            <select className="q-input" value={m1} onChange={(e) => { setM1(Number(e.target.value)); setAviso('') }}>
              {MESES.map((n, i) => <option key={n} value={i + 1}>{n} {ej}</option>)}
            </select>
          </label>
          <label className="il-campo">
            <span className="q-label">Hasta</span>
            <select className="q-input" value={m2} onChange={(e) => { setM2(Number(e.target.value)); setAviso('') }}>
              {MESES.map((n, i) => <option key={n} value={i + 1}>{n} {ej}</option>)}
            </select>
          </label>
        </div>
      )}
      <div className="lr-checks">
        <label className="il-check"><input type="checkbox" checked={conRubrica} disabled={!r?.imagen} onChange={(e) => setConRubrica(e.target.checked)} /> Estampar la rúbrica en cada hoja</label>
        <label className="il-check"><input type="checkbox" checked={cuadricula} onChange={(e) => setCuadricula(e.target.checked)} /> Papel cuadriculado <small>(sacalo si imprimís sobre las hojas rubricadas)</small></label>
      </div>

      <div className={`lr-resumen ${falta ? 'is-warn' : ''}`} role="status">
        {malo ? 'El mes inicial es posterior al final.'
          : !datos?.lineas.length ? 'No hay movimientos en este período.'
            : r
              ? <>Ocupa <strong>{hojas}</strong> {hojas === 1 ? 'hoja' : 'hojas'}: folios <strong>{u.siguiente}</strong> a <strong>{u.siguiente + hojas - 1}</strong>{falta ? ` · el tomo ${r.tomo} tiene solo ${u.disponibles} disponibles: rubricá un tomo nuevo.` : ` · quedan ${u.disponibles - hojas} en el tomo ${r.tomo}.`}</>
              : <>Ocupa <strong>{hojas}</strong> {hojas === 1 ? 'hoja' : 'hojas'} · sin rúbrica cargada, las hojas se numeran desde 1.</>}
      </div>
      {aviso && <p className="lr-aviso">{aviso}</p>}
      <div className="lr-botones">
        <button type="button" className="q-btn q-btn--line" disabled={!hojas} onClick={ver}><Eye size={16} strokeWidth={1.8} /> Vista previa</button>
        <button type="button" className="q-btn q-btn--primary" disabled={!hojas || falta} onClick={emitir}><FileDown size={16} strokeWidth={1.8} /> {r ? 'Descargar y registrar folios' : 'Descargar PDF'}</button>
      </div>
    </section>
  )
}

function Historial({ r, guardar }) {
  const emis = [...(r.emisiones || [])].sort((a, b) => b.desde - a.desde)
  if (!emis.length) return <p className="lr-nota">Todavía no se emitió ninguna hoja de este tomo.</p>
  const anular = () => {
    const ultima = emis[0]
    if (!window.confirm(`¿Anular la emisión de los folios ${ultima.desde} a ${ultima.hasta}? Esos folios vuelven a quedar disponibles.`)) return
    guardar({ ...r, emisiones: (r.emisiones || []).filter((e) => e.id !== ultima.id) })
  }
  return (
    <table className="q-table ct-tabla ct-tabla--mini lr-historial">
      <thead><tr><th>Folios</th><th>Período</th><th>Emitido</th><th>Origen</th><th /></tr></thead>
      <tbody>
        {emis.map((e, i) => (
          <tr key={e.id}>
            <td className="ct-mono">{e.desde}–{e.hasta} <small className="ct-glosa">({e.hojas})</small></td>
            <td>{e.periodo}</td>
            <td className="ct-mono">{fechaLarga(e.fecha)}</td>
            <td className="ct-glosa">{e.origen === 'impresion' ? 'Impresión' : 'PDF'}</td>
            <td className="ct-acciones">{i === 0 && <button type="button" className="ct-icon" title="Anular la última emisión" aria-label="Anular la última emisión" onClick={anular}><Undo2 size={14} /></button>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export default function LibrosRubricados() {
  const L = useLibros()
  const { rubricas, contribuyente } = L
  const libros = useMemo(() => {
    const obl = new Set(librosObligatorios(contribuyente))
    const propios = LIBROS_RUBRICA.filter((l) => obl.has(l.id))
    return propios.length ? propios : LIBROS_RUBRICA
  }, [contribuyente])
  const [libroId, setLibroId] = useState(libros[0]?.id)
  const libro = libros.find((l) => l.id === libroId) || libros[0]
  const tomos = tomosDe(rubricas.items, libro.id)
  const activo = tomoActivo(rubricas.items, libro.id)
  const [tomoId, setTomoId] = useState(null)
  const r = tomos.find((t) => t.id === tomoId) || activo
  const [borrador, setBorrador] = useState(() => r || nuevaRubrica(libro.id))
  const [guardado, setGuardado] = useState('')

  // al cambiar de libro o de tomo, el formulario toma sus datos
  useEffect(() => { setBorrador(r || nuevaRubrica(libro.id)) }, [libro.id, r?.id]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setGuardado('') }, [libro.id])
  const set = (c) => { setBorrador((b) => ({ ...b, ...c })); setGuardado('') }
  const sinGuardar = JSON.stringify({ ...borrador, emisiones: undefined }) !== JSON.stringify({ ...(r || nuevaRubrica(libro.id)), emisiones: undefined })

  const errorTomo = Number(borrador.folioHasta) < Number(borrador.folioDesde) ? 'El último folio es menor que el primero.'
    : r && Number(borrador.folioHasta) < usoDe(r).siguiente - 1 ? `Ya se usaron folios hasta el ${usoDe(r).siguiente - 1}.` : ''

  const guardar = () => {
    if (errorTomo) return
    const g = rubricas.guardar({ ...borrador, libro: libro.id, tomo: Number(borrador.tomo) || 1, folioDesde: Number(borrador.folioDesde) || 1, folioHasta: Number(borrador.folioHasta) || 1, emisiones: r?.emisiones || [] })
    setTomoId(g.id)
    setGuardado('Rúbrica guardada en la nube.')
  }
  const nuevoTomo = () => {
    const ult = tomos[0]
    const sig = ult ? (Number(ult.tomo) || 1) + 1 : 1
    setTomoId('nuevo')
    setBorrador({ ...nuevaRubrica(libro.id, sig, 1), posicion: ult?.posicion || 'sup-der', anchoMm: ult?.anchoMm || 36, opacidad: ult?.opacidad || 0.92, autoridad: ult?.autoridad || AUTORIDADES[0] })
  }
  const borrarTomo = () => {
    if (!r) return
    if (!window.confirm(`¿Borrar el tomo ${r.tomo} del ${libro.nombre} con su rúbrica e historial de folios?`)) return
    rubricas.eliminar(r.id)
    setTomoId(null)
  }

  const totales = libros.reduce((t, l) => {
    const ts = tomosDe(rubricas.items, l.id)
    ts.forEach((x) => { const u = usoDe(x); t.usados += u.usados; t.disp += u.disponibles })
    if (ts.length) t.con += 1
    return t
  }, { usados: 0, disp: 0, con: 0 })
  const enEdicion = tomoId === 'nuevo' ? null : r

  return (
    <div className="q-sheet q-sheet--wide ct-sheet lr">
      <PageHead
        title="Libros rubricados"
        lede="Cargá la imagen de la rúbrica de cada libro y Quadra la estampa en cada hoja del PDF, numera los folios y lleva la cuenta de cuántas hojas usaste y cuántas te quedan en cada tomo."
        equation={[{ v: 'Rubricados' }, { op: '−' }, { v: 'Usados' }, { op: '=' }, { v: 'Disponibles' }]}
        caption="control de folios"
        status={rubricas.status} />
      <Figures items={[
        { label: 'Libros con rúbrica', value: `${totales.con} de ${libros.length}` },
        { label: 'Hojas usadas', value: totales.usados },
        { label: 'Hojas disponibles', value: totales.disp, tone: totales.con && totales.disp < 20 ? 'err' : undefined },
        { label: 'Ejercicio', value: L.ejercicio }
      ]} />

      <section className="q-card ct-card lr-control" aria-label="Control de folios por libro">
        <div className="ct-tabla-wrap">
          <table className="q-table ct-tabla lr-tabla">
            <thead><tr><th>Libro</th><th>Tomo</th><th>Rubricado</th><th className="ct-der">Folios</th><th className="ct-der">Usados</th><th className="ct-der">Disponibles</th><th>Uso</th><th>Última emisión</th></tr></thead>
            <tbody>
              {libros.map((l) => {
                const t = tomoActivo(rubricas.items, l.id)
                const u = t ? usoDe(t) : null
                const ult = t ? [...(t.emisiones || [])].sort((a, b) => b.desde - a.desde)[0] : null
                const usadosTodos = tomosDe(rubricas.items, l.id).reduce((s, x) => s + usoDe(x).usados, 0)
                return (
                  <tr key={l.id} className={l.id === libro.id ? 'is-sel' : ''}>
                    <td><button type="button" className="ct-link" onClick={() => { setLibroId(l.id); setTomoId(null) }}><BookOpen size={14} strokeWidth={1.7} aria-hidden="true" /> {l.nombre}</button></td>
                    <td className="ct-mono">{t ? t.tomo : '—'}</td>
                    <td>{t ? <>{t.fecha ? t.fecha.split('-').reverse().join('/') : 's/f'} <small className="ct-glosa">· {t.autoridad}</small></> : <span className="lr-falta">sin rúbrica</span>}</td>
                    <td className="ct-num">{u ? `${u.desde}–${u.hasta}` : ''}</td>
                    <td className="ct-num">{t ? usadosTodos : ''}</td>
                    <td className={`ct-num ${u && u.disponibles < 10 ? 'is-neg' : ''}`}>{u ? u.disponibles : ''}</td>
                    <td>{t && <Uso r={t} chico />}</td>
                    <td className="ct-glosa">{ult ? `${ult.periodo} · f. ${ult.desde}–${ult.hasta}` : ''}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="lr-libro">
        <header className="lr-libro__head">
          <h2 className="lr-h2">{libro.nombre}</h2>
          <div className="lr-tomos" role="tablist" aria-label="Tomos">
            {[...tomos].reverse().map((t) => (
              <button key={t.id} type="button" role="tab" aria-selected={enEdicion?.id === t.id} className={enEdicion?.id === t.id ? 'is-on' : ''} onClick={() => setTomoId(t.id)}>Tomo {t.tomo}</button>
            ))}
            {tomoId === 'nuevo' && <button type="button" role="tab" aria-selected className="is-on">Tomo {borrador.tomo} (nuevo)</button>}
            <button type="button" className="lr-tomos__mas" onClick={nuevoTomo}><Plus size={14} strokeWidth={1.8} /> Tomo nuevo</button>
          </div>
        </header>

        <div className="lr-grid">
          <section className="q-card lr-datos" aria-labelledby="lr-datos-t">
            <h3 id="lr-datos-t" className="lr-h3">Rúbrica {enEdicion ? `· tomo ${enEdicion.tomo}` : ''}</h3>
            <Rubrica borrador={borrador} set={set} />
            <div className="lr-campos lr-campos--4">
              <label className="il-campo"><span className="q-label">Tomo</span>
                <input className="q-input q-input--num" type="number" min="1" value={borrador.tomo} onChange={(e) => set({ tomo: e.target.value })} /></label>
              <label className="il-campo"><span className="q-label">Primer folio</span>
                <input className="q-input q-input--num" type="number" min="1" value={borrador.folioDesde} onChange={(e) => set({ folioDesde: e.target.value })} /></label>
              <label className="il-campo"><span className="q-label">Último folio</span>
                <input className="q-input q-input--num" type="number" min="1" value={borrador.folioHasta} onChange={(e) => set({ folioHasta: e.target.value })} /></label>
              <label className="il-campo"><span className="q-label">Fecha de rúbrica</span>
                <input className="q-input" type="date" value={borrador.fecha} onChange={(e) => set({ fecha: e.target.value })} /></label>
              <label className="il-campo lr-ancho2"><span className="q-label">Rubricado por</span>
                <select className="q-input" value={borrador.autoridad} onChange={(e) => set({ autoridad: e.target.value })}>
                  {AUTORIDADES.map((a) => <option key={a}>{a}</option>)}
                </select></label>
              <label className="il-campo lr-ancho2"><span className="q-label">Nota</span>
                <input className="q-input" value={borrador.nota} placeholder="p. ej. Acta Nº, escribano" onChange={(e) => set({ nota: e.target.value })} /></label>
            </div>
            {enEdicion && <Uso r={enEdicion} />}
            <footer className="lr-pie">
              <span className={`ct-hint ${errorTomo ? 'lr-error' : ''}`} role="status">{errorTomo || guardado || (sinGuardar ? 'Hay cambios sin guardar.' : '')}</span>
              {enEdicion && <button type="button" className="q-btn q-btn--ghost" onClick={borrarTomo}><Trash2 size={15} strokeWidth={1.8} /> Borrar tomo</button>}
              <button type="button" className="q-btn q-btn--primary" disabled={!!errorTomo || !sinGuardar} onClick={guardar}>Guardar rúbrica</button>
            </footer>
          </section>

          <div className="lr-col">
            <Emitir L={L} libro={libro} r={enEdicion && !sinGuardar ? enEdicion : enEdicion ? { ...enEdicion, ...borrador, emisiones: enEdicion.emisiones } : null} guardar={rubricas.guardar} />
            {enEdicion && (
              <section className="q-card lr-hist" aria-labelledby="lr-hist-t">
                <h3 id="lr-hist-t" className="lr-h3">Folios emitidos · tomo {enEdicion.tomo}</h3>
                <Historial r={enEdicion} guardar={rubricas.guardar} />
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
