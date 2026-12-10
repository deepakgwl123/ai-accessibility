import { useEffect, useState } from 'react'
import { getShareBaseUrl, setShareBaseUrl } from '../shareBase.js'

export default function SettingsView({ apiOk }) {
  const [shareBase, setShareBase] = useState('')
  const [savedNote, setSavedNote] = useState('')

  useEffect(() => {
    setShareBase(getShareBaseUrl())
  }, [])

  function onSaveShareBase(event) {
    event.preventDefault()
    const next = setShareBaseUrl(shareBase)
    setShareBase(next)
    setSavedNote(
      next
        ? 'Public App URL saved. New Share Report links will use this base.'
        : 'Public App URL cleared. Share links will fall back to the current browser origin.',
    )
  }

  return (
    <div className="panel-grid">
      <article className="dash-card">
        <h2>Scanner</h2>
        <ul className="plain-list">
          <li>API: {apiOk === true ? 'Connected' : apiOk === false ? 'Unavailable' : 'Checking…'}</li>
          <li>Default port: 4010</li>
          <li>Engines: axe-core, Lighthouse, Pa11y, page checks, keyboard checks</li>
          <li>Local fixtures: set <code>SCAN_ALLOW_PRIVATE=1</code></li>
        </ul>
      </article>
      <article className="dash-card">
        <h2>Reports</h2>
        <ul className="plain-list">
          <li>Excel: Audit Summary, page sheets, Summary post fixes</li>
          <li>Branding: Galaxy Weblinks header styling</li>
        </ul>
      </article>
      <article className="dash-card">
        <h2>Report sharing</h2>
        <p className="card-note">
          <code>localhost</code> links only work on your PC. For clients, set a public base URL
          (LAN IP, deployed domain, or tunnel such as Cloudflare/ngrok).
        </p>
        <form className="share-base-form" onSubmit={onSaveShareBase}>
          <label htmlFor="share-base-url">Public App URL</label>
          <input
            id="share-base-url"
            type="url"
            inputMode="url"
            placeholder="https://your-public-host.example"
            value={shareBase}
            onChange={(event) => setShareBase(event.target.value)}
          />
          <p className="field-hint">
            Example LAN: <code>http://192.168.1.10:5173</code> (same Wi‑Fi only).
            For internet clients use a tunnel/public domain.
          </p>
          <button type="submit" className="scan-button">Save public URL</button>
          {savedNote ? <p className="save-report-note">{savedNote}</p> : null}
        </form>
      </article>
    </div>
  )
}
