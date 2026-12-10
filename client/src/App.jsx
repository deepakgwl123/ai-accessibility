import { useEffect, useId, useState } from 'react'
import { createScan, getHealth, getScan, listScans } from './api.js'
import ComplianceView from './components/ComplianceView.jsx'
import Dashboard from './components/Dashboard.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import HistoryView from './components/HistoryView.jsx'
import ReportsView from './components/ReportsView.jsx'
import ScanForm from './components/ScanForm.jsx'
import ScanResults from './components/ScanResults.jsx'
import SettingsView from './components/SettingsView.jsx'
import Sidebar from './components/Sidebar.jsx'
import TestingGuideView from './components/TestingGuideView.jsx'
import TopHeader from './components/TopHeader.jsx'
import { PAGE_META } from './nav.js'
import { statusMessage, withHttpScheme } from './format.js'

export default function App() {
  const statusId = useId()
  const [view, setView] = useState('dashboard')
  const [menuOpen, setMenuOpen] = useState(false)
  const [apiOk, setApiOk] = useState(null)
  const [url, setUrl] = useState('')
  const [pageUrls, setPageUrls] = useState([])
  const [scanMode, setScanMode] = useState('page')
  const [scan, setScan] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [pollNote, setPollNote] = useState('')
  const [recent, setRecent] = useState([])

  useEffect(() => {
    let cancelled = false
    getHealth()
      .then(() => {
        if (!cancelled) setApiOk(true)
      })
      .catch(() => {
        if (!cancelled) setApiOk(false)
      })
    listScans(50)
      .then((scans) => {
        if (!cancelled) setRecent(scans)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [])

  const scanId = scan?.id
  const status = scan?.status

  useEffect(() => {
    if (!scanId || (status !== 'queued' && status !== 'running')) return undefined
    let cancelled = false

    const tick = async () => {
      try {
        const next = await getScan(scanId)
        if (cancelled) return
        setPollNote('')
        setScan(next)
      } catch {
        if (!cancelled) setPollNote('Retrying the status check…')
      }
    }

    const timer = setInterval(tick, 2000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [scanId, status])

  useEffect(() => {
    document.title = scan?.status === 'done' && scan.title
      ? `${scan.title} · AI Accessibility Audit`
      : 'AI Accessibility Audit'
  }, [scan])

  useEffect(() => {
    if (status !== 'done' && status !== 'failed' && status !== 'queued') return undefined
    let cancelled = false
    listScans(50)
      .then((scans) => {
        if (!cancelled) setRecent(scans)
      })
      .catch(() => {})
    return () => {
      cancelled = true
    }
  }, [scanId, status])

  async function openScan(id, nextView = 'issues') {
    setFormError('')
    setPollNote('')
    try {
      const loaded = await getScan(id)
      setScan(loaded)
      setView(nextView)
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to load the scan.')
      setView('history')
    }
  }

  async function onSubmit(event, extras = {}) {
    event.preventDefault()
    setFormError('')
    setPollNote('')
    setSubmitting(true)
    try {
      let created
      if (scanMode === 'site') {
        const nextUrl = withHttpScheme(url)
        if (nextUrl !== url.trim()) setUrl(nextUrl)
        created = await createScan(nextUrl, { mode: 'site' })
      } else {
        const urls = (extras.pageUrls || pageUrls)
          .map((item) => withHttpScheme(String(item || '').trim()))
          .filter(Boolean)
        if (!urls.length) throw new Error('Add at least one page URL.')
        setPageUrls(urls)
        created = await createScan(urls[0], { mode: 'page', urls })
      }
      setScan(await getScan(created.id))
      setView('scanner')
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Unable to start the scan.')
    } finally {
      setSubmitting(false)
    }
  }

  const busy = submitting || status === 'queued' || status === 'running'
  const message = statusMessage({ apiOk, submitting, scan, formError, pollNote })
  const state = formError || status === 'failed' || (apiOk === false && !scan)
    ? 'failed'
    : busy
      ? 'busy'
      : status === 'done'
        ? 'done'
        : apiOk
          ? 'ready'
          : 'checking'
  const showScannerStatus = Boolean(
    formError || pollNote || submitting || apiOk === false || status === 'queued' || status === 'running' || status === 'failed',
  )

  const meta = PAGE_META[view] || PAGE_META.dashboard

  return (
    <div className="app-frame">
      <a className="skip" href="#main-content">Skip to content</a>
      <Sidebar
        active={view}
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        onNavigate={setView}
      />
      <div className="app-main">
        <TopHeader
          title={meta.title}
          subtitle={meta.subtitle}
          onMenu={() => setMenuOpen(true)}
        />
        <main id="main-content" className="content">
          <ErrorBoundary key={view}>
          {view === 'dashboard' ? (
            <Dashboard
              scans={recent}
              selectedId={scan?.id}
              onNavigate={setView}
              onOpenScan={(id) => openScan(id, 'issues')}
            />
          ) : null}

          {view === 'scanner' ? (
            <div className="stack-gap">
              <section className="dash-card scanner-card">
                <h2>Website Scanner</h2>
                <p className="card-note">
                  Choose Page-Wise for a single URL, or Full Website Scan to discover and audit internal pages.
                  Each page merges axe-core, Lighthouse, Pa11y, keyboard, and screen-reader checks.
                </p>
                <ScanForm
                  url={url}
                  onUrlChange={setUrl}
                  pageUrls={pageUrls}
                  onPageUrlsChange={setPageUrls}
                  mode={scanMode}
                  onModeChange={setScanMode}
                  onSubmit={onSubmit}
                  busy={busy}
                  disabled={busy || apiOk !== true}
                  statusId={showScannerStatus ? statusId : undefined}
                  invalid={Boolean(formError)}
                />
                {showScannerStatus ? (
                  <p id={statusId} className="status" role="status" data-state={state}>
                    <span className="dot" aria-hidden="true" />
                    {message}
                  </p>
                ) : null}
              </section>
              {scan ? <ScanResults scan={scan} /> : null}
            </div>
          ) : null}

          {view === 'history' ? (
            <HistoryView
              scans={recent}
              currentId={scan?.id}
              onOpen={(id) => openScan(id, 'issues')}
            />
          ) : null}

          {view === 'issues' ? (
            scan ? (
              <ScanResults scan={scan} />
            ) : (
              <EmptyScanPrompt onScanner={() => setView('scanner')} onHistory={() => setView('history')} />
            )
          ) : null}

          {view === 'testing-guide' ? <TestingGuideView /> : null}
          {view === 'compliance' ? <ComplianceView scans={recent} /> : null}
          {view === 'downloads' ? (
            <ReportsView scans={recent} onOpen={(id) => openScan(id, 'issues')} />
          ) : null}
          {view === 'settings' ? <SettingsView apiOk={apiOk} /> : null}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  )
}

function EmptyScanPrompt({ onScanner, onHistory }) {
  return (
    <section className="empty-panel">
      <h2>No scan selected</h2>
      <p>Open a finished audit from history, or start a new website scan.</p>
      <div className="empty-actions">
        <button type="button" className="scan-button" onClick={onScanner}>Start New Scan</button>
        <button type="button" className="ghost-button" onClick={onHistory}>Open History</button>
      </div>
    </section>
  )
}

