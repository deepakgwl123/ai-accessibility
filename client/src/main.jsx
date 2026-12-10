import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import SharedReportView from './components/SharedReportView.jsx'
import './App.css'

const shareMatch = window.location.pathname.match(/^\/share\/([A-Za-z0-9_-]+)$/)

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {shareMatch ? <SharedReportView token={shareMatch[1]} /> : <App />}
  </StrictMode>,
)
