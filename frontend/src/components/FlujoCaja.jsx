import React, { useState } from 'react'
import PageHead from './PageHead'
import { MoneyInput, IntInput, SetChoice, fmtGs } from './MathInputs'
import GuardarEnNube from './GuardarEnNube'
import { FILAS_FLUJO, ESCENARIOS, flujoVacio, flujoDesde, proyectarFlujo, mesMas } from '../services/flujoCaja'
import '../styles/FlujoCaja.css'

const mesActual = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

/** Flujo de caja proyectado: hasta 12 meses, con cobranza en partes, saldo mínimo y tres escenarios. */
export default function FlujoCaja({ restaurar = null }) {
  const [f, setF] = useState(() => (restaurar ? flujoDesde(restaurar, mesActual()) : flujoVacio(mesActual())))
  const [escenario, setEscenario] = useState('base')
  const set = (k) => (v) => setF((x) => ({ ...x, [k]: v }))
  const celda = (id, i, v) => setF((x) => ({ ...x, filas: { ...x.filas, [id]: x.filas[id].map((a, j) => (j === i ? v : a)) } }))
  const repetir = (id) => setF((x) => ({ ...x, filas: { ...x.filas, [id]: x.filas[id].map(() => x.filas[id][0]) } }))

  const r = proyectarFlujo(f, escenario)
  const meses = r.filas
  const cobranza = Number(f.contado) + Number(f.mes1) + Number(f.mes2)
  const calculadas = (id, label, campo, extra = '') => (
    <tr className={`fc-calc ${extra}`} key={id}>
      <th scope="row">{label}</th>
      {meses.map((m) => <td key={m.mes} className={campo(m) < 0 ? 'is-neg' : ''}>{fmtGs(campo(m))}</td>)}
    </tr>
  )
  const editable = (x) => (
    <tr key={x.id}>
      <th scope="row">
        {x.label}
        {f.meses > 1 && f.filas[x.id][0] > 0 && <button type="button" className="fc-repetir" onClick={() => repetir(x.id)}>repetir</button>}
      </th>
      {meses.map((m, i) => (
        <td key={m.mes}><MoneyInput id={`fc-${x.id}-${i}`} value={f.filas[x.id][i]} onChange={(v) => celda(x.id, i, v)} aria-label={`${x.label}, ${m.rotulo}`} /></td>
      ))}
    </tr>
  )
  const de = (grupo) => FILAS_FLUJO.filter((x) => x.grupo === grupo).map(editable)

  return (
    <div className="q-sheet">
      <PageHead
        title="Flujo de Caja"
        lede="Proyectá mes a mes lo que entra y lo que sale, con la cobranza en partes, un saldo mínimo y tres escenarios de ventas."
        equation={[{ v: 'S', sub: 'final' }, { op: '=' }, { v: 'S', sub: '0' }, { op: '+' }, { v: 'I' }, { op: '−' }, { v: 'E' }]}
        caption="saldo inicial, ingresos y egresos"
      />
      <section className="q-panel fc">
        <div className="fc-datos">
          <label><span>Primer mes</span><input className="qm-in" type="month" value={f.inicio} onChange={(e) => e.target.value && set('inicio')(e.target.value)} /></label>
          <label><span>Cantidad de meses</span><IntInput id="fc-meses" value={f.meses} min={1} max={12} onChange={(v) => set('meses')(Math.min(Math.max(v || 1, 1), 12))} /></label>
          <label><span>Saldo inicial</span><MoneyInput id="fc-saldo" value={f.saldoInicial} onChange={set('saldoInicial')} /></label>
          <label><span>Saldo mínimo deseado</span><MoneyInput id="fc-min" value={f.minimo} onChange={set('minimo')} /></label>
          <label><span>Cobro al contado, %</span><IntInput id="fc-c0" value={f.contado} max={100} onChange={set('contado')} /></label>
          <label><span>Cobro al mes, %</span><IntInput id="fc-c1" value={f.mes1} max={100} onChange={set('mes1')} /></label>
          <label><span>Cobro a los dos meses, %</span><IntInput id="fc-c2" value={f.mes2} max={100} onChange={set('mes2')} /></label>
          <label><span>Egresos variables, % de ventas</span><IntInput id="fc-var" value={f.variable} max={100} onChange={set('variable')} /></label>
          <label><span>Ventas del mes anterior</span><MoneyInput id="fc-v1" value={f.ventasMes1} onChange={set('ventasMes1')} /></label>
          <label><span>Ventas de hace dos meses</span><MoneyInput id="fc-v2" value={f.ventasMes2} onChange={set('ventasMes2')} /></label>
          <label><span>Variación de ventas, ± %</span><IntInput id="fc-esc" value={f.variacion} max={100} onChange={set('variacion')} /></label>
        </div>
        {cobranza !== 100 && <p className="qm-warn">La cobranza suma {cobranza} %: {cobranza < 100 ? `el ${100 - cobranza} % de las ventas queda como incobrable` : 'se cobraría más de lo vendido'}.</p>}

        <SetChoice name="fc-escenario" label="Escenario" value={escenario} options={ESCENARIOS.map((e) => ({ value: e.id, label: e.label }))} onChange={setEscenario} />

        <div className="fc-tabla-wrap">
          <table className="fc-tabla">
            <thead><tr><th scope="col">Guaraníes</th>{meses.map((m) => <th scope="col" key={m.mes}>{m.rotulo}</th>)}</tr></thead>
            <tbody>
              {calculadas('inicial', 'Saldo inicial', (m) => m.inicial)}
              {de('ventas')}
              {escenario !== 'base' && calculadas('ventas-esc', `Ventas, escenario ${escenario}`, (m) => m.ventas)}
              {calculadas('cobranzas', 'Cobranza de ventas', (m) => m.cobranzas)}
              {de('ingreso')}
              {calculadas('ingresos', 'Total de ingresos', (m) => m.ingresos, 'is-total')}
              {calculadas('variables', 'Egresos variables', (m) => m.variables)}
              {de('egreso')}
              {calculadas('egresos', 'Total de egresos', (m) => m.egresos, 'is-total')}
              {calculadas('neto', 'Flujo neto', (m) => m.neto)}
              {calculadas('saldo', 'Saldo final', (m) => m.saldo, 'is-total')}
              {f.minimo > 0 && calculadas('falta', 'Falta para el mínimo', (m) => m.falta)}
            </tbody>
          </table>
        </div>

        <dl className="q-dl fc-resumen">
          {ESCENARIOS.map((e) => {
            const p = proyectarFlujo(f, e.id)
            return <div key={e.id}><dt>Saldo final, {e.label.toLowerCase()}</dt><dd className="q-mono">₲ {fmtGs(p.saldoFinal)}</dd></div>
          })}
          <div><dt>Mes más ajustado</dt><dd className="q-mono">{r.peor.rotulo} · ₲ {fmtGs(r.peor.saldo)}</dd></div>
          <div><dt>Queda por cobrar</dt><dd className="q-mono">₲ {fmtGs(r.porCobrar)}</dd></div>
        </dl>
        {r.mayorFalta > 0 && <p className="qm-warn">En el escenario {escenario} faltan hasta ₲ {fmtGs(r.mayorFalta)} para {f.minimo > 0 ? 'sostener el saldo mínimo' : 'no quedar en negativo'}.</p>}

        <GuardarEnNube
          modulo="flujo"
          titulo={`Flujo de Caja · ${mesMas(f.inicio, 0).rotulo}${f.meses > 1 ? ` a ${mesMas(f.inicio, f.meses - 1).rotulo}` : ''}`}
          resumen={{ 'Flujo neto': r.saldoFinal - f.saldoInicial, 'Saldo final': r.saldoFinal }}
          datos={f}
        />
      </section>
    </div>
  )
}
