import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { EVENTO_BORRADO, TIPOS_REGISTRO, deshacerBorrado } from '../services/papelera'
import '../styles/Papelera.css'

const DURACION = 8000

/**
 * Aviso que aparece después de cada borrado guardado en la nube, con «Deshacer».
 * Lo borrado ya está en la papelera (trigger de la base); deshacer lo restaura.
 */
function AvisoBorrado({ onVerPapelera }) {
  const [aviso, setAviso] = useState(null) // { kind, ids, estado: 'listo' | 'deshaciendo' | 'hecho' | 'error', texto }
  const timer = useRef(null)

  const cerrar = useCallback(() => { clearTimeout(timer.current); setAviso(null) }, [])
  const programar = useCallback((ms) => {
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setAviso(null), ms)
  }, [])

  useEffect(() => {
    const alBorrar = (e) => {
      const { kind, ids } = e.detail
      setAviso((prev) => {
        // varios borrados seguidos del mismo tipo se juntan en un solo aviso
        if (prev && prev.estado === 'listo' && prev.kind === kind) return { ...prev, ids: [...prev.ids, ...ids] }
        return { kind, ids, estado: 'listo' }
      })
      programar(DURACION)
    }
    window.addEventListener(EVENTO_BORRADO, alBorrar)
    return () => { window.removeEventListener(EVENTO_BORRADO, alBorrar); clearTimeout(timer.current) }
  }, [programar])

  const deshacer = async () => {
    if (!aviso) return
    clearTimeout(timer.current)
    setAviso({ ...aviso, estado: 'deshaciendo' })
    try {
      const n = await deshacerBorrado(aviso.kind, aviso.ids)
      setAviso({ ...aviso, estado: 'hecho', texto: n === 1 ? 'Registro restaurado.' : `${n} registros restaurados.` })
      programar(3500)
    } catch (err) {
      setAviso({ ...aviso, estado: 'error', texto: err.message })
      programar(DURACION)
    }
  }

  if (!aviso) return null
  const n = aviso.ids.length
  const tipo = (TIPOS_REGISTRO[aviso.kind] || 'Registro').toLowerCase()
  const texto = aviso.texto || (n === 1 ? `Se eliminó 1 ${tipo}.` : `Se eliminaron ${n} registros (${tipo}).`)

  return (
    <div className={`q-undo is-${aviso.estado}`} role="status" aria-live="polite">
      <Trash2 size={16} aria-hidden="true" />
      <span className="q-undo__text">{texto}</span>
      {(aviso.estado === 'listo' || aviso.estado === 'deshaciendo') && (
        <button type="button" className="q-undo__btn" onClick={deshacer} disabled={aviso.estado === 'deshaciendo'}>
          {aviso.estado === 'deshaciendo' ? 'Restaurando…' : 'Deshacer'}
        </button>
      )}
      {onVerPapelera && aviso.estado !== 'hecho' && (
        <button type="button" className="q-undo__link" onClick={() => { cerrar(); onVerPapelera() }}>Papelera</button>
      )}
      <button type="button" className="q-undo__close" onClick={cerrar} aria-label="Cerrar aviso">×</button>
    </div>
  )
}

export default AvisoBorrado
