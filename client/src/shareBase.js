const STORAGE_KEY = 'audit.shareBaseUrl'

export function getShareBaseUrl() {
  const fromEnv = String(import.meta.env.VITE_SHARE_BASE_URL || '').trim().replace(/\/$/, '')
  if (fromEnv) return fromEnv
  try {
    return String(localStorage.getItem(STORAGE_KEY) || '').trim().replace(/\/$/, '')
  } catch {
    return ''
  }
}

export function setShareBaseUrl(value) {
  const next = String(value || '').trim().replace(/\/$/, '')
  try {
    if (next) localStorage.setItem(STORAGE_KEY, next)
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
  return next
}

export function buildShareUrl(token, apiUrl) {
  const configured = getShareBaseUrl()
  // Prefer an explicit public base (settings/env) so localhost browser origin never leaks to clients.
  if (configured) return `${configured}/share/${token}`
  if (apiUrl && !isLocalShareUrl(apiUrl)) return apiUrl
  if (apiUrl) return apiUrl
  return `${window.location.origin}/share/${token}`
}

export function isLocalShareUrl(url) {
  try {
    const host = new URL(url).hostname
    return host === 'localhost' || host === '127.0.0.1'
  } catch {
    return /localhost|127\.0\.0\.1/.test(String(url || ''))
  }
}
