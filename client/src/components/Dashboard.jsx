import {
  complianceLevel,
  dashboardStats,
  formatWhen,
  hostLabel,
  scoreBand,
} from '../format.js'

export default function Dashboard({ scans, onNavigate, onOpenScan, selectedId }) {
  const stats = dashboardStats(scans)
  const totalSeverity = Object.values(stats.severity).reduce((sum, value) => sum + value, 0) || 1
  const band = scoreBand(stats.avgScore)

  return (
    <div className="dashboard">
      <section className="metric-grid" aria-label="Key metrics">
        <MetricCard label="Websites Scanned" value={stats.websitesScanned} hint="Unique finished URLs" tone="blue" />
        <MetricCard label="Total Issues" value={stats.totalIssues} hint="Across finished scans" tone="rose" />
        <MetricCard label="WCAG Compliance" value={stats.compliance} hint="WCAG 2.2 AA" tone="teal" />
        <MetricCard label="Reports Generated" value={stats.reportsGenerated} hint="Finished audits" tone="violet" />
      </section>

      <section className="panel-grid">
        <article className="dash-card score-card">
          <h2>Overall Accessibility Score</h2>
          <div className="score-layout">
            <ScoreRing score={stats.avgScore} label={band?.label || 'No data'} />
            <div className="wcag-stack">
              <WcagRow label="WCAG 2.0" level={stats.compliance} />
              <WcagRow label="WCAG 2.1" level={stats.compliance} />
              <WcagRow label="WCAG 2.2" level={stats.compliance} />
              <p className="score-note">
                {typeof stats.avgScore === 'number'
                  ? stats.avgScore >= 70
                    ? 'The latest audits meet WCAG Level AA with remaining issues to clear.'
                    : 'The latest audits need more work before Level AA looks stable.'
                  : 'Run a scan to populate the accessibility score and compliance summary.'}
              </p>
            </div>
          </div>
        </article>

        <article className="dash-card">
          <h2>Issues by Severity</h2>
          <div className="severity-grid">
            {['Critical', 'Serious', 'Moderate', 'Minor'].map((level) => (
              <div key={level} className={`severity-tile severity-${level.toLowerCase()}`}>
                <span>{level}</span>
                <strong>{stats.severity[level]}</strong>
              </div>
            ))}
          </div>
          <div className="severity-bar" aria-hidden="true">
            {['Critical', 'Serious', 'Moderate', 'Minor'].map((level) => (
              <span
                key={level}
                className={`bar-${level.toLowerCase()}`}
                style={{ width: `${(stats.severity[level] / totalSeverity) * 100}%` }}
              />
            ))}
          </div>
        </article>

        <article className="dash-card trend-card">
          <h2>Accessibility Score Trend</h2>
          <TrendChart points={stats.trend} />
        </article>
      </section>

      <section className="dash-card table-card">
        <div className="card-head">
          <h2>Recent Scans</h2>
          <button type="button" className="text-link" onClick={() => onNavigate('history')}>View all</button>
        </div>
        {stats.recent.length === 0 ? (
          <p className="empty-inline">No scans yet. Start with Website Scanner.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th scope="col">Website</th>
                  <th scope="col">Score</th>
                  <th scope="col">Issues</th>
                  <th scope="col">Compliance</th>
                  <th scope="col">Scanned On</th>
                </tr>
              </thead>
              <tbody>
                {stats.recent.map((item) => {
                  const score = item.score
                  const bandId = scoreBand(score)?.id || 'muted'
                  return (
                    <tr key={item.id} className={item.id === selectedId ? 'is-selected' : undefined}>
                      <td>
                        <button type="button" className="table-link" onClick={() => onOpenScan(item.id)}>
                          <strong>{item.title || hostLabel(item.finalUrl || item.url)}</strong>
                          <span>{item.finalUrl || item.url}</span>
                        </button>
                      </td>
                      <td>
                        <span className={`score-pill score-${bandId}`}>
                          {typeof score === 'number' ? score : item.status === 'failed' ? 'Fail' : '—'}
                        </span>
                      </td>
                      <td>{item.issueCount ?? 0}</td>
                      <td>{complianceLevel(score)}</td>
                      <td>{formatWhen(item.finishedAt || item.createdAt) || item.status}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="quick-actions" aria-label="Quick actions">
        <button type="button" className="action-tile action-blue" onClick={() => onNavigate('scanner')}>
          <strong>Start New Scan</strong>
          <span>Audit a public page now</span>
        </button>
        <button type="button" className="action-tile action-green" onClick={() => onNavigate('downloads')}>
          <strong>Download Report</strong>
          <span>Export Excel summary</span>
        </button>
        <button type="button" className="action-tile action-amber" onClick={() => onNavigate('compliance')}>
          <strong>Check WCAG Compliance</strong>
          <span>Review Level A / AA signals</span>
        </button>
      </section>
    </div>
  )
}

function MetricCard({ label, value, hint, tone }) {
  return (
    <article className={`metric-card tone-${tone}`}>
      <p>{label}</p>
      <strong>{value}</strong>
      <span>{hint}</span>
    </article>
  )
}

function WcagRow({ label, level }) {
  const ok = level === 'AA' || level === 'AAA'
  return (
    <div className="wcag-row">
      <span>{label}</span>
      <span className={`wcag-badge${ok ? ' is-ok' : ''}`}>{level}</span>
    </div>
  )
}

function ScoreRing({ score, label }) {
  const value = typeof score === 'number' ? score : 0
  const radius = 54
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (value / 100) * circumference

  return (
    <div className="score-ring" role="img" aria-label={typeof score === 'number' ? `Score ${score} out of 100, ${label}` : 'No score yet'}>
      <svg viewBox="0 0 140 140" aria-hidden="true">
        <circle cx="70" cy="70" r={radius} className="ring-track" />
        <circle
          cx="70"
          cy="70"
          r={radius}
          className="ring-value"
          style={{ strokeDasharray: `${circumference} ${circumference}`, strokeDashoffset: offset }}
        />
      </svg>
      <div className="ring-copy">
        <strong>{typeof score === 'number' ? `${score}/100` : '—'}</strong>
        <span>{label}</span>
      </div>
    </div>
  )
}

function TrendChart({ points }) {
  if (!points.length) {
    return <p className="empty-inline">Score trend appears after a few finished scans.</p>
  }

  const width = 420
  const height = 180
  const pad = 24
  const min = Math.min(50, ...points.map((point) => point.score))
  const max = Math.max(100, ...points.map((point) => point.score))
  const coords = points.map((point, index) => {
    const x = pad + (index / Math.max(points.length - 1, 1)) * (width - pad * 2)
    const y = height - pad - ((point.score - min) / (max - min || 1)) * (height - pad * 2)
    return { ...point, x, y }
  })
  const line = coords.map((point, index) => `${index === 0 ? 'M' : 'L'}${point.x},${point.y}`).join(' ')

  return (
    <div className="trend-chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Accessibility score trend">
        <path d={line} className="trend-line" />
        {coords.map((point) => (
          <circle key={point.id} cx={point.x} cy={point.y} r="4" className="trend-dot" />
        ))}
      </svg>
      <div className="trend-labels">
        {coords.map((point) => <span key={point.id}>{point.label}</span>)}
      </div>
    </div>
  )
}
