import { useId, useState } from 'react'
import { withHttpScheme } from '../format.js'

const MAX_PAGE_URLS = 20

export default function ScanForm({
  url,
  onUrlChange,
  pageUrls,
  onPageUrlsChange,
  mode,
  onModeChange,
  onSubmit,
  busy,
  disabled,
  statusId,
  invalid,
}) {
  const isSite = mode === 'site'
  const draftId = useId()
  const [draft, setDraft] = useState('')

  function addFromText(raw) {
    const parts = String(raw || '')
      .split(/[\n,]+/)
      .map((part) => withHttpScheme(part.trim()))
      .filter(Boolean)
    if (!parts.length) return
    const next = [...pageUrls]
    for (const part of parts) {
      if (next.includes(part)) continue
      if (next.length >= MAX_PAGE_URLS) break
      next.push(part)
    }
    onPageUrlsChange(next)
    setDraft('')
  }

  function removeUrl(target) {
    onPageUrlsChange(pageUrls.filter((item) => item !== target))
  }

  function onDraftKeyDown(event) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault()
      addFromText(draft.replace(/,$/, ''))
      return
    }
    if (event.key === 'Backspace' && !draft && pageUrls.length) {
      onPageUrlsChange(pageUrls.slice(0, -1))
    }
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (!isSite && draft.trim()) {
      addFromText(draft)
      // Parent submit uses latest pageUrls from state; flush draft via callback path:
      const parts = String(draft || '')
        .split(/[\n,]+/)
        .map((part) => withHttpScheme(part.trim()))
        .filter(Boolean)
      const merged = [...pageUrls]
      for (const part of parts) {
        if (!merged.includes(part) && merged.length < MAX_PAGE_URLS) merged.push(part)
      }
      onPageUrlsChange(merged)
      onSubmit(event, { pageUrls: merged })
      setDraft('')
      return
    }
    onSubmit(event)
  }

  return (
    <form id="scan-form" className="panel scan-panel" onSubmit={handleSubmit} aria-describedby={statusId}>
      <fieldset className="scan-mode" disabled={disabled}>
        <legend>Scan type</legend>
        <label className="mode-option">
          <input
            type="radio"
            name="scan-mode"
            value="page"
            checked={mode === 'page'}
            onChange={() => onModeChange('page')}
          />
          <span>
            <strong>Page-Wise</strong>
            <em>Scan one or more URLs (comma-separated)</em>
          </span>
        </label>
        <label className="mode-option">
          <input
            type="radio"
            name="scan-mode"
            value="site"
            checked={mode === 'site'}
            onChange={() => onModeChange('site')}
          />
          <span>
            <strong>Full Website Scan</strong>
            <em>Discover internal pages, scan each, and combine reports</em>
          </span>
        </label>
      </fieldset>

      <div className="scan-row">
        <div className="field grow">
          {isSite ? (
            <>
              <label htmlFor="page-url">Website URL</label>
              <input
                id="page-url"
                name="url"
                type="text"
                inputMode="url"
                autoComplete="url"
                spellCheck="false"
                required
                placeholder="https://example.com"
                value={url}
                aria-invalid={invalid}
                onChange={(event) => onUrlChange(event.target.value)}
              />
            </>
          ) : (
            <>
              <label htmlFor={draftId}>Page URLs</label>
              <div className={`url-pills${invalid ? ' is-invalid' : ''}`} onClick={() => document.getElementById(draftId)?.focus()}>
                {pageUrls.map((item) => (
                  <span key={item} className="url-pill">
                    <span className="url-pill-text" title={item}>{shortUrl(item)}</span>
                    <button
                      type="button"
                      className="url-pill-remove"
                      aria-label={`Remove ${item}`}
                      disabled={disabled}
                      onClick={(event) => {
                        event.stopPropagation()
                        removeUrl(item)
                      }}
                    >
                      ×
                    </button>
                  </span>
                ))}
                <input
                  id={draftId}
                  className="url-pills-input"
                  type="text"
                  inputMode="url"
                  autoComplete="url"
                  spellCheck="false"
                  placeholder={pageUrls.length ? 'Add another URL' : 'https://example.com, https://example.com/about'}
                  value={draft}
                  aria-invalid={invalid}
                  disabled={disabled || pageUrls.length >= MAX_PAGE_URLS}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={onDraftKeyDown}
                  onBlur={() => {
                    if (draft.trim()) addFromText(draft)
                  }}
                />
              </div>
            </>
          )}
        </div>
        <button className="scan-button" type="submit" disabled={disabled || (!isSite && !pageUrls.length && !draft.trim())}>
          {busy ? 'Scanning…' : isSite ? 'Scan website' : 'Scan'}
        </button>
      </div>
      <p className="hint">
        {isSite
          ? 'Finds same-site pages from the sitemap and links, then audits each page. Public http/https only.'
          : 'Type a URL and press Enter or comma to add it as a pill. Up to 20 public http/https pages.'}
      </p>
    </form>
  )
}

function shortUrl(value) {
  try {
    const url = new URL(value)
    const path = `${url.pathname || '/'}${url.search || ''}`
    const compact = path === '/' ? url.host : `${url.host}${path}`
    return compact.length > 42 ? `${compact.slice(0, 39)}…` : compact
  } catch {
    return value.length > 42 ? `${value.slice(0, 39)}…` : value
  }
}
