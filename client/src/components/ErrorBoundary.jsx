import { Component } from 'react'

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  render() {
    if (this.state.error) {
      return (
        <section className="empty-panel">
          <h2>Something went wrong</h2>
          <p>{this.state.error.message || 'The page failed to render.'}</p>
          <div className="empty-actions">
            <button type="button" className="scan-button" onClick={() => this.setState({ error: null })}>
              Try again
            </button>
          </div>
        </section>
      )
    }
    return this.props.children
  }
}
