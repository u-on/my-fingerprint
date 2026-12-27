import React from 'react'
import i18n from '@/locales'

interface Props {
  children: React.ReactNode
}

interface State {
  hasError: boolean
}

export default class ErrorBoundary extends React.Component<Props, State> {
  state: State = { hasError: false }

  static getDerivedStateFromError(): State {
    return { hasError: true }
  }

  componentDidCatch(error: unknown) {
    console.error('[ErrorBoundary]', error)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 16, textAlign: 'center' }}>
          <p>{i18n.t('label.error-boundary.title')}</p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <button onClick={() => this.setState({ hasError: false })}>{i18n.t('g.retry')}</button>
            <button onClick={() => window.location.reload()}>{i18n.t('g.reload')}</button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}
