import React from 'react'
import { useCloudCollection } from '../services/useCloudCollection'
import { timbradosPorVencer, fechaCorta, TIPOS_TIMBRADO } from '../services/contabilidad'

/**
 * Aviso de Inicio: timbrados que vencen dentro de los próximos 30 días.
 * Con contribuyente, los suyos; sin contribuyente, los de toda la cartera.
 */
export default function TimbradosPorVencer({ contribuyente, onAbrir }) {
  const [timbrados] = useCloudCollection('timbrado', 'quadra_ct_timbrados')
  const [clientes] = useCloudCollection('cliente', 'quadra_clientes')
  const nombre = (id) => clientes.find((c) => String(c.id) === String(id))?.razonSocial
  const lista = timbradosPorVencer(timbrados)
    .filter((t) => (contribuyente ? String(t.clienteId) === String(contribuyente.clienteId) : nombre(t.clienteId)))
  if (!lista.length) return null

  return (
    <section className="q-timbrados" aria-label="Timbrados por vencer">
      {lista.map((t) => (
        <button key={t.id} type="button" className="q-timbrados__card" onClick={() => onAbrir(t)}>
          <strong>Timbrado {t.numero}</strong>
          <span>{[!contribuyente && nombre(t.clienteId), TIPOS_TIMBRADO.find((x) => x.id === t.tipo)?.label, `${t.establecimiento}-${t.punto}`].filter(Boolean).join(' · ')}</span>
          <span className="q-timbrados__fecha">Vence el <b>{fechaCorta(t.fin)}</b> · {t.faltan === 0 ? 'hoy' : t.faltan === 1 ? 'mañana' : `en ${t.faltan} días`}</span>
        </button>
      ))}
    </section>
  )
}
