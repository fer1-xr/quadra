import React, { useMemo, useRef, useState } from 'react'
import { Upload, CheckCircle2, AlertTriangle, CloudDownload, X } from 'lucide-react'
import PageHead from '../PageHead'
import { useContable } from './ContableContext'
import { gs, fechaCorta } from '../../services/contabilidad'
import { rucDnitExacto } from '../../services/rucDnit'
import { consultarLoteSifen } from '../../services/sifen'
import { VEREDICTOS, clasificarFactura, regimenDe } from '../../services/deducibilidad'
import { ESTADO_LABEL, TIPO_LABEL, decodificarCdc, descargarRevisionExcel, leerArchivoCdc } from '../../services/revisionCdc'
import { periodoArchivo } from '../../services/nombreArchivo'
import '../../styles/Informes.css'
import '../../styles/RevisionCdc.css'

const LOTE = 20
const ACEPTA = '.xlsx,.xls,.csv,.html,.htm,.txt,.pdf,.xml'
const TONO = { deducible: 'ok', condicional: 'warn', revisar: 'warn', 'no-deducible': 'err', 'no-aplica': '' }
// errores que no dependen del CDC: la consulta se corta y se avisa una vez
const DE_CONFIGURACION = new Set(['SIN_CERTIFICADO', 'CERTIFICADO', 'CONEXION', 'LIMITE'])

/** la fila con los datos de una factura (SIFEN o XML) */
const conDatos = (fila, d) => ({
  ...fila,
  tipoDoc: d.tipoDoc || fila.tipoDoc,
  numero: d.numero || fila.numero,
  fecha: d.fecha || fila.fecha,
  proveedorRuc: d.emisor?.ruc || fila.proveedorRuc,
  proveedor: d.emisor?.nombre || fila.proveedor,
  receptorRuc: d.receptor?.ruc ?? '',
  total: d.total ?? fila.total,
  moneda: d.moneda || 'PYG',
  items: d.items || [],
  cancelado: !!d.cancelado,
  estado: d.origen === 'xml' ? 'xml' : 'sifen',
  error: ''
})

function Veredicto({ x, onCambiar, etiqueta }) {
  if (!x) return null
  return (
    <div className="rc-ver">
      <select className={`q-input ct-select rc-ver__sel is-${TONO[x.v] || 'na'}`} value={x.v} aria-label={etiqueta} onChange={(e) => onCambiar(e.target.value)}>
        {Object.entries(VEREDICTOS).map(([v, { label }]) => <option key={v} value={v}>{label}</option>)}
      </select>
      {x.casilla && <small className="rc-ver__cas">casilla 515: {x.casilla}</small>}
    </div>
  )
}

export default function RevisionCdc() {
  const { contribuyente } = useContable()
  const reg = useMemo(() => regimenDe(contribuyente), [contribuyente])
  const [base, setBase] = useState([]) // filas con los datos leídos
  const [cambios, setCambios] = useState({}) // cdc → { ire, irp, nota } del contador
  const [aviso, setAviso] = useState(null)
  const [arrastrando, setArrastrando] = useState(false)
  const [progreso, setProgreso] = useState(null)
  const [filtro, setFiltro] = useState('todas')
  const [abierta, setAbierta] = useState(null)
  const cancelar = useRef(false)
  const archivo = useRef(null)

  const filas = useMemo(() => base.map((f) => {
    const auto = clasificarFactura({
      tipoDoc: f.tipoDoc,
      cancelado: f.cancelado,
      receptorRuc: f.estado === 'sifen' || f.estado === 'xml' ? f.receptorRuc : undefined,
      proveedor: f.proveedor,
      items: f.items
    }, contribuyente?.ruc, reg)
    const c = cambios[f.cdc] || {}
    const fijar = (x, v) => (x && v ? { ...x, v, motivo: `Cambiado por el contador. ${x.motivo}` } : x)
    // el concepto es el texto exacto de cada ítem de la factura, sin resumir
    const concepto = (f.items || []).map((i) => i.descripcion).join('; ')
    return { ...f, concepto, ire: fijar(auto.ire, c.ire), irp: fijar(auto.irp, c.irp), nota: c.nota || '' }
  }), [base, cambios, contribuyente?.ruc, reg])

  // sin el detalle de la factura: falta consultarla (o reintentar si falló por algo pasajero)
  const sinDetalle = (f) => f.estado === 'pendiente' || f.estado === 'marangatu' || f.estado === 'error'
  const pendientes = base.filter((f) => sinDetalle(f) && !['0420', '0421', 'CDC'].includes(f.codigo))

  const visibles = filas.filter((f) => {
    if (filtro === 'todas') return true
    const vs = [f.ire?.v, f.irp?.v]
    if (filtro === 'revisar') return vs.includes('revisar') || vs.includes('condicional')
    if (filtro === 'no') return vs.includes('no-deducible')
    if (filtro === 'error') return sinDetalle(f)
    return true
  })

  const cambiar = (cdc, cambio) => setCambios((m) => ({ ...m, [cdc]: { ...(m[cdc] || {}), ...cambio } }))

  /* ── archivos ── */
  const leer = async (files) => {
    const lista = Array.from(files || [])
    if (!lista.length) return
    setAviso({ tono: 'info', texto: 'Leyendo…' })
    const nuevas = []
    const conocidas = new Set(base.map((f) => f.cdc))
    let remisiones = 0
    let completadas = 0
    const errores = []
    for (const file of lista) {
      try {
        const { filas: leidas, facturas } = await leerArchivoCdc(file)
        const xml = new Map(facturas.map((d) => [d.cdc, d]))
        leidas.forEach(({ cdc, fuente }) => {
          const dec = decodificarCdc(cdc)
          if (dec.tipoDoc === 'remision') { remisiones++; return }
          const fila = {
            ...dec,
            proveedorRuc: dec.emisorRuc,
            proveedor: fuente.nombre || '',
            total: fuente.total ?? null,
            items: [],
            estado: fuente.nombre || fuente.total != null ? 'marangatu' : 'pendiente',
            archivo: file.name
          }
          const d = xml.get(cdc)
          if (conocidas.has(cdc)) {
            // un XML completa una fila que ya estaba
            if (d) {
              completadas++
              setBase((b) => b.map((x) => (x.cdc === cdc ? conDatos(x, d) : x)))
            }
            return
          }
          conocidas.add(cdc)
          nuevas.push(d ? conDatos(fila, d) : fila)
        })
        if (!leidas.length) errores.push(`${file.name}: no encontré ningún CDC.`)
      } catch (e) {
        console.error(e)
        errores.push(`${file.name}: no se pudo leer.`)
      }
    }

    // nombre del proveedor desde el padrón de la DNIT, cuando el archivo no lo trae
    const sinNombre = [...new Set(nuevas.filter((f) => !f.proveedor).map((f) => f.proveedorRuc))]
    const nombres = new Map()
    for (let i = 0; i < sinNombre.length; i += 6) {
      const res = await Promise.all(sinNombre.slice(i, i + 6).map((r) => rucDnitExacto(r)))
      res.forEach((r, k) => { if (r) nombres.set(sinNombre[i + k], r.nombre) })
    }
    nuevas.forEach((f) => { if (!f.proveedor) f.proveedor = nombres.get(f.proveedorRuc) || '' })

    setBase((b) => [...b, ...nuevas].sort((a, b2) => (a.fecha || '').localeCompare(b2.fecha || '') || a.numero.localeCompare(b2.numero)))
    const partes = []
    if (nuevas.length || !completadas) partes.push(`${nuevas.length} ${nuevas.length === 1 ? 'comprobante nuevo' : 'comprobantes nuevos'}`)
    if (completadas) partes.push(`${completadas} ${completadas === 1 ? 'completado' : 'completados'} con su XML`)
    if (remisiones) partes.push(`${remisiones} ${remisiones === 1 ? 'nota de remisión omitida' : 'notas de remisión omitidas'}`)
    if (errores.length) partes.push(errores.join(' '))
    setAviso({ tono: errores.length && !nuevas.length ? 'err' : 'ok', texto: partes.join(' · ') })
  }

  /* ── SIFEN ── */
  const consultar = async () => {
    const cola = pendientes.map((f) => f.cdc)
    if (!cola.length) return
    cancelar.current = false
    setProgreso({ hechas: 0, total: cola.length })
    let corte = null
    let hechas = 0
    for (let i = 0; i < cola.length && !cancelar.current && !corte; i += LOTE) {
      const lote = cola.slice(i, i + LOTE)
      const r = await consultarLoteSifen(lote, contribuyente.clienteId)
      if (r.error) { corte = r.error; break }
      const porCdc = new Map(r.data.resultados.map((x) => [x.cdc, x]))
      const config = r.data.resultados.find((x) => DE_CONFIGURACION.has(x.error?.codigo))
      if (config) corte = config.error
      setBase((b) => b.map((f) => {
        const x = porCdc.get(f.cdc)
        if (!x || (x.error && DE_CONFIGURACION.has(x.error.codigo))) return f
        if (x.data) return conDatos(f, x.data)
        return { ...f, estado: x.error.codigo === 'AJENA' ? 'sifen' : 'error', codigo: x.error.codigo, error: x.error.message, receptorRuc: x.error.codigo === 'AJENA' ? '0' : f.receptorRuc }
      }))
      hechas += lote.length
      setProgreso({ hechas, total: cola.length })
    }
    setProgreso(null)
    if (corte) {
      setAviso({
        tono: 'err',
        texto: corte.codigo === 'SIN_CERTIFICADO'
          ? 'La consulta a SIFEN todavía no está configurada en el servidor (falta el certificado digital). Mientras tanto Quadra clasifica por el rubro del proveedor; para ver el detalle, cargá los XML de las facturas.'
          : corte.message
      })
    } else if (cancelar.current) setAviso({ tono: 'info', texto: `Consulta detenida: ${hechas} de ${cola.length} consultadas.` })
    else setAviso({ tono: 'ok', texto: `Consulta terminada: ${cola.length} ${cola.length === 1 ? 'factura' : 'facturas'}.` })
  }

  const descargar = () => {
    const fechas = filas.map((f) => f.fecha).filter(Boolean).sort()
    return descargarRevisionExcel({ filas, contribuyente, reg, periodo: fechas.length ? periodoArchivo(fechas[0], fechas[fechas.length - 1]) : '' })
  }

  const cuenta = (k, v) => filas.filter((f) => f[k]?.v === v)
  const suma = (lista) => lista.reduce((s, f) => s + (Number(f.total) || 0), 0)

  return (
    <div className="q-sheet q-sheet--wide ct-sheet">
      <PageHead
        title="Revisión de compras por CDC"
        lede="Bajá de Marangatu el registro de comprobantes (Excel, CSV o la página guardada) o juntá los XML o PDF de las facturas y soltalos acá. Quadra encuentra cada CDC, consulta la factura en SIFEN por el web service oficial, sin captcha, y arma el informe con el proveedor, lo que se compró y si el gasto es deducible."
        equation={[{ v: 'CDC' }, { op: '→' }, { v: 'SIFEN' }, { op: '→' }, { v: 'Concepto' }, { op: '→' }, { v: 'Deducible' }]}
        caption="clasificación orientativa: confirmala en cada caso"
      />

      <div
        className={`inf-drop ${arrastrando ? 'is-over' : ''}`}
        onDragOver={(e) => { e.preventDefault(); setArrastrando(true) }}
        onDragLeave={() => setArrastrando(false)}
        onDrop={(e) => { e.preventDefault(); setArrastrando(false); leer(e.dataTransfer.files) }}
      >
        <Upload size={26} strokeWidth={1.5} aria-hidden="true" />
        <p className="inf-drop__t">Arrastrá los archivos acá</p>
        <p className="inf-drop__s">Registro de Marangatu (.xlsx, .csv o página .html), XML de las facturas, PDF o texto con los CDC</p>
        <button type="button" className="q-btn q-btn--primary" onClick={() => archivo.current?.click()}>Elegir archivos</button>
        <input ref={archivo} type="file" accept={ACEPTA} multiple hidden onChange={(e) => { leer(e.target.files); e.target.value = '' }} />
      </div>

      {aviso && (
        <p className={`inf-aviso is-${aviso.tono}`} role="status">
          {aviso.tono === 'ok' ? <CheckCircle2 size={16} aria-hidden="true" /> : aviso.tono === 'err' ? <AlertTriangle size={16} aria-hidden="true" /> : null} {aviso.texto}
        </p>
      )}

      {base.length > 0 && (
        <>
          <section className="q-card ct-card ct-panel" aria-label="Resumen y acciones">
            <div className="rc-resumen">
              <div><span className="q-label">Comprobantes</span><strong>{filas.length}</strong><small>₲ {gs(suma(filas))}</small></div>
              {['ire', 'irp'].filter((k) => reg[k]).map((k) => (
                <div key={k}>
                  <span className="q-label">{k.toUpperCase()} deducible</span>
                  <strong>{cuenta(k, 'deducible').length}</strong>
                  <small>₲ {gs(suma(cuenta(k, 'deducible')))} · {cuenta(k, 'condicional').length + cuenta(k, 'revisar').length} a revisar · {cuenta(k, 'no-deducible').length} no</small>
                </div>
              ))}
              <div><span className="q-label">Sin datos de SIFEN</span><strong>{pendientes.length}</strong><small>{base.filter((f) => f.estado === 'sifen' || f.estado === 'xml').length} con detalle</small></div>
            </div>
            <div className="ct-barra">
              <div className="ct-seg ct-seg--sm" role="tablist" aria-label="Filtrar">
                {[['todas', 'Todas'], ['revisar', 'A revisar'], ['no', 'No deducibles'], ['error', 'Sin detalle']].map(([id, l]) => (
                  <button key={id} type="button" role="tab" aria-selected={filtro === id} className={filtro === id ? 'is-on' : ''} onClick={() => setFiltro(id)}>{l}</button>
                ))}
              </div>
              {progreso ? (
                <>
                  <span className="rc-prog" role="status">Consultando SIFEN… {progreso.hechas} de {progreso.total}</span>
                  <button type="button" className="q-btn" onClick={() => { cancelar.current = true }}>Detener</button>
                </>
              ) : (
                <button type="button" className="q-btn" onClick={consultar} disabled={!pendientes.length}>
                  <CloudDownload size={15} aria-hidden="true" /> Consultar en SIFEN ({pendientes.length})
                </button>
              )}
              <button type="button" className="q-btn q-btn--primary" onClick={descargar} disabled={!!progreso}>Descargar Excel</button>
              <button type="button" className="q-btn q-btn--ghost" onClick={() => { setBase([]); setCambios({}); setAviso(null) }} disabled={!!progreso}>
                <X size={15} aria-hidden="true" /> Limpiar
              </button>
            </div>
          </section>

          <section className="q-card ct-card ct-panel" aria-label="Comprobantes">
            <div className="ct-tabla-wrap">
              <table className="ct-tabla rc-tabla">
                <thead>
                  <tr>
                    <th>Fecha</th><th>Comprobante</th><th>Proveedor</th><th>Concepto de compra</th><th className="ct-num">Total</th>
                    {reg.ire && <th>IRE</th>}
                    {reg.irp && <th>IRP</th>}
                    <th>Datos</th>
                  </tr>
                </thead>
                <tbody>
                  {visibles.map((f) => (
                    <React.Fragment key={f.cdc}>
                      <tr className={abierta === f.cdc ? 'is-open' : ''}>
                        <td>{fechaCorta(f.fecha)}</td>
                        <td>
                          <span className="ct-mono">{f.numero}</span>
                          {f.tipoDoc !== 'factura' && <small className="rc-sub">{TIPO_LABEL[f.tipoDoc]}</small>}
                        </td>
                        <td>
                          {f.proveedor || <em className="rc-sub">Sin nombre</em>}
                          <small className="rc-sub ct-mono">{f.proveedorRuc}</small>
                        </td>
                        <td className="rc-concepto">
                          <button type="button" className="ct-link" onClick={() => setAbierta(abierta === f.cdc ? null : f.cdc)} aria-expanded={abierta === f.cdc}>
                            {f.items?.length
                              ? <span className="rc-items-celda">{f.items.map((i, k) => <span key={k}>{i.descripcion}</span>)}</span>
                              : <em className="rc-sub">Sin detalle: consultá SIFEN o cargá el XML</em>}
                          </button>
                        </td>
                        <td className="ct-num">{f.total != null ? `${f.moneda && f.moneda !== 'PYG' ? `${f.moneda} ` : ''}${gs(f.total)}` : '—'}</td>
                        {reg.ire && <td><Veredicto x={f.ire} etiqueta={`IRE de ${f.numero}`} onCambiar={(v) => cambiar(f.cdc, { ire: v })} /></td>}
                        {reg.irp && <td><Veredicto x={f.irp} etiqueta={`IRP de ${f.numero}`} onCambiar={(v) => cambiar(f.cdc, { irp: v })} /></td>}
                        <td>
                          <span className={`ct-estado ${f.estado === 'sifen' || f.estado === 'xml' ? 'is-ok' : f.estado === 'error' ? 'is-err' : 'is-warn'}`} title={f.error || undefined}>
                            {ESTADO_LABEL[f.estado]}
                          </span>
                        </td>
                      </tr>
                      {abierta === f.cdc && (
                        <tr className="rc-detalle">
                          <td colSpan={6 + (reg.ire ? 1 : 0) + (reg.irp ? 1 : 0)}>
                            {f.error && <p className="ct-hint is-warn">{f.error}</p>}
                            {f.items?.length > 0 && (
                              <ul className="rc-items">
                                {f.items.map((i, k) => <li key={k}><span>{i.cantidad != null ? `${i.cantidad} × ` : ''}{i.descripcion}</span>{i.total != null && <span className="ct-mono">{gs(i.total)}</span>}</li>)}
                              </ul>
                            )}
                            {f.ire && <p><strong>IRE:</strong> {f.ire.motivo}</p>}
                            {f.irp && <p><strong>IRP:</strong> {f.irp.motivo}</p>}
                            <label className="q-label" htmlFor={`rc-nota-${f.cdc}`}>Nota del contador</label>
                            <input id={`rc-nota-${f.cdc}`} className="q-input" defaultValue={f.nota} placeholder="Ej.: gasto del vehículo de la empresa"
                              onBlur={(e) => cambiar(f.cdc, { nota: e.target.value })} />
                            <p className="rc-cdc">CDC <span className="ct-mono">{f.cdc}</span></p>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
            {!visibles.length && <p className="am-vacio">No hay comprobantes con este filtro.</p>}
          </section>
        </>
      )}
    </div>
  )
}
