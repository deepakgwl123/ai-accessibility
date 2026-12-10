import { useEffect, useMemo, useState } from 'react'
import {
  createShareLink,
  getRelatedScans,
  listReportSnapshots,
  saveReportSnapshot,
  sharedReportUrl,
  snapshotReportUrl,
} from '../api.js'
import {
  countByCategory,
  countBySeverity,
  engineFailures,
  engineSummary,
  formatDuration,
  formatWhen,
  scoreBand,
} from '../format.js'
import { buildShareUrl, isLocalShareUrl } from '../shareBase.js'
import FixPanel, { highlightAdditions } from './FixPanel.jsx'
import ScanProgress from './ScanProgress.jsx'
import ScoreCompareModal from './ScoreCompareModal.jsx'

const LEVELS = ['Critical', 'Serious', 'Moderate', 'Minor']

const FRIENDLY_NAMES = {
  'image-alt': 'Missing Alt Text on Images',
  'input-image-alt': 'Missing Alt Text on Image Inputs',
  'area-alt': 'Missing Alt Text on Image Map Areas',
  'button-name': 'Empty Buttons',
  'link-name': 'Empty or Unnamed Links',
  label: 'Missing Form Labels',
  'heading-order': 'Skipped Heading Levels',
  'empty-heading': 'Empty Headings',
  'page-has-heading-one': 'Missing Page Heading (h1)',
  'color-contrast': 'Insufficient Text Contrast (Normal + Large)',
  'html-has-lang': 'Missing Language Attribute',
  'duplicate-id': 'Duplicate IDs',
  'duplicate-id-active': 'Duplicate IDs on Active Elements',
  'aria-allowed-attr': 'Invalid ARIA Attributes',
  'aria-roles': 'Invalid ARIA Roles',
  'aria-required-attr': 'Missing Required ARIA Attributes',
  'aria-labelledby': 'Broken aria-labelledby References',
  'aria-input-field-name': 'ARIA Input Fields Missing Accessible Name',
  'aria-command-name': 'Empty Buttons',
  'input-button-name': 'Empty Buttons',
  tabindex: 'Positive Tabindex Values',
  'focus-visible': 'Missing Visible Focus Indicator',
  'status-message': 'Status Messages Without Live Regions',
  'click-events-have-key-events': 'Clickable Elements Without Keyboard Support',
}

export default function ScanResults({
  scan,
  initialCategory = '',
  expandFixes = false,
  shareMode = false,
  shareToken = '',
}) {
  const [severityFilter, setSeverityFilter] = useState('')
  const [categoryFilter, setCategoryFilter] = useState(initialCategory)
  const [thirdPartyFilter, setThirdPartyFilter] = useState(false)
  const [openKey, setOpenKey] = useState(expandFixes ? '__first__' : '')
  const [snapshots, setSnapshots] = useState([])
  const [saveBusy, setSaveBusy] = useState('')
  const [saveNote, setSaveNote] = useState('')
  const [saveError, setSaveError] = useState('')
  const [shareBusy, setShareBusy] = useState(false)
  const [shareUrl, setShareUrl] = useState('')
  const [shareNote, setShareNote] = useState('')
  const [shareError, setShareError] = useState('')
  const [relatedScans, setRelatedScans] = useState([])
  const [relatedHost, setRelatedHost] = useState('')
  const [compareOpen, setCompareOpen] = useState(false)

  const isBusy = scan.status === 'queued' || scan.status === 'running'
  const isFailed = scan.status === 'failed'
  const canCompare = !shareMode && scan.status === 'done' && relatedScans.length > 1

  useEffect(() => {
    setSeverityFilter('')
    setCategoryFilter(initialCategory || '')
    setThirdPartyFilter(false)
    setOpenKey(expandFixes ? '__first__' : '')
    setSaveNote('')
    setSaveError('')
    setCompareOpen(false)
  }, [scan.id, expandFixes, initialCategory])

  useEffect(() => {
    if (shareMode || scan.status !== 'done') {
      setRelatedScans([])
      setRelatedHost('')
      return undefined
    }
    let cancelled = false
    getRelatedScans(scan.id)
      .then((data) => {
        if (cancelled) return
        setRelatedScans(Array.isArray(data.scans) ? data.scans : [])
        setRelatedHost(data.host || '')
      })
      .catch(() => {
        if (!cancelled) {
          setRelatedScans([])
          setRelatedHost('')
        }
      })
    return () => {
      cancelled = true
    }
  }, [scan.id, scan.status, shareMode])

  useEffect(() => {
    if (shareMode || scan.status !== 'done') {
      setSnapshots([])
      return undefined
    }
    let cancelled = false
    listReportSnapshots({ scanId: scan.id, limit: 10 })
      .then((items) => {
        if (!cancelled) setSnapshots(items)
      })
      .catch(() => {
        if (!cancelled) setSnapshots([])
      })
    return () => {
      cancelled = true
    }
  }, [scan.id, scan.status, shareMode])

  async function onSaveReport(label) {
    setSaveBusy(label)
    setSaveError('')
    setSaveNote('')
    try {
      const saved = await saveReportSnapshot(scan.id, label)
      setSnapshots((current) => {
        const rest = current.filter((item) => item.label !== saved.label)
        return [saved, ...rest]
      })
      setSaveNote(label === 'after' ? 'After-fix snapshot saved.' : 'Baseline snapshot saved.')
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to save the report.')
    } finally {
      setSaveBusy('')
    }
  }

  async function onShareReport() {
    setShareBusy(true)
    setShareError('')
    setShareNote('')
    try {
      const shared = await createShareLink(scan.id)
      const absolute = buildShareUrl(shared.token, shared.url)
      setShareUrl(absolute)
      if (isLocalShareUrl(absolute)) {
        setShareNote(
          'This is a localhost link — clients outside your PC cannot open it. Set a Public App URL in Workspace Settings (or use your LAN/tunnel URL), then Share again.',
        )
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(absolute)
        setShareNote('Public share link copied. Send it to your client.')
      } else {
        setShareNote('Share link ready. Copy it below and send it to your client.')
      }
    } catch (error) {
      setShareError(error instanceof Error ? error.message : 'Unable to create a share link.')
    } finally {
      setShareBusy(false)
    }
  }

  const reportDownloadHref = shareMode && shareToken
    ? sharedReportUrl(shareToken)
    : `/api/scans/${scan.id}/report.xlsx`

  const issues = scan.issues || []
  const categories = countByCategory(issues)
  const thirdPartyCount = useMemo(
    () => issues.filter((issue) => issue.thirdParty).length,
    [issues],
  )
  const grouped = useMemo(() => groupIssues(issues), [issues])
  const flatGroups = useMemo(
    () => [...grouped.errors, ...grouped.contrast, ...grouped.alerts],
    [grouped],
  )

  const visibleGroups = useMemo(
    () => flatGroups
      .map((group) => filterGroup(group, { severityFilter, categoryFilter, thirdPartyFilter }))
      .filter(Boolean),
    [flatGroups, severityFilter, categoryFilter, thirdPartyFilter],
  )

  const sections = [
    { key: 'errors', label: 'ERRORS', kind: 'errors', tone: 'error', items: visibleGroups.filter((g) => g.kind === 'errors') },
    { key: 'contrast', label: 'CONTRAST ERRORS', kind: 'contrast', tone: 'contrast', items: visibleGroups.filter((g) => g.kind === 'contrast') },
    { key: 'alerts', label: 'ALERTS', kind: 'alerts', tone: 'alert', items: visibleGroups.filter((g) => g.kind === 'alerts') },
  ].filter((section) => section.items.length)

  const counts = countBySeverity(issues)
  const duration = formatDuration(scan.startedAt, scan.finishedAt)
  const finished = formatWhen(scan.finishedAt)
  const pageUrl = scan.finalUrl || scan.url
  const band = scoreBand(scan.score)
  const summary = engineSummary(scan.engines)
  const failures = engineFailures(scan.engines)
  const filtering = Boolean(severityFilter || categoryFilter || thirdPartyFilter)
  const totalOccurrences = visibleGroups.reduce((sum, group) => sum + group.count, 0)
  const clearFilters = () => {
    setSeverityFilter('')
    setCategoryFilter('')
    setThirdPartyFilter(false)
  }

  useEffect(() => {
    if (openKey !== '__first__') return undefined
    const first = visibleGroups[0]
    if (first) setOpenKey(first.key)
    return undefined
  }, [openKey, visibleGroups])

  if (isBusy) return <ScanProgress scan={scan} />

  if (isFailed) {
    return (
      <section className="dash-card results error-panel" aria-labelledby="failed-heading">
        <h2 id="failed-heading">Scan failed</h2>
        <p className="page-url">{scan.url}</p>
        <p className="error-copy">{scan.error || 'The scan failed.'}</p>
      </section>
    )
  }

  return (
    <section className="dash-card results" aria-labelledby="results-heading">
      <div className="results-top">
        <div className="results-heading-block">
          <h2 id="results-heading">{scan.title || 'Untitled page'}</h2>
          <p className="page-url">
            <a href={pageUrl} target="_blank" rel="noreferrer">
              {pageUrl}
              <span className="visually-hidden"> (opens in a new tab)</span>
            </a>
          </p>
          {scan.finalUrl && scan.finalUrl !== scan.url ? <p className="requested">Requested {scan.url}</p> : null}
          <p className="meta-row">
            <span>{scan.mode === 'site' ? 'Full Website Scan' : 'Page-Wise Scan'}</span>
            {pagesScannedTotal(scan) > 1 ? <span>{pageTotalLabel(scan)}</span> : null}
            {finished ? <span>Finished {finished}</span> : null}
            {duration ? <span>Took {duration}</span> : null}
            <span>{issues.length === 1 ? '1 issue' : `${issues.length} issues`}</span>
            <span>{visibleGroups.length} unique findings</span>
            {summary ? <span>{summary}</span> : null}
          </p>
        </div>

        <div className="results-toolbar" role="toolbar" aria-label="Report actions">
          <div className="results-toolbar-group" role="group" aria-label="Export">
            <a className="download-button results-toolbar-btn" href={reportDownloadHref}>
              Download Excel
            </a>
            {!shareMode ? (
              <button
                type="button"
                className="ghost-button results-toolbar-btn"
                disabled={shareBusy || scan.status !== 'done'}
                onClick={onShareReport}
              >
                {shareBusy ? 'Creating…' : 'Share link'}
              </button>
            ) : null}
            {canCompare ? (
              <button
                type="button"
                className="ghost-button results-toolbar-btn"
                onClick={() => setCompareOpen(true)}
              >
                Compare scores
              </button>
            ) : null}
          </div>

          {!shareMode ? (
            <>
              <span className="results-toolbar-divider" aria-hidden="true" />
              <div className="results-toolbar-group is-secondary" role="group" aria-label="Comparison snapshots">
                <span className="results-toolbar-caption">Snapshots</span>
                <button
                  type="button"
                  className="ghost-button results-toolbar-btn is-compact"
                  disabled={Boolean(saveBusy)}
                  onClick={() => onSaveReport('before')}
                  title="Save this scan as the baseline before fixes"
                >
                  {saveBusy === 'before'
                    ? 'Saving…'
                    : savedLabel(snapshots, 'before')
                      ? 'Update baseline'
                      : 'Save baseline'}
                </button>
                <button
                  type="button"
                  className="ghost-button results-toolbar-btn is-compact"
                  disabled={Boolean(saveBusy)}
                  onClick={() => onSaveReport('after')}
                  title="Save this scan as the result after fixes"
                >
                  {saveBusy === 'after'
                    ? 'Saving…'
                    : savedLabel(snapshots, 'after')
                      ? 'Update after-fix'
                      : 'Save after-fix'}
                </button>
              </div>
            </>
          ) : null}
        </div>
      </div>

      {canCompare ? (
        <ScoreCompareModal
          open={compareOpen}
          scans={relatedScans}
          currentId={scan.id}
          host={relatedHost}
          onClose={() => setCompareOpen(false)}
        />
      ) : null}

      {!shareMode && (shareNote || shareError || shareUrl) ? (
        <div className="share-link-bar" aria-live="polite">
          {shareError ? <p className="save-report-error">{shareError}</p> : null}
          {shareNote ? <p className="save-report-note">{shareNote}</p> : null}
          {shareUrl ? (
            <div className="share-link-row">
              <input className="share-link-input" readOnly value={shareUrl} aria-label="Shareable report URL" />
              <button
                type="button"
                className="ghost-button save-report-button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(shareUrl)
                    setShareNote('Share link copied again.')
                  } catch {
                    setShareNote('Copy the link from the box and send it to your client.')
                  }
                }}
              >
                Copy Link
              </button>
              <a className="text-button" href={shareUrl} target="_blank" rel="noreferrer">
                Open
                <span className="visually-hidden"> shared report (opens in a new tab)</span>
              </a>
            </div>
          ) : null}
        </div>
      ) : null}

      {!shareMode && (saveNote || saveError || snapshots.length) ? (
        <div className="saved-reports-bar" aria-live="polite">
          {saveError ? <p className="save-report-error">{saveError}</p> : null}
          {saveNote ? <p className="save-report-note">{saveNote}</p> : null}
          {snapshots.length ? (
            <ul className="saved-report-list">
              {snapshots.map((item) => (
                <li key={item.id}>
                  <span className={`saved-report-pill label-${item.label}`}>
                    {item.label === 'after' ? 'After-fix' : 'Baseline'}
                  </span>
                  <span className="saved-report-meta">
                    {item.issueCount} issues · score {item.score ?? '—'} · {formatWhen(item.createdAt) || 'Saved'}
                  </span>
                  <a className="text-button" href={snapshotReportUrl(item.id)}>
                    Download
                  </a>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {failures.length ? (
        <ul className="engine-notes">
          {failures.map((failure) => <li key={failure}>{failure}</li>)}
        </ul>
      ) : null}

      <div className="summary-metrics">
        <Score score={scan.score} band={band} />
        <PassRate checks={scan.checks} />
        {pagesScannedTotal(scan) > 1 ? <PagesScanned scan={scan} /> : null}
        {LEVELS.map((level) => {
          const active = severityFilter === level
          const tone = level.toLowerCase()
          return (
            <button
              key={level}
              type="button"
              className={`metric-tile tone-${tone}${active ? ' is-active' : ''}`}
              aria-pressed={active}
              onClick={() => setSeverityFilter(active ? '' : level)}
            >
              <p className="score-kicker">{level}</p>
              <p className="score-value">{counts[level]}</p>
              <p className="score-caption">{active ? 'Filter on' : 'Tap to filter'}</p>
            </button>
          )
        })}
      </div>

      {categories.length ? (
        <div className="category-block">
          <h3 id="category-heading">Filter by category</h3>
          <ul className="categories" aria-labelledby="category-heading" role="tablist">
            <li>
              <button
                type="button"
                role="tab"
                className={!categoryFilter ? 'is-active' : undefined}
                aria-selected={!categoryFilter}
                onClick={() => setCategoryFilter('')}
              >
                <span>All categories</span>
                <strong>{issues.length}</strong>
              </button>
            </li>
            {categories.map((category) => {
              const active = categoryFilter === category.id
              return (
                <li key={category.id}>
                  <button
                    type="button"
                    role="tab"
                    className={active ? 'is-active' : undefined}
                    aria-selected={active}
                    onClick={() => setCategoryFilter(active ? '' : category.id)}
                  >
                    <span>{category.label}</span>
                    <strong>{category.count}</strong>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}

      <div className="list-toolbar">
        <p className="filter-note">
          {filtering
            ? `Showing ${visibleGroups.length} findings (${totalOccurrences} of ${issues.length} issues)${severityFilter ? ` · ${severityFilter} only` : ''}${categoryFilter ? ` · category filter` : ''}${thirdPartyFilter ? ' · third-party only' : ''}`
            : `${visibleGroups.length} findings · ${totalOccurrences} total occurrences`}
          {thirdPartyCount ? (
            <>
              {' · '}
              <button
                type="button"
                className={`text-button third-party-filter${thirdPartyFilter ? ' is-active' : ''}`}
                aria-pressed={thirdPartyFilter}
                onClick={() => setThirdPartyFilter((value) => !value)}
              >
                Third-party ({thirdPartyCount})
              </button>
            </>
          ) : null}
          {filtering ? (
            <>
              {' '}
              <button type="button" className="text-button" onClick={clearFilters}>
                Clear filters
              </button>
            </>
          ) : null}
        </p>
      </div>

      {issues.length === 0 ? (
        <p className="empty">No WCAG 2.2 A/AA issues were reported for this page.</p>
      ) : visibleGroups.length === 0 ? (
        <p className="empty">No issues in this filter.</p>
      ) : (
        <div className="issue-report">
          <table className="issue-report-table">
            <thead>
              <tr>
                <th scope="col">#</th>
                <th scope="col">Issue</th>
                <th scope="col">Count</th>
                <th scope="col">Severity</th>
                <th scope="col">Recommendation</th>
              </tr>
            </thead>
            <tbody>
              {sections.map((section) => {
                let indexOffset = 0
                for (const prev of sections) {
                  if (prev.key === section.key) break
                  indexOffset += prev.items.length
                }
                return (
                  <SectionRows
                    key={section.key}
                    section={section}
                    indexOffset={indexOffset}
                    openKey={openKey}
                    onToggle={(key) => setOpenKey((current) => (current === key ? '' : key))}
                  />
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function SectionRows({ section, indexOffset, openKey, onToggle }) {
  const totalCount = section.items.reduce((sum, item) => sum + (item.count || 0), 0)
  return (
    <>
      <tr className={`issue-section-row tone-${section.tone}`}>
        <td colSpan={5}>
          <span className="issue-section-label">{section.label}</span>
          <span className="issue-section-total">{totalCount}</span>
        </td>
      </tr>
      {section.items.map((group, index) => {
        const severity = reportSeverity(group.severity || group.sample?.severity, group.kind)
        const open = openKey === group.key
        const number = indexOffset + index + 1
        return (
          <FragmentRows
            key={group.key}
            group={group}
            number={number}
            severity={severity}
            open={open}
            onToggle={() => onToggle(group.key)}
          />
        )
      })}
    </>
  )
}

function FragmentRows({ group, number, severity, open, onToggle }) {
  const hasFix = Boolean(
    group.sample?.explanation
      || group.sample?.recommendation
      || group.sample?.samples
      || group.sample?.html
      || group.sample?.impact
      || group.sample?.helpUrl
      || group.recommendation,
  )

  return (
    <>
      <tr className={`issue-data-row${open ? ' is-open' : ''}`}>
        <td>{number}</td>
        <td className="issue-name-cell">
          <div className="issue-name-line">
            <strong title={group.message}>{group.message}</strong>
            {group.thirdPartyCount ? (
              <span
                className="badge badge-third-party"
                title={group.thirdPartyVendor ? `Likely from ${group.thirdPartyVendor}` : 'Likely from a third-party app or plugin'}
              >
                Third-party{group.thirdPartyCount < group.count ? ` ${group.thirdPartyCount}/${group.count}` : ''}
              </span>
            ) : null}
            {hasFix ? (
              <button type="button" className="text-button issue-solution-link" onClick={onToggle}>
                {open ? 'Hide' : 'Fix'}
              </button>
            ) : null}
          </div>
        </td>
        <td className={`issue-count severity-${severity.label.toLowerCase()}`}>{group.count}</td>
        <td className={`issue-severity severity-${severity.label.toLowerCase()}`}>{severity.label}</td>
        <td className="issue-rec-cell" title={group.recommendation}>{group.recommendation}</td>
      </tr>
      {open && group.sample ? (
        <tr className="issue-solution-row">
          <td colSpan={5}>
            <div className="issue-solution in-table">
              <FixPanel
                issue={group.sample}
                compact
                hideCode={(group.occurrences?.length || 0) > 1}
              />
              {group.occurrences?.length ? (
                <div className="occurrence-list">
                  <h4>
                    All {group.occurrences.length} places — each with its own After fix
                  </h4>
                  <ol className="occurrence-fix-list">
                    {group.occurrences.map((item, index) => {
                      const placeIssue = item.issue || {
                        ...group.sample,
                        selector: item.selector,
                        html: item.snippet || group.sample.html,
                      }
                      return (
                        <li key={`${item.selector}-${index}`} className="occurrence-fix-item">
                          <p className="occurrence-place">
                            <strong>Place {index + 1}</strong>
                            {item.thirdParty || placeIssue.thirdParty ? (
                              <span className="badge badge-third-party" title={placeIssue.thirdPartyVendor || item.thirdPartyVendor || ''}>
                                {placeIssue.thirdPartyVendor || item.thirdPartyVendor || 'Third-party'}
                              </span>
                            ) : null}
                            <code title={item.selector}>{item.selector || '(no selector)'}</code>
                          </p>
                          <OccurrenceFix issue={placeIssue} />
                        </li>
                      )
                    })}
                  </ol>
                </div>
              ) : null}
              {group.sample.helpUrl ? (
                <p className="help-link">
                  <a href={group.sample.helpUrl} target="_blank" rel="noreferrer">
                    Rule help
                    <span className="visually-hidden"> (opens in a new tab)</span>
                  </a>
                </p>
              ) : null}
            </div>
          </td>
        </tr>
      ) : null}
    </>
  )
}

function groupIssues(issues) {
  const buckets = {
    errors: new Map(),
    contrast: new Map(),
    alerts: new Map(),
  }

  for (const issue of issues || []) {
    const kind = classifyIssue(issue)
    const map = buckets[kind]
    const title = friendlyIssueName(issue)
    // Group by display title so axe / Lighthouse / Pa11y duplicates collapse.
    const key = normalizeKey(title)
    if (!map.has(key)) {
      map.set(key, {
        key: `${kind}:${key}`,
        id: issue.id,
        kind,
        message: title,
        recommendation: oneLine(issue.recommendation || issue.message || ''),
        severity: issue.severity || 'Moderate',
        count: 0,
        thirdPartyCount: 0,
        thirdPartyVendor: null,
        sample: issue,
        occurrences: [],
      })
    }
    const group = map.get(key)
    group.count += 1
    if (issue.thirdParty) {
      group.thirdPartyCount += 1
      if (!group.thirdPartyVendor && issue.thirdPartyVendor) {
        group.thirdPartyVendor = issue.thirdPartyVendor
      }
    }
    group.occurrences.push({
      selector: oneLine(issue.selector || ''),
      snippet: oneLine(issue.html || '').slice(0, 120),
      pageUrl: issue.pageUrl || '',
      severity: issue.severity || 'Moderate',
      category: issue.category || 'other',
      thirdParty: Boolean(issue.thirdParty),
      thirdPartyVendor: issue.thirdPartyVendor || null,
      issue,
    })
    if (!group.sample?.recommendation && issue.recommendation) group.sample = issue
    if (preferSample(issue, group.sample)) group.sample = issue
    group.severity = worstSeverity(group.severity, issue.severity)
  }

  const mapKind = (map, kind) => [...map.values()].map((item) => ({ ...item, kind }))

  return {
    errors: mapKind(buckets.errors, 'errors'),
    contrast: mapKind(buckets.contrast, 'contrast'),
    alerts: mapKind(buckets.alerts, 'alerts'),
  }
}

function filterGroup(group, { severityFilter, categoryFilter, thirdPartyFilter }) {
  let occurrences = group.occurrences || []
  if (severityFilter) {
    occurrences = occurrences.filter((item) => item.severity === severityFilter)
  }
  if (categoryFilter) {
    occurrences = occurrences.filter((item) => (item.category || 'other') === categoryFilter)
  }
  if (thirdPartyFilter) {
    occurrences = occurrences.filter((item) => item.thirdParty || item.issue?.thirdParty)
  }
  if (!occurrences.length) return null

  const sampleIssue = occurrences.find((item) => item.issue)?.issue || group.sample
  const thirdPartyCount = occurrences.filter((item) => item.thirdParty || item.issue?.thirdParty).length
  const thirdPartyVendor = occurrences.find((item) => item.thirdPartyVendor || item.issue?.thirdPartyVendor)
  return {
    ...group,
    count: occurrences.length,
    occurrences,
    thirdPartyCount,
    thirdPartyVendor: thirdPartyVendor?.thirdPartyVendor || thirdPartyVendor?.issue?.thirdPartyVendor || group.thirdPartyVendor,
    severity: severityFilter || worstSeverityAmong(occurrences) || group.severity,
    sample: sampleIssue,
  }
}

function preferSample(candidate, current) {
  if (!current) return true
  const candidateScore = (candidate.samples?.html?.after ? 2 : 0) + (candidate.recommendation ? 1 : 0) + (candidate.html ? 1 : 0)
  const currentScore = (current.samples?.html?.after ? 2 : 0) + (current.recommendation ? 1 : 0) + (current.html ? 1 : 0)
  return candidateScore > currentScore
}

function OccurrenceFix({ issue }) {
  const before = issue?.samples?.html?.before || issue?.html || ''
  const after = issue?.samples?.html?.after || issue?.samples?.css?.after || ''
  const afterIsCss = !issue?.samples?.html?.after && Boolean(issue?.samples?.css?.after)
  const highlightedAfter = useMemo(
    () => (afterIsCss ? after : highlightAdditions(before, after)),
    [before, after, afterIsCss],
  )
  return (
    <div className="occurrence-fix-columns">
      <div className="code-pane">
        <h4>Before</h4>
        {before ? <pre><code>{before}</code></pre> : <p className="fix-empty">No HTML sample.</p>}
      </div>
      <div className="code-pane after-pane">
        <h4>{afterIsCss ? 'After (CSS)' : 'After'}</h4>
        {after ? <pre><code>{highlightedAfter}</code></pre> : <p className="fix-empty">No sample fix.</p>}
      </div>
    </div>
  )
}

function worstSeverity(current, next) {
  const rank = { Critical: 0, Serious: 1, Moderate: 2, Minor: 3 }
  const left = rank[current] ?? 9
  const right = rank[next] ?? 9
  return right < left ? (next || current) : (current || next)
}

function worstSeverityAmong(occurrences) {
  return (occurrences || []).reduce((worst, item) => worstSeverity(worst, item.severity), '')
}

function classifyIssue(issue) {
  if (issue.category === 'color' || /color-contrast/i.test(issue.id || '') || /contrast/i.test(issue.message || '')) {
    return 'contrast'
  }
  if (issue.severity === 'Critical' || issue.severity === 'Serious') return 'errors'
  return 'alerts'
}

function reportSeverity(severity) {
  if (severity === 'Critical') return { label: 'Critical' }
  if (severity === 'Serious') return { label: 'Serious' }
  if (severity === 'Minor') return { label: 'Minor' }
  return { label: 'Moderate' }
}

function friendlyIssueName(issue) {
  if (FRIENDLY_NAMES[issue.id]) return FRIENDLY_NAMES[issue.id]
  const text = normalizeKey(`${issue.id || ''} ${issue.message || ''}`)
  if (/empty button|button-name|buttons must have discernible|button does not have an accessible name|aria-command-name|input-button-name/.test(text)) {
    return 'Empty Buttons'
  }
  if (/aria-input-field-name|aria input fields?.{0,40}accessible name|input fields? (must have|do not have) accessible names?/.test(text)) {
    return 'ARIA Input Fields Missing Accessible Name'
  }
  if (/link-name|empty or unnamed links|links must have discernible/.test(text)) {
    return 'Empty or Unnamed Links'
  }
  if (/color-contrast|contrast ratio|insufficient.{0,20}contrast|text contrast/.test(text)) {
    return 'Insufficient Text Contrast (Normal + Large)'
  }
  if (/image-alt|missing alt|alternative text/.test(text)) {
    return 'Missing Alt Text on Images'
  }
  return issue.message || issue.id || 'Accessibility issue'
}

function normalizeKey(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().toLowerCase()
}

function oneLine(value) {
  return String(value || '').replace(/\s+/g, ' ').trim()
}

function PassRate({ checks }) {
  if (!checks || typeof checks.rate !== 'number') return null
  return (
    <div className="metric-tile">
      <p className="score-kicker">Pass rate</p>
      <p className="score-value">
        <span className="visually-hidden">Pass rate </span>
        {checks.rate}
        <span aria-hidden="true">%</span>
        <span className="visually-hidden"> percent</span>
      </p>
      <p className="score-caption">{checks.passed} passed, {checks.failed} failed</p>
    </div>
  )
}

function Score({ score, band }) {
  if (!band) {
    return (
      <div className="metric-tile">
        <p className="score-kicker">Score</p>
        <p className="score-value">—</p>
        <p className="score-caption">Lighthouse unavailable</p>
      </div>
    )
  }

  return (
    <div className={`metric-tile score-${band.id}`}>
      <p className="score-kicker">{band.label}</p>
      <p className="score-value">
        <span className="visually-hidden">Accessibility score </span>
        {score}
        <span className="visually-hidden"> out of 100</span>
      </p>
      <p className="score-caption">Lighthouse, out of 100</p>
    </div>
  )
}

function PagesScanned({ scan }) {
  const total = pagesScannedTotal(scan)
  if (!total) return null
  const done = typeof scan.pagesDone === 'number' ? scan.pagesDone : total
  return (
    <div className="metric-tile tone-pages">
      <p className="score-kicker">Pages</p>
      <p className="score-value">{total}</p>
      <p className="score-caption">
        {done === total ? 'Scanned in this audit' : `${done} completed`}
      </p>
    </div>
  )
}

function pagesScannedTotal(scan) {
  if (typeof scan.pagesTotal === 'number' && scan.pagesTotal > 0) return scan.pagesTotal
  if (Array.isArray(scan.pages) && scan.pages.length) return scan.pages.length
  return 0
}

function pageTotalLabel(scan) {
  const total = pagesScannedTotal(scan)
  if (!total) return scan.mode === 'site' ? 'Full website' : 'Page-wise'
  return total === 1 ? '1 page scanned' : `${total} pages scanned`
}

function savedLabel(snapshots, label) {
  return (snapshots || []).some((item) => item.label === label)
}

