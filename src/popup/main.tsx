import React, { useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import Application from './App'
import ErrorBoundary from './components/ErrorBoundary'
import './index.css'
import '@/locales'
import { App, ConfigProvider } from 'antd'
import { usePrefsStore } from './stores/prefs'

function MainApp() {
  const prefs = usePrefsStore()

  useEffect(() => {
    prefs.initLanguage()
  }, [])

  return <ErrorBoundary>
    <ConfigProvider theme={prefs.getThemeConfig()} direction={prefs.language === 'ar-EG' ? 'rtl' : 'ltr'}>
      <App>
        <Application />
      </App>
    </ConfigProvider>
  </ErrorBoundary>
}

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <MainApp />
  </React.StrictMode>,
)
