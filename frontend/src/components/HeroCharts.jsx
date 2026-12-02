import React, { useMemo, useState } from 'react'
import { ContableProvider, useContable } from './contable/ContableContext'
import { gs, MESES } from '../services/contabilidad'
import { serieMensual, equilibrio } from '../services/indicadores'

// Gráficos del panel de Inicio. Salen de las ventas, compras y asientos
// cargados del contribuyente en el ejercicio: cada carga los mueve.

const W = 460
const H = 250
const P = { l: 46, r: 14, t: 14, b: 26 }
const X0 = P.l
const X1 = W - P.r
const Y0 = P.t
const Y1 = H - P.b

const CORTOS = MESES.map((m) => m.slice(0, 3))
const suma = (xs) => xs.reduce((t, v) => t + v, 0)

const abrev = (v) => {
  const a = Math.abs(v)
  const f = (x, s) => `${v < 0 ? '−' : ''}${x.toLocaleString('es-PY', { maximumFractionDigits: x < 10 ? 1 : 0 })}${s}`
  if (a >= 1e9) return f(a / 1e9, ' mil M')
  if (a >= 1e6) return f(a / 1e6, ' M')
  if (a >= 1e3) return f(a / 1e3, ' mil')
  return f(a, '')
}

/** marcas redondas que cubren de lo a hi */
const escala = (min, max) => {
  const span = max - min || 1
  const bruto = span / 4
  const pot = 10 ** Math.floor(Math.log10(bruto))
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * pot).find((m) => m >= bruto)
  const lo = Math.floor(min / paso) * paso
  const hi = Math.ceil(max / paso) * paso
  const marcas = []
  for (let v = lo; v <= hi + paso / 2; v += paso) marcas.push(v)
  return { lo, hi: marcas[marcas.length - 1], marcas }
}

function Marco({ marcas, y, children }) {
  return (
    <>
      {marcas.map((v) => (
        <g key={v}>
          <line className={v === 0 ? 'q-plot__axis' : 'q-plot__rule'} x1={X0} x2={X1} y1={y(v)} y2={y(v)} />
          <text className="q-plot__tick" x={X0 - 7} y={y(v) + 3} textAnchor="end">{abrev(v)}</text>
        </g>
      ))}
      {children}
    </>
  )
}

const xMes = (i) => X0 + ((X1 - X0) / 12) * (i + 0.5)
const ANCHO_MES = (X1 - X0) / 12

/** barra con la punta redondeada, apoyada en el cero */
const barra = (x, w, yv, y0) => {
  const r = Math.min(3, Math.abs(yv - y0))
  const s = yv <= y0 ? 1 : -1
  return `M${x} ${y0} V${yv + s * r} Q${x} ${yv} ${x + r} ${yv} H${x + w - r} Q${x + w} ${yv} ${x + w} ${yv + s * r} V${y0} Z`
}

function Meses({ onHover, hover, filas }) {
  return (
    <>
      {CORTOS.map((m, i) => <text key={m} className={`q-plot__tick ${hover === i ? 'is-on' : ''}`} x={xMes(i)} y={H - 8} textAnchor="middle">{m}</text>)}
      {CORTOS.map((m, i) => (
        <rect key={m} x={X0 + ANCHO_MES * i} y={Y0} width={ANCHO_MES} height={Y1 - Y0} fill="transparent" tabIndex={0} className="q-plot__zona"
          aria-label={`${MESES[i]}: ${filas(i).map(([t, v]) => `${t} ₲ ${gs(v)}`).join(', ')}`}
          onMouseEnter={() => onHover(i)} onFocus={() => onHover(i)} onBlur={() => onHover(null)} />
      ))}
    </>
  )
}

function BarrasDobles({ a, b, hover, setHover, filas }) {
  const { lo, hi, marcas } = escala(Math.min(0, ...a, ...b), Math.max(1, ...a, ...b))
  const y = (v) => Y1 - ((v - lo) / (hi - lo)) * (Y1 - Y0)
  const w = Math.min(11, ANCHO_MES / 2 - 3)
  return (
    <Marco marcas={marcas} y={y}>
      {hover != null && <rect className="q-plot__foco" x={X0 + ANCHO_MES * hover} y={Y0} width={ANCHO_MES} height={Y1 - Y0} />}
      {a.map((v, i) => v !== 0 && <path key={`a${i}`} className="q-bar q-bar--a" style={{ animationDelay: `${i * 35}ms`, transformOrigin: `0 ${y(0)}px` }} d={barra(xMes(i) - w - 1, w, y(v), y(0))} />)}
      {b.map((v, i) => v !== 0 && <path key={`b${i}`} className="q-bar q-bar--b" style={{ animationDelay: `${i * 35 + 60}ms`, transformOrigin: `0 ${y(0)}px` }} d={barra(xMes(i) + 1, w, y(v), y(0))} />)}
      <Meses onHover={setHover} hover={hover} filas={filas} />
    </Marco>
  )
}

function Caja({ neto, hover, setHover, filas, ult }) {
  const saldo = []
  neto.reduce((s, v, i) => { saldo[i] = s + v; return saldo[i] }, 0)
  const dibujado = saldo.slice(0, ult + 1)
  const { lo, hi, marcas } = escala(Math.min(0, ...neto, ...dibujado), Math.max(1, ...neto, ...dibujado))
  const y = (v) => Y1 - ((v - lo) / (hi - lo)) * (Y1 - Y0)
  const w = Math.min(16, ANCHO_MES - 8)
  return (
    <Marco marcas={marcas} y={y}>
      {hover != null && <rect className="q-plot__foco" x={X0 + ANCHO_MES * hover} y={Y0} width={ANCHO_MES} height={Y1 - Y0} />}
      {neto.map((v, i) => v !== 0 && <path key={i} className={`q-bar ${v < 0 ? 'q-bar--neg' : 'q-bar--a'}`} style={{ animationDelay: `${i * 35}ms`, transformOrigin: `0 ${y(0)}px` }} d={barra(xMes(i) - w / 2, w, y(v), y(0))} />)}
      {dibujado.length > 1 && <path className="q-line q-line--c" pathLength="1" d={dibujado.map((v, i) => `${i ? 'L' : 'M'}${xMes(i)} ${y(v)}`).join(' ')} />}
      {dibujado.map((v, i) => (i === ult || hover === i) && <circle key={i} className="q-dot q-dot--c" cx={xMes(i)} cy={y(v)} r="4" />)}
      <Meses onHover={setHover} hover={hover} filas={filas} />
    </Marco>
  )
}

/** ingresos contra costos totales: se cruzan en el punto de equilibrio */
function Equilibrio({ e }) {
  const tope = Math.max(e.ventas, e.punto && e.punto < e.ventas * 4 ? e.punto : 0) * 1.12 || 1
  const { hi, marcas } = escala(0, Math.max(tope, e.fijos + e.variables))
  const x = (v) => X0 + (v / tope) * (X1 - X0)
  const y = (v) => Y1 - (v / hi) * (Y1 - Y0)
  const razon = e.ventas > 0 ? e.variables / e.ventas : 0
  const costo = (v) => e.fijos + razon * v
  const visible = e.punto != null && e.punto <= tope
  const px = visible ? x(e.punto) : null
  const py = visible ? y(e.punto) : null
  const gana = e.utilidad >= 0
  return (
    <Marco marcas={marcas} y={y}>
      {visible && <path className="q-zona q-zona--neg" d={`M${x(0)} ${y(0)} L${px} ${py} L${x(0)} ${y(costo(0))} Z`} />}
      {visible && <path className="q-zona q-zona--pos" d={`M${px} ${py} L${x(tope)} ${y(tope)} L${x(tope)} ${y(costo(tope))} Z`} />}
      <line className="q-plot__ref" x1={X0} x2={X1} y1={y(e.fijos)} y2={y(e.fijos)} />
      <path className="q-line q-line--b" pathLength="1" d={`M${x(0)} ${y(costo(0))} L${x(tope)} ${y(costo(tope))}`} />
      <path className="q-line q-line--a" pathLength="1" d={`M${x(0)} ${y(0)} L${x(tope)} ${y(tope)}`} />
      <text className="q-plot__tick" x={X1 - 4} y={y(e.fijos) - 5} textAnchor="end">Fijos {abrev(e.fijos)}</text>
      {visible && (
        <g className="q-plot__pop">
          <line className="q-plot__guide" x1={px} x2={px} y1={py} y2={Y1} />
          <circle className="q-dot q-dot--pe" cx={px} cy={py} r="5" />
          <text className="q-plot__nota" x={px} y={H - 8} textAnchor={px > W - 110 ? 'end' : px < X0 + 60 ? 'start' : 'middle'}>Equilibrio {abrev(e.punto)}</text>
        </g>
      )}
      <g className="q-plot__pop">
        <line className="q-plot__hoy" x1={x(e.ventas)} x2={x(e.ventas)} y1={y(e.ventas)} y2={y(costo(e.ventas))} />
        <circle className="q-dot q-dot--a" cx={x(e.ventas)} cy={y(e.ventas)} r="4.5" />
        <circle className="q-dot q-dot--b" cx={x(e.ventas)} cy={y(costo(e.ventas))} r="4.5" />
        <text className="q-plot__nota" x={x(e.ventas) - 9} y={(y(e.ventas) + y(costo(e.ventas))) / 2 + (visible && Math.abs(px - x(e.ventas)) < 30 ? -14 : 3)} textAnchor="end">{gana ? 'Utilidad' : 'Pérdida'} {abrev(e.utilidad)}</text>
      </g>
    </Marco>
  )
}

const TABS = [
  { id: 'resultado', label: 'Ventas y gastos' },
  { id: 'equilibrio', label: 'Punto de equilibrio' },
  { id: 'flujo', label: 'Flujo de caja' },
  { id: 'iva', label: 'IVA' }
]
const CLAVE = 'quadra.heroChart'

function Panel() {
  const { comprobantes, ejercicio } = useContable()
  const [activo, setActivo] = useState(() => {
    try { const g = localStorage.getItem(CLAVE); return TABS.some((t) => t.id === g) ? g : TABS[0].id } catch { return TABS[0].id }
  })
  const [hover, setHover] = useState(null)
  const s = useMemo(() => serieMensual(comprobantes.items, ejercicio), [comprobantes.items, ejercicio])
  const e = useMemo(() => equilibrio(s), [s])
  const egresos = s.costos.map((v, i) => v + s.gastos[i])
  const ult = s.efectivo.reduce((u, v, i) => (v ? i : u), -1)

  const elegir = (id) => {
    setActivo(id)
    setHover(null)
    try { localStorage.setItem(CLAVE, id) } catch { /* sin storage */ }
  }
  const onKeyDown = (ev) => {
    const i = TABS.findIndex((t) => t.id === activo)
    const n = ev.key === 'ArrowRight' ? (i + 1) % TABS.length : ev.key === 'ArrowLeft' ? (i - 1 + TABS.length) % TABS.length : null
    if (n === null) return
    ev.preventDefault()
    elegir(TABS[n].id)
    ev.currentTarget.querySelectorAll('[role="tab"]')[n]?.focus()
  }

  const G = {
    resultado: {
      vacio: !s.ventas.some(Boolean) && !egresos.some(Boolean),
      cifras: [['a', 'Ventas', suma(s.ventas)], ['b', 'Costos y gastos', suma(egresos)], ['', 'Resultado', suma(s.ventas) + suma(s.otros) - suma(egresos)]],
      filas: (i) => [['Ventas', s.ventas[i]], ['Costos y gastos', egresos[i]]],
      plot: (p) => <BarrasDobles a={s.ventas} b={egresos} {...p} />
    },
    equilibrio: {
      vacio: !(e.ventas > 0),
      cifras: [['a', 'Ventas', e.ventas], ['b', 'Costos totales', e.variables + e.fijos], ['', 'Equilibrio', e.punto]],
      filas: () => [],
      plot: () => <Equilibrio e={e} />
    },
    flujo: {
      vacio: !s.efectivo.some(Boolean),
      cifras: [['a', 'Entradas netas', suma(s.efectivo.filter((v) => v > 0))], ['neg', 'Salidas netas', suma(s.efectivo.filter((v) => v < 0))], ['c', 'Saldo del ejercicio', suma(s.efectivo)]],
      filas: (i) => [['Neto del mes', s.efectivo[i]], ['Saldo acumulado', suma(s.efectivo.slice(0, i + 1))]],
      plot: (p) => <Caja neto={s.efectivo} ult={ult} {...p} />
    },
    iva: {
      vacio: !s.debito.some(Boolean) && !s.credito.some(Boolean),
      cifras: [['a', 'Débito', suma(s.debito)], ['b', 'Crédito', suma(s.credito)], ['', suma(s.debito) >= suma(s.credito) ? 'A pagar' : 'A favor', Math.abs(suma(s.debito) - suma(s.credito))]],
      filas: (i) => [['Débito', s.debito[i]], ['Crédito', s.credito[i]]],
      plot: (p) => <BarrasDobles a={s.debito} b={s.credito} {...p} />
    }
  }[activo]
  const titulo = TABS.find((t) => t.id === activo).label
  const cargando = comprobantes.status === 'loading' && !comprobantes.items.length

  return (
    <figure className="q-hero__figure q-tablero">
      <div className="q-chart-tabs" role="tablist" aria-label="Gráfico del panel de inicio" onKeyDown={onKeyDown}>
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={t.id === activo} aria-controls="q-hero-chart" tabIndex={t.id === activo ? 0 : -1}
            className={`q-chart-tabs__tab ${t.id === activo ? 'is-active' : ''}`} onClick={() => elegir(t.id)}>{t.label}</button>
        ))}
      </div>
      <dl className="q-tablero__cifras">
        {G.cifras.map(([c, t, v]) => (
          <div key={t}><dt>{c && <i className={`q-clave q-clave--${c}`} aria-hidden="true" />}{t}</dt><dd title={v == null ? undefined : `₲ ${gs(v)}`}>{G.vacio || v == null ? '—' : `₲ ${abrev(v)}`}</dd></div>
        ))}
      </dl>
      <div className="q-tablero__lienzo" id="q-hero-chart" onMouseLeave={() => setHover(null)}>
        {cargando || G.vacio ? (
          <p className="q-tablero__vacio">{cargando ? 'Cargando…' : `Sin datos en ${ejercicio}. Cargá ventas y compras y el gráfico se arma solo.`}</p>
        ) : (
          <svg key={activo} viewBox={`0 0 ${W} ${H}`} className="q-plot" role="group" aria-label={`${titulo}, ejercicio ${ejercicio}`}>
            {G.plot({ hover, setHover, filas: G.filas })}
          </svg>
        )}
        {hover != null && !G.vacio && G.filas(hover).length > 0 && (
          <div className="q-tablero__tip" style={{ left: `${(xMes(hover) / W) * 100}%` }} data-lado={hover > 8 ? 'izq' : hover < 3 ? 'der' : 'centro'}>
            <strong>{MESES[hover]}</strong>
            {G.filas(hover).map(([t, v]) => <span key={t}>{t}<b>₲ {gs(v)}</b></span>)}
          </div>
        )}
      </div>
    </figure>
  )
}

export default function HeroCharts({ contribuyente }) {
  return (
    <ContableProvider key={`${contribuyente.clienteId}-${contribuyente.ejercicio}`} contribuyente={contribuyente} conResumen={false}>
      <Panel />
    </ContableProvider>
  )
}
