import React from 'react'

/**
 * Si una hoja falla al dibujarse, muestra un aviso con la opción de reintentar
 * en lugar de dejar la pantalla en blanco. Lo guardado en la nube no se toca.
 * `compacto`: dentro de una hoja (deja visible el menú); sin él, ocupa la pantalla.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    console.error('Quadra: error al mostrar la hoja', error, info?.componentStack)
  }

  componentDidUpdate(prev) {
    // al cambiar de hoja o de contribuyente se vuelve a intentar
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null })
  }

  render() {
    if (!this.state.error) return this.props.children
    const compacto = this.props.compacto
    return (
      <div
        role="alert"
        style={{
          display: 'grid',
          placeItems: 'center',
          minHeight: compacto ? 280 : '100vh',
          padding: 24,
          fontFamily: 'inherit'
        }}
      >
        <div style={{ maxWidth: 440, textAlign: 'center', lineHeight: 1.5 }}>
          <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>Esta hoja no se pudo mostrar</h2>
          <p style={{ margin: '0 0 20px', opacity: 0.75 }}>
            Lo que ya estaba guardado en la nube no se perdió. Probá de nuevo; si vuelve a pasar,
            recargá la página.
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <button type="button" className="q-btn q-btn--line" onClick={() => this.setState({ error: null })}>
              Reintentar
            </button>
            <button type="button" className="q-btn q-btn--primary" onClick={() => window.location.reload()}>
              Recargar la página
            </button>
          </div>
        </div>
      </div>
    )
  }
}
