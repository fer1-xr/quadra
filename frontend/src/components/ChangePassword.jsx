import React, { useState } from 'react'
import { Modal, ModalContent, ModalHeader, ModalBody, ModalFooter, Button, Input, Spinner } from '@heroui/react'
import { Lock, Eye, EyeOff } from 'lucide-react'
import { supabase } from '../services/supabaseClient'
import { PASSWORD_RULES, validarContrasena } from '../services/passwordPolicy'

function ChangePassword({ onClose, onSuccess }) {
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    if (!currentPassword || !newPassword || !confirmPassword) {
      setError('Todos los campos son requeridos')
      return
    }

    if (newPassword !== confirmPassword) {
      setError('Las contraseñas no coinciden')
      return
    }

    const { data: { user: actual } } = await supabase.auth.getUser()
    const errorClave = validarContrasena(newPassword, actual?.email)
    if (errorClave) {
      setError(errorClave)
      return
    }

    setLoading(true)
    try {
      // Confirmar la contraseña actual antes de cambiarla
      const { data: { user } } = await supabase.auth.getUser()
      if (!user?.email) throw new Error('Tu sesión expiró. Vuelve a iniciar sesión.')
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: user.email, password: currentPassword })
      if (signInError) throw new Error('La contraseña actual no es correcta')
      if (currentPassword === newPassword) throw new Error('La nueva contraseña no puede ser igual a la actual')

      const { error: updateError } = await supabase.auth.updateUser({ password: newPassword })
      if (updateError) throw new Error(updateError.message)
      await supabase.auth.signOut({ scope: 'others' }).catch(() => {})

      const { data: { session } } = await supabase.auth.getSession()
      if (session?.access_token) localStorage.setItem('quaedra_token', session.access_token)
      setSuccess('Contraseña cambiada correctamente')
      setTimeout(() => {
        onSuccess()
        onClose()
      }, 1500)
    } catch (err) {
      setError(err.message || 'Error al cambiar la contraseña')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      background: 'rgba(0,0,0,0.5)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 2000
    }}>
      <div style={{
        background: 'white',
        borderRadius: '8px',
        padding: '30px',
        maxWidth: '400px',
        width: '90%',
        boxShadow: '0 10px 40px rgba(0,0,0,0.2)'
      }}>
        <h2 style={{ color: 'var(--primary)', marginBottom: '20px' }}>Cambiar contraseña</h2>

        {error && <div className="error-message">{error}</div>}
        {success && <div style={{ background: '#dcfce7', color: '#16a34a', padding: '12px', borderRadius: '4px', marginBottom: '15px', borderLeft: '4px solid #16a34a' }}>{success}</div>}

        <form onSubmit={handleSubmit}>
          <div style={{ marginBottom: '15px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', color: 'var(--primary)' }}>
              Contraseña actual
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              style={{
                width: '100%',
                padding: '10px',
                border: '1px solid #ddd',
                borderRadius: '4px',
                fontSize: '14px',
                boxSizing: 'border-box'
              }}
            />
          </div>

          <div style={{ marginBottom: '15px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', color: 'var(--primary)' }}>
              Nueva contraseña
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              style={{
                width: '100%',
                padding: '10px',
                border: '1px solid #ddd',
                borderRadius: '4px',
                fontSize: '14px',
                boxSizing: 'border-box'
              }}
            />
            <ul style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 12px', margin: '6px 0 0', padding: 0, listStyle: 'none', fontSize: '12px' }}>
              {PASSWORD_RULES.map((r) => {
                const ok = r.test(newPassword)
                return (
                  <li key={r.label} style={{ color: ok ? '#15803d' : '#6b7280' }}>
                    {ok ? '✓' : '·'} {r.label}
                  </li>
                )
              })}
            </ul>
          </div>

          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold', color: 'var(--primary)' }}>
              Confirmar contraseña
            </label>
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              style={{
                width: '100%',
                padding: '10px',
                border: '1px solid #ddd',
                borderRadius: '4px',
                fontSize: '14px',
                boxSizing: 'border-box'
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary"
              style={{ flex: 1 }}
            >
              {loading ? 'Guardando...' : 'Cambiar contraseña'}
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{
                flex: 1,
                padding: '10px 20px',
                background: '#ddd',
                border: 'none',
                borderRadius: '4px',
                cursor: 'pointer',
                fontWeight: '600'
              }}
            >
              Cancelar
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default ChangePassword
