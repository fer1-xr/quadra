import React, { useCallback, useEffect, useState } from 'react'
import Toast from './Toast'
import { EVENTO_DENEGADO } from '../services/permisos'

/**
 * Aviso cuando un funcionario intenta guardar algo que su usuario no permite
 * (los cambios se deshacen en useCloudCollection y la base los rechaza igual).
 */
function AvisoPermisos({ user }) {
  const [texto, setTexto] = useState(null)
  const admin = user?.estudio?.owner_nombre || 'el administrador del estudio'

  useEffect(() => {
    const mostrar = (e) => setTexto(`Tu usuario no tiene permiso para ${e.detail.texto}. El cambio no se guardó; consultá con ${admin}.`)
    window.addEventListener(EVENTO_DENEGADO, mostrar)
    return () => window.removeEventListener(EVENTO_DENEGADO, mostrar)
  }, [admin])

  const cerrar = useCallback(() => setTexto(null), [])
  if (!texto) return null
  return (
    <div role="alert">
      <Toast key={texto} message={texto} type="warning" duration={7000} onClose={cerrar} />
    </div>
  )
}

export default AvisoPermisos
