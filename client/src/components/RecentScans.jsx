import { formatWhen } from '../format.js'

export default function RecentScans({ scans, currentId, onOpen }) {
  if (!scans.length) return null

  return (
    <section className="panel recent" aria-labelledby="recent-heading">
      <h2 id="recent-heading">History</h2>
      <ul className="recent-list">
        {scans.map((item) => {
          const label = item.title || item.finalUrl || item.url
          const when = formatWhen(item.finishedAt || item.createdAt)
          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onOpen(item.id)}
                aria-current={item.id === currentId ? 'true' : undefined}
              >
                <span className="recent-copy">
                  <span className="recent-title">{label}</span>
                  <span className="recent-meta">
                    {statusLabel(item.status)}
                    {when ? ` · ${when}` : ''}
                    {typeof item.issueCount === 'number' ? ` · ${item.issueCount} ${item.issueCount === 1 ? 'issue' : 'issues'}` : ''}
                  </span>
                </span>
                <span className="recent-score">
                  {typeof item.score === 'number' ? item.score : item.status === 'done' ? '—' : ''}
                  {typeof item.score === 'number' ? <span className="visually-hidden"> accessibility score</span> : null}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function statusLabel(status) {
  if (status === 'queued') return 'Queued'
  if (status === 'running') return 'Running'
  if (status === 'failed') return 'Failed'
  if (status === 'done') return 'Done'
  return 'Scan'
}
