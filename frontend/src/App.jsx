import React, { useState, useEffect } from 'react'
import Dashboard from './components/Dashboard'
import Login from './components/Login'
import Register from './components/Register'
import ForgotPassword from './components/ForgotPassword'
import ResetPassword from './components/ResetPassword'
import leccionScheduler from './services/leccionScheduler'
import { authService } from './services/authService'
import { supabase } from './services/supabaseClient'
import './App.css'

function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authPage, setAuthPage] = useState('login') // 'login', 'register', 'forgot-password', 'reset-password'
  const [resetToken, setResetToken] = useState(null)

  useEffect(() => {
    // Obtener usuario del localStorage o verificar token
    const token = localStorage.getItem('quaedra_token')
    const storedUser = localStorage.getItem('quaedra_user')

    // Enlace de recuperación de contraseña de Supabase:
    // llega a /reset-password con #access_token=...&type=recovery (o ?code=...).
    // supabase-js crea la sesión sola; aquí sólo mostramos la pantalla correcta.
    const params = new URLSearchParams(window.location.search)
    const hash = new URLSearchParams(window.location.hash.slice(1))
    const resetTokenFromUrl =
      window.location.pathname === '/reset-password' ||
      hash.get('type') === 'recovery' ||
      params.get('type') === 'recovery'
        ? 'recovery'
        : null
    if (resetTokenFromUrl) {
      setResetToken(resetTokenFromUrl)
      setAuthPage('reset-password')
    }

    const { data: authListener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setResetToken('recovery')
        setAuthPage('reset-password')
      }
    })

    if (token && storedUser && !resetTokenFromUrl) {
      setUser(JSON.parse(storedUser))
      // Refresca el perfil (plan incluido) por si cambió desde otra sesión o desde el panel
      authService.getProfile()
        .then((p) => {
          localStorage.setItem('quaedra_user', JSON.stringify(p))
          setUser(p)
        })
        .catch(() => {})
      // Iniciar el scheduler de lecciones cuando el usuario está autenticado
      leccionScheduler.start()
    }
    setLoading(false)

    // Limpiar el scheduler cuando se desmonta el componente
    return () => {
      leccionScheduler.stop()
      authListener?.subscription?.unsubscribe()
    }
  }, [])

  const handleLogin = (userData) => {
    setUser(authService.getUser() || userData)
    setAuthPage('login')
    leccionScheduler.start()
  }

  const handleRegister = (userData) => {
    setUser(authService.getUser() || userData)
    setAuthPage('login')
    leccionScheduler.start()
  }

  const handleLogout = () => {
    localStorage.removeItem('quaedra_token')
    localStorage.removeItem('quaedra_user')
    setUser(null)
    setAuthPage('login')
    leccionScheduler.stop()
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh' }}>
        <div style={{ textAlign: 'center' }}>
          <h1 style={{ color: '#1B2A4A', marginBottom: '20px' }}>QUADRA</h1>
          <div style={{ fontSize: '24px' }}>Cargando...</div>
        </div>
      </div>
    )
  }

  // funcionario de un estudio que ya no tiene un plan con equipo (o fue suspendido)
  if (user?.estudio && !user.estudio.vigente) {
    const salir = async () => { await authService.logout(); handleLogout() }
    return (
      <div className="q-bloqueo">
        <div className="q-bloqueo__card" role="alert">
          <h1>QUADRA</h1>
          <h2>Tu usuario no está habilitado</h2>
          <p>
            {user.estudio.activo
              ? `El plan de ${user.estudio.estudio_nombre} no incluye usuarios para el equipo en este momento.`
              : `Tu usuario de ${user.estudio.estudio_nombre} está suspendido.`}{' '}
            Consultá con {user.estudio.owner_nombre}, que administra el estudio.
          </p>
          <button type="button" onClick={salir}>Cerrar sesión</button>
        </div>
      </div>
    )
  }

  if (user) {
    return <Dashboard user={user} onLogout={handleLogout} onUserUpdate={setUser} />
  }

  return (
    <>
      {authPage === 'login' && (
        <Login
          onLogin={handleLogin}
          onSwitchToRegister={() => setAuthPage('register')}
          onSwitchToForgotPassword={() => setAuthPage('forgot-password')}
        />
      )}
      {authPage === 'register' && (
        <Register
          onRegister={handleRegister}
          onSwitchToLogin={() => setAuthPage('login')}
        />
      )}
      {authPage === 'forgot-password' && (
        <ForgotPassword onBackToLogin={() => setAuthPage('login')} />
      )}
      {authPage === 'reset-password' && resetToken && (
        <ResetPassword
          token={resetToken}
          onBackToLogin={() => {
            window.history.replaceState(null, '', '/')
            setResetToken(null)
            setAuthPage('login')
          }}
        />
      )}
    </>
  )
}

export default App
