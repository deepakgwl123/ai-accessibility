export async function getHealth() {
  const response = await fetch('/api/health')
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.ok) {
    throw new Error('The API is not responding.')
  }
  return data
}

export async function createScan(url, options = {}) {
  const body = { mode: options.mode === 'site' ? 'site' : 'page' }
  if (body.mode === 'site') {
    body.url = url
    if (options.maxPages != null) body.maxPages = Number(options.maxPages)
  } else if (Array.isArray(options.urls) && options.urls.length) {
    body.urls = options.urls
    body.url = options.urls[0]
  } else {
    body.url = url
  }
  const response = await fetch('/api/scans', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || 'Unable to start the scan.')
  }
  return data
}

export async function listScans(limit = 20) {
  const response = await fetch(`/api/scans?limit=${limit}`)
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !Array.isArray(data)) {
    throw new Error(data.error || 'Unable to load recent scans.')
  }
  return data
}

export async function getScan(id) {
  const response = await fetch(`/api/scans/${id}`)
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || 'Unable to load the scan.')
  }
  return data
}

export async function getRelatedScans(scanId) {
  const response = await fetch(`/api/scans/${scanId}/related`)
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || 'Unable to load related scans.')
  }
  return data
}

export function reportUrl(id, type) {
  return `/api/scans/${id}/report.${type}`
}

export async function listReportSnapshots({ scanId, limit = 50 } = {}) {
  const params = new URLSearchParams()
  if (limit) params.set('limit', String(limit))
  if (scanId) params.set('scanId', scanId)
  const response = await fetch(`/api/report-snapshots?${params}`)
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !Array.isArray(data)) {
    throw new Error(data.error || 'Unable to load saved reports.')
  }
  return data
}

export async function saveReportSnapshot(scanId, label) {
  const response = await fetch(`/api/scans/${scanId}/snapshots`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ label }),
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || 'Unable to save the report.')
  }
  return data
}

export function snapshotReportUrl(id) {
  return `/api/report-snapshots/${id}/report.xlsx`
}

export async function createShareLink(scanId) {
  const response = await fetch(`/api/scans/${scanId}/share`, { method: 'POST' })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || 'Unable to create a share link.')
  }
  return data
}

export async function getSharedScan(token) {
  const response = await fetch(`/api/share/${token}`)
  const data = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(data.error || 'Unable to load the shared report.')
  }
  return data
}

export function sharedReportUrl(token) {
  return `/api/share/${token}/report.xlsx`
}
