const PAGE_STEPS = [
  'Open the page in headless Chrome',
  'Run axe-core WCAG checks',
  'Run keyboard, name, and structure checks',
  'Run Lighthouse and Pa11y in parallel',
  'Merge issues, score, and save the report',
]

const MULTI_STEPS = [
  'Queue the selected page URLs',
  'Scan each page with axe, Lighthouse, Pa11y, and more',
  'Merge issues and scores across pages',
  'Build the combined Excel report',
]

const SITE_STEPS = [
  'Discover internal pages (sitemap and links)',
  'Queue discovered pages for accessibility checks',
  'Scan each page with axe, Lighthouse, Pa11y, and more',
  'Merge website-level issues and scores',
  'Build the combined Excel report',
]

export default function ScanProgress({ scan }) {
  const queued = scan.status === 'queued'
  const isSite = scan.mode === 'site'
  const pagesTotal = scan.pagesTotal
  const pagesDone = scan.pagesDone ?? 0
  const urlCount = Array.isArray(scan.urls) ? scan.urls.length : 0
  const isMulti = isSite || pagesTotal > 1 || urlCount > 1
  const steps = isSite ? SITE_STEPS : isMulti ? MULTI_STEPS : PAGE_STEPS
  const current = (scan.pages || []).find((page) => page.status === 'running')
  const discovered = Array.isArray(scan.pages) && scan.pages.length > 0

  let activeStep = queued ? 0 : 2
  if (isMulti) {
    if (queued) activeStep = 0
    else if (isSite && !discovered) activeStep = 0
    else if (pagesTotal && pagesDone >= pagesTotal) activeStep = isSite ? 3 : 2
    else activeStep = isSite ? 2 : 1
  }

  return (
    <section className="dash-card scan-progress" aria-busy="true" aria-labelledby="progress-heading">
      <div className="progress-head">
        <div>
          <h2 id="progress-heading">
            {queued
              ? 'Scan queued'
              : isSite
                ? 'Full website scan in progress'
                : isMulti
                  ? 'Page-wise scan in progress'
                  : 'Scan in progress'}
          </h2>
          <p className="page-url">{scan.url}</p>
          {isMulti && (pagesTotal || urlCount) ? (
            <p className="card-note progress-count">
              Pages scanned: {Math.min(pagesDone, pagesTotal || urlCount)} / {pagesTotal || urlCount}
              {current?.url ? ` · Current: ${current.url}` : ''}
            </p>
          ) : null}
        </div>
        <div className="progress-spinner" aria-hidden="true" />
      </div>

      <p className="card-note">
        {isSite
          ? 'The dashboard stays on this screen while the server discovers pages and audits each one. Full website scans take longer — often several minutes depending on page count.'
          : isMulti
            ? 'Each selected URL is audited in turn. Results appear automatically when all pages finish.'
            : 'This is not a blank page. The dashboard waits here while the server opens the site in Chrome and runs the checks. Results appear automatically when status becomes done — usually about 30–90 seconds.'}
      </p>

      <ol className="progress-steps">
        {steps.map((label, index) => {
          const state = queued
            ? index === 0
              ? 'current'
              : 'todo'
            : index < activeStep
              ? 'done'
              : index === activeStep
                ? 'current'
                : 'todo'
          return (
            <li key={label} data-state={state}>
              <span className="step-mark" aria-hidden="true" />
              <span>{label}</span>
            </li>
          )
        })}
      </ol>

      {isMulti && Array.isArray(scan.pages) && scan.pages.length ? (
        <ul className="site-page-list" aria-label="Pages being scanned">
          {scan.pages.map((page) => (
            <li key={page.url} data-state={page.status || 'queued'}>
              <span className="site-page-status">{statusLabel(page.status)}</span>
              <span className="site-page-url">{page.finalUrl || page.url}</span>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}

function statusLabel(status) {
  if (status === 'done') return 'Done'
  if (status === 'failed') return 'Failed'
  if (status === 'running') return 'Scanning'
  return 'Queued'
}
