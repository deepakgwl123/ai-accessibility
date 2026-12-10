const CATEGORY_LABELS = {
  images: 'Images',
  forms: 'Forms',
  headings: 'Headings',
  buttons: 'Buttons and links',
  aria: 'ARIA',
  color: 'Color contrast',
  keyboard: 'Keyboard',
  'screen-reader': 'Screen reader',
  structure: 'Structure',
  other: 'Other',
}

const CATEGORY_ORDER = [
  'images',
  'forms',
  'headings',
  'buttons',
  'aria',
  'color',
  'keyboard',
  'screen-reader',
  'structure',
  'other',
]

const SOURCE_LABELS = {
  axe: 'axe-core',
  lighthouse: 'Lighthouse',
  pa11y: 'Pa11y',
  page: 'Page checks',
  keyboard: 'Keyboard checks',
}

export function withHttpScheme(value) {
  const trimmed = value.trim()
  if (!trimmed || /^[a-z][a-z0-9+.-]*:/i.test(trimmed)) return trimmed
  return `https://${trimmed}`
}

export function categoryLabel(category) {
  return CATEGORY_LABELS[category] || 'Other'
}

export function sourceLabel(source) {
  return SOURCE_LABELS[source] || 'Check'
}

export function countByCategory(issues) {
  const counts = new Map()
  for (const issue of issues || []) {
    const key = issue.category || 'other'
    counts.set(key, (counts.get(key) || 0) + 1)
  }
  return CATEGORY_ORDER
    .filter((id) => counts.get(id))
    .map((id) => ({ id, count: counts.get(id), label: categoryLabel(id) }))
}

export function scoreBand(score) {
  if (typeof score !== 'number') return null
  if (score >= 90) return { id: 'strong', label: 'Excellent' }
  if (score >= 75) return { id: 'good', label: 'Good' }
  if (score >= 50) return { id: 'mixed', label: 'Needs work' }
  return { id: 'poor', label: 'Poor' }
}

export function complianceLevel(score) {
  if (typeof score !== 'number') return '—'
  if (score >= 90) return 'AAA'
  if (score >= 70) return 'AA'
  if (score >= 50) return 'A'
  return 'Fail'
}

export function hostLabel(url) {
  try {
    return new URL(url).host
  } catch {
    return url || '—'
  }
}

export function dashboardStats(scans) {
  const done = (scans || []).filter((item) => item.status === 'done')
  const failed = (scans || []).filter((item) => item.status === 'failed')
  const sites = new Set(done.map((item) => item.finalUrl || item.url).filter(Boolean))
  const totalIssues = done.reduce((sum, item) => sum + (item.issueCount || 0), 0)
  const scored = done.filter((item) => typeof item.score === 'number')
  const avgScore = scored.length
    ? Math.round(scored.reduce((sum, item) => sum + item.score, 0) / scored.length)
    : null
  const severity = { Critical: 0, Serious: 0, Moderate: 0, Minor: 0 }
  for (const item of done) {
    for (const level of Object.keys(severity)) {
      severity[level] += item.severity?.[level] || 0
    }
  }
  const trend = [...done]
    .filter((item) => typeof item.score === 'number')
    .reverse()
    .slice(-8)
    .map((item) => ({
      id: item.id,
      score: item.score,
      when: item.finishedAt || item.createdAt,
      label: shortDay(item.finishedAt || item.createdAt),
    }))

  return {
    websitesScanned: sites.size || done.length,
    totalIssues,
    reportsGenerated: done.length,
    failedCount: failed.length,
    avgScore,
    compliance: complianceLevel(avgScore),
    severity,
    trend,
    recent: (scans || []).slice(0, 8),
  }
}

function shortDay(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(date)
}

export { CATEGORY_LABELS, CATEGORY_ORDER }

export function engineSummary(engines) {
  const known = ['axe', 'lighthouse', 'pa11y', 'page', 'keyboard'].filter((name) => engines?.[name]?.status)
  if (!known.length) return ''
  const ran = known.filter((name) => engines[name].status === 'ok').map((name) => SOURCE_LABELS[name])
  if (!ran.length) return 'The checks did not finish.'
  return `Checked with ${joinList(ran)}.`
}

export function engineFailures(engines) {
  return ['lighthouse', 'pa11y', 'page', 'keyboard']
    .filter((name) => engines?.[name]?.status === 'failed')
    .map((name) => {
      const error = engines[name].error
      return error ? `${SOURCE_LABELS[name]} did not finish. ${error}` : `${SOURCE_LABELS[name]} did not finish.`
    })
}

export function countBySeverity(issues) {
  const counts = { Critical: 0, Serious: 0, Moderate: 0, Minor: 0 }
  for (const issue of issues || []) {
    if (counts[issue.severity] !== undefined) counts[issue.severity] += 1
  }
  return counts
}

export function formatWhen(value) {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function formatDuration(start, end) {
  if (!start || !end) return ''
  const ms = new Date(end) - new Date(start)
  if (!Number.isFinite(ms) || ms < 0) return ''
  const seconds = Math.max(1, Math.round(ms / 1000))
  if (seconds < 60) return `${seconds}s`
  const minutes = Math.floor(seconds / 60)
  return `${minutes}m ${seconds % 60}s`
}

export function statusMessage({ apiOk, submitting, scan, formError, pollNote }) {
  if (formError) return formError
  if (submitting) return 'Sending the URL…'
  if (!scan) {
    if (apiOk === null) return 'Checking the API…'
    if (apiOk === false) return 'The API is not responding.'
    return 'API is ready.'
  }
  if (scan.status === 'queued') {
    return withNote(
      scan.mode === 'site'
        ? 'Full website scan queued. Waiting for a browser…'
        : 'Scan queued. Waiting for a browser…',
      pollNote,
    )
  }
  if (scan.status === 'running') {
    if (scan.mode === 'site') {
      const total = scan.pagesTotal
      const done = scan.pagesDone ?? 0
      const progress = total ? ` ${Math.min(done, total)}/${total} pages.` : ''
      return withNote(`Discovering and scanning website pages…${progress}`, pollNote)
    }
    return withNote('Opening the page and checking WCAG, keyboard focus, names, and contrast…', pollNote)
  }
  if (scan.status === 'failed') return `Scan failed. ${scan.error || 'Unknown error.'}`
  const count = scan.issues?.length ?? 0
  const noun = count === 1 ? 'issue' : 'issues'
  const where = scan.title ? ` on “${scan.title}”` : ''
  const score = typeof scan.score === 'number' ? ` Score ${scan.score}.` : ''
  const rate = typeof scan.checks?.rate === 'number' ? ` Pass rate ${scan.checks.rate}%.` : ''
  return `Scan complete.${score}${rate} ${count} ${noun}${where}.`
}

function joinList(items) {
  if (items.length <= 1) return items[0] || ''
  if (items.length === 2) return `${items[0]} and ${items[1]}`
  return `${items.slice(0, -1).join(', ')}, and ${items.at(-1)}`
}

function withNote(message, note) {
  return note ? `${message} ${note}` : message
}
