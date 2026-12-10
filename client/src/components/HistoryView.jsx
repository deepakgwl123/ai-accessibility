import { useEffect, useState } from 'react'
import { complianceLevel, formatWhen, hostLabel, scoreBand } from '../format.js'

const PAGE_SIZE = 8

export default function HistoryView({ scans, currentId, onOpen }) {
  const [page, setPage] = useState(1)

  useEffect(() => {
    setPage(1)
  }, [scans])

  if (!scans.length) {
    return (
      <section className="history-empty dash-card">
        <div className="history-empty-copy">
          <h2>No scan history yet</h2>
          <p>Run a website scan to populate this list. Finished audits stay here so you can reopen scores and Excel reports.</p>
        </div>
        <img className="history-hero-art" src="/galaxy-logo.png" alt="" width="148" height="48" />
      </section>
    )
  }

  const pageCount = Math.max(1, Math.ceil(scans.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const start = (currentPage - 1) * PAGE_SIZE
  const pageItems = scans.slice(start, start + PAGE_SIZE)

  return (
    <div className="stack-gap">
      <section className="history-hero dash-card">
        <div>
          <p className="guide-eyebrow">Audit archive</p>
          <h2>Scan History</h2>
          <p className="card-note">
            Reopen finished audits without rescanning. {scans.length} stored
            {scans.length === 1 ? ' result' : ' results'}.
          </p>
        </div>
        <img className="history-hero-art" src="/galaxy-logo.png" alt="Galaxy Weblinks" width="160" height="52" />
      </section>

      <section className="dash-card table-card">
        <div className="card-head">
          <h2>Recent scans</h2>
          <p className="card-note">
            Showing {start + 1}–{Math.min(start + PAGE_SIZE, scans.length)} of {scans.length}
          </p>
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">Website</th>
                <th scope="col">Type</th>
                <th scope="col">Status</th>
                <th scope="col">Score</th>
                <th scope="col">Issues</th>
                <th scope="col">Compliance</th>
                <th scope="col">Scanned On</th>
              </tr>
            </thead>
            <tbody>
              {pageItems.map((item) => {
                const bandId = scoreBand(item.score)?.id || 'muted'
                return (
                  <tr key={item.id} className={item.id === currentId ? 'is-selected' : undefined}>
                    <td>
                      <button type="button" className="table-link" onClick={() => onOpen(item.id)}>
                        <strong>{item.title || hostLabel(item.finalUrl || item.url)}</strong>
                        <span>{item.finalUrl || item.url}</span>
                      </button>
                    </td>
                    <td>{item.mode === 'site' ? 'Full website' : 'Page-wise'}</td>
                    <td><span className={`status-pill status-${item.status}`}>{item.status}</span></td>
                    <td><span className={`score-pill score-${bandId}`}>{typeof item.score === 'number' ? item.score : '—'}</span></td>
                    <td>{item.issueCount ?? 0}</td>
                    <td>{complianceLevel(item.score)}</td>
                    <td>{formatWhen(item.finishedAt || item.createdAt)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <HistoryPagination page={currentPage} pageCount={pageCount} onChange={setPage} />
      </section>
    </div>
  )
}

function HistoryPagination({ page, pageCount, onChange }) {
  if (pageCount <= 1) return null

  const windowStart = Math.max(1, page - 2)
  const windowEnd = Math.min(pageCount, windowStart + 4)
  const pages = []
  for (let number = windowStart; number <= windowEnd; number += 1) pages.push(number)

  return (
    <nav className="pagination history-pagination" aria-label="Scan history pages">
      <button type="button" className="page-btn" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Previous
      </button>
      <div className="page-numbers">
        {windowStart > 1 ? (
          <>
            <button type="button" className="page-btn" onClick={() => onChange(1)}>1</button>
            {windowStart > 2 ? <span className="page-ellipsis">…</span> : null}
          </>
        ) : null}
        {pages.map((number) => (
          <button
            key={number}
            type="button"
            className={`page-btn${number === page ? ' is-active' : ''}`}
            aria-current={number === page ? 'page' : undefined}
            onClick={() => onChange(number)}
          >
            {number}
          </button>
        ))}
        {windowEnd < pageCount ? (
          <>
            {windowEnd < pageCount - 1 ? <span className="page-ellipsis">…</span> : null}
            <button type="button" className="page-btn" onClick={() => onChange(pageCount)}>{pageCount}</button>
          </>
        ) : null}
      </div>
      <button type="button" className="page-btn" disabled={page >= pageCount} onClick={() => onChange(page + 1)}>
        Next
      </button>
    </nav>
  )
}
