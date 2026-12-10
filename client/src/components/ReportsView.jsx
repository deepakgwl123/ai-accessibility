import { useEffect, useState } from 'react'
import { listReportSnapshots, snapshotReportUrl } from '../api.js'
import { formatWhen, hostLabel, scoreBand } from '../format.js'

export default function ReportsView({ scans, onOpen }) {
  const done = (scans || []).filter((item) => item.status === 'done')
  const [snapshots, setSnapshots] = useState([])
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    let cancelled = false
    listReportSnapshots({ limit: 50 })
      .then((items) => {
        if (!cancelled) {
          setSnapshots(items)
          setLoadError('')
        }
      })
      .catch((error) => {
        if (!cancelled) {
          setSnapshots([])
          setLoadError(error instanceof Error ? error.message : 'Unable to load saved reports.')
        }
      })
    return () => {
      cancelled = true
    }
  }, [done.length])

  return (
    <div className="stack-gap">
      <section className="dash-card">
        <h2>Export finished audits</h2>
        <p className="card-note">
          Download a live Excel report, or save Before Fix and After Fix snapshots so you can compare results.
        </p>
      </section>

      <section className="dash-card table-card">
        <h3 className="section-title">Saved before / after reports</h3>
        {loadError ? <p className="error-copy">{loadError}</p> : null}
        {snapshots.length === 0 && !loadError ? (
          <p className="empty-panel">
            Open a finished scan and use Save baseline / Save after-fix to keep comparison copies.
          </p>
        ) : snapshots.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Website</th>
                  <th scope="col">Phase</th>
                  <th scope="col">Score</th>
                  <th scope="col">Issues</th>
                  <th scope="col">Saved</th>
                  <th scope="col">Download</th>
                </tr>
              </thead>
              <tbody>
                {snapshots.map((item) => {
                  const bandId = scoreBand(item.score)?.id || 'muted'
                  return (
                    <tr key={item.id}>
                      <td>
                        <button type="button" className="table-link" onClick={() => onOpen(item.scanId)}>
                          <strong>{item.title || hostLabel(item.url)}</strong>
                          <span>{item.url}</span>
                        </button>
                      </td>
                      <td>
                        <span className={`saved-report-pill label-${item.label}`}>
                          {item.label === 'after' ? 'After-fix' : 'Baseline'}
                        </span>
                      </td>
                      <td><span className={`score-pill score-${bandId}`}>{item.score ?? '—'}</span></td>
                      <td>{item.issueCount ?? 0}</td>
                      <td>{formatWhen(item.createdAt)}</td>
                      <td className="download-cells">
                        <a className="mini-download" href={snapshotReportUrl(item.id)}>Download Report</a>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      {done.length === 0 ? (
        <p className="empty-panel">Finish a scan first, then download Excel from here.</p>
      ) : (
        <section className="dash-card table-card">
          <h3 className="section-title">Latest scan exports</h3>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Website</th>
                  <th scope="col">Score</th>
                  <th scope="col">Issues</th>
                  <th scope="col">Finished</th>
                  <th scope="col">Downloads</th>
                </tr>
              </thead>
              <tbody>
                {done.map((item) => {
                  const bandId = scoreBand(item.score)?.id || 'muted'
                  return (
                    <tr key={item.id}>
                      <td>
                        <button type="button" className="table-link" onClick={() => onOpen(item.id)}>
                          <strong>{item.title || hostLabel(item.finalUrl || item.url)}</strong>
                          <span>{item.finalUrl || item.url}</span>
                        </button>
                      </td>
                      <td><span className={`score-pill score-${bandId}`}>{item.score ?? '—'}</span></td>
                      <td>{item.issueCount ?? 0}</td>
                      <td>{formatWhen(item.finishedAt)}</td>
                      <td className="download-cells">
                        <a className="mini-download" href={`/api/scans/${item.id}/report.xlsx`}>Download Report</a>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  )
}
