import { complianceLevel, dashboardStats, scoreBand } from '../format.js'

export default function ComplianceView({ scans }) {
  const stats = dashboardStats(scans)
  const band = scoreBand(stats.avgScore)

  return (
    <div className="panel-grid compliance-grid">
      <article className="dash-card">
        <h2>Compliance snapshot</h2>
        <p className="hero-stat">{stats.compliance}</p>
        <p className="card-note">Derived from average Lighthouse accessibility score across finished scans.</p>
        <ul className="plain-list">
          <li>Average score: {stats.avgScore ?? '—'}</li>
          <li>Band: {band?.label || 'No data'}</li>
          <li>Finished reports: {stats.reportsGenerated}</li>
        </ul>
      </article>
      <article className="dash-card">
        <h2>How levels are estimated</h2>
        <ul className="plain-list">
          <li><strong>AAA</strong> — average score 90+</li>
          <li><strong>AA</strong> — average score 70–89</li>
          <li><strong>A</strong> — average score 50–69</li>
          <li><strong>Fail</strong> — average score under 50</li>
        </ul>
        <p className="card-note">
          This is a practical dashboard signal from engine scores and issue volume. It is not a legal certification.
        </p>
        <p className="card-note">Latest estimated level for the workspace: {complianceLevel(stats.avgScore)}.</p>
      </article>
    </div>
  )
}
