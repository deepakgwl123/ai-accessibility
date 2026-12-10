import { useEffect, useState } from 'react'
import { getSharedScan } from '../api.js'
import ScanResults from './ScanResults.jsx'

export default function SharedReportView({ token }) {
  const [scan, setScan] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    getSharedScan(token)
      .then((data) => {
        if (!cancelled) setScan(data)
      })
      .catch((err) => {
        if (!cancelled) {
          setScan(null)
          setError(err instanceof Error ? err.message : 'Unable to load the shared report.')
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [token])

  return (
    <div className="share-shell">
      <header className="share-header">
        <div>
          <p className="share-kicker">Shared accessibility report</p>
          <h1>AI Accessibility Audit</h1>
        </div>
        <p className="share-note">Read-only view shared with you. Download Excel if you need a copy.</p>
      </header>

      {loading ? <p className="empty-panel">Loading shared report…</p> : null}
      {error ? (
        <section className="dash-card results error-panel" aria-labelledby="share-failed">
          <h2 id="share-failed">Report unavailable</h2>
          <p className="error-copy">{error}</p>
        </section>
      ) : null}
      {!loading && !error && scan ? (
        <ScanResults scan={scan} shareMode shareToken={token} />
      ) : null}
    </div>
  )
}
