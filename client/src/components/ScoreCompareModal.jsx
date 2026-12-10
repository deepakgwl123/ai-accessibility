import { useEffect, useId, useMemo, useState } from 'react'
import { formatWhen, scoreBand } from '../format.js'

const LEVELS = ['Critical', 'Serious', 'Moderate', 'Minor']
const LEVEL_TONE = {
  Critical: 'critical',
  Serious: 'serious',
  Moderate: 'moderate',
  Minor: 'minor',
}

export default function ScoreCompareModal({
  open,
  scans = [],
  currentId = '',
  host = '',
  onClose,
}) {
  const titleId = useId()
  const sorted = useMemo(
    () => [...scans].sort((a, b) => timeValue(a) - timeValue(b)),
    [scans],
  )

  const defaultLeft = useMemo(() => {
    if (sorted.length < 2) return sorted[0]?.id || ''
    const currentIndex = sorted.findIndex((item) => item.id === currentId)
    if (currentIndex > 0) return sorted[currentIndex - 1].id
    return sorted[0].id
  }, [sorted, currentId])

  const defaultRight = useMemo(() => {
    if (sorted.some((item) => item.id === currentId)) return currentId
    return sorted[sorted.length - 1]?.id || ''
  }, [sorted, currentId])

  const [leftId, setLeftId] = useState(defaultLeft)
  const [rightId, setRightId] = useState(defaultRight)

  useEffect(() => {
    if (!open) return undefined
    setLeftId(defaultLeft)
    setRightId(defaultRight)
    const onKey = (event) => {
      if (event.key === 'Escape') onClose?.()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, defaultLeft, defaultRight, onClose])

  if (!open) return null

  const leftPick = sorted.find((item) => item.id === leftId) || null
  const rightPick = sorted.find((item) => item.id === rightId) || null
  const same = leftId && rightId && leftId === rightId
  const { before, after, swapped } = orderByTime(leftPick, rightPick)

  return (
    <div className="compare-modal-backdrop" role="presentation" onClick={onClose}>
      <div
        className="compare-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="compare-modal-head">
          <div>
            <p className="compare-kicker">Accessibility score comparison</p>
            <h2 id={titleId}>{host || 'This website'}</h2>
            <p className="compare-sub">
              Choose any two finished scans. Results always show older → newer.
            </p>
          </div>
          <button type="button" className="ghost-button results-toolbar-btn is-compact" onClick={onClose}>
            Close
          </button>
        </header>

        <div className="compare-pickers">
          <label className="compare-picker">
            <span>Scan A</span>
            <select value={leftId} onChange={(event) => setLeftId(event.target.value)}>
              {sorted.map((item) => (
                <option key={`left-${item.id}`} value={item.id}>
                  {scanOptionLabel(item, currentId)}
                </option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className="compare-swap"
            onClick={() => {
              setLeftId(rightId)
              setRightId(leftId)
            }}
            aria-label="Swap selected scans"
            title="Swap selected scans"
          >
            ⇄
          </button>

          <label className="compare-picker">
            <span>Scan B</span>
            <select value={rightId} onChange={(event) => setRightId(event.target.value)}>
              {sorted.map((item) => (
                <option key={`right-${item.id}`} value={item.id}>
                  {scanOptionLabel(item, currentId)}
                </option>
              ))}
            </select>
          </label>
        </div>

        {same ? (
          <p className="compare-warning">Choose two different scans to compare.</p>
        ) : (
          <CompareResult before={before} after={after} swapped={swapped} currentId={currentId} />
        )}
      </div>
    </div>
  )
}

function CompareResult({ before, after, swapped, currentId }) {
  if (!before || !after) {
    return <p className="compare-warning">Select both scans to see the comparison.</p>
  }

  const scoreDelta = delta(after.score, before.score)
  const issueDelta = delta(after.issueCount, before.issueCount)
  const passDelta = delta(after.checks?.rate, before.checks?.rate)
  const tone = verdictTone(scoreDelta, issueDelta)

  return (
    <div className="compare-result">
      {swapped ? (
        <p className="compare-order-note">
          Ordered by time: older scan is Before, newer scan is After.
        </p>
      ) : null}

      <div className="compare-timeline" aria-label="Before and after scan overview">
        <ScanSide
          label="Before"
          scan={before}
          currentId={currentId}
          side="before"
        />
        <div className="compare-timeline-mid" aria-hidden="true">
          <span className="compare-arrow">→</span>
          <DeltaChip value={scoreDelta} better="up" suffix=" score" />
        </div>
        <ScanSide
          label="After"
          scan={after}
          currentId={currentId}
          side="after"
        />
      </div>

      <div className="compare-summary-grid">
        <MetricCard
          label="Accessibility score"
          before={formatScore(before.score)}
          after={formatScore(after.score)}
          delta={scoreDelta}
          better="up"
        />
        <MetricCard
          label="Total issues"
          before={String(before.issueCount ?? 0)}
          after={String(after.issueCount ?? 0)}
          delta={issueDelta}
          better="down"
        />
        <MetricCard
          label="Pass rate"
          before={formatPass(before.checks)}
          after={formatPass(after.checks)}
          delta={passDelta}
          better="up"
          suffix={passDelta == null ? '' : ' pts'}
        />
      </div>

      <div className="compare-severity">
        <div className="compare-severity-head">
          <h3>Severity breakdown</h3>
          <p>Issue count by level</p>
        </div>
        <ul className="compare-severity-list">
          {LEVELS.map((level) => {
            const a = before.severity?.[level] || 0
            const b = after.severity?.[level] || 0
            const change = b - a
            const max = Math.max(a, b, 1)
            return (
              <li key={level} className={`compare-severity-row tone-${LEVEL_TONE[level]}`}>
                <div className="compare-severity-label">
                  <span>{level}</span>
                  <strong className={changeClass(change, 'down')}>{formatDeltaShort(change)}</strong>
                </div>
                <div className="compare-bars" aria-hidden="true">
                  <div className="compare-bar-track">
                    <span className="compare-bar is-before" style={{ width: `${(a / max) * 100}%` }} />
                  </div>
                  <div className="compare-bar-track">
                    <span className="compare-bar is-after" style={{ width: `${(b / max) * 100}%` }} />
                  </div>
                </div>
                <div className="compare-severity-counts">
                  <span><em>Before</em> {a}</span>
                  <span><em>After</em> {b}</span>
                </div>
              </li>
            )
          })}
        </ul>
      </div>

      <p className="compare-verdict" data-tone={tone}>
        <span className="compare-verdict-mark" aria-hidden="true">
          {tone === 'good' ? '✓' : tone === 'bad' ? '!' : '·'}
        </span>
        {verdictText(scoreDelta, issueDelta)}
      </p>
    </div>
  )
}

function ScanSide({ label, scan, currentId, side }) {
  const band = scoreBand(scan.score)
  const when = formatWhen(scan.finishedAt || scan.createdAt) || 'Unknown time'
  const isCurrent = scan.id === currentId

  return (
    <article className={`compare-side is-${side}`}>
      <div className="compare-side-top">
        <span className="compare-side-badge">{label}</span>
        {isCurrent ? <span className="compare-current-pill">This scan</span> : null}
      </div>
      <div className="compare-side-body">
        <MiniScoreRing score={scan.score} band={band} />
        <div className="compare-side-meta">
          <p className="compare-side-when">{when}</p>
          <p className="compare-side-band">{band?.label || 'No score'}</p>
          <p className="compare-side-issues">{scan.issueCount ?? 0} issues</p>
        </div>
      </div>
    </article>
  )
}

function MiniScoreRing({ score, band }) {
  const value = typeof score === 'number' ? Math.max(0, Math.min(100, score)) : 0
  const radius = 34
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (value / 100) * circumference
  const tone = band?.id || 'muted'

  return (
    <div className={`compare-mini-ring tone-${tone}`} aria-hidden={typeof score !== 'number'}>
      <svg viewBox="0 0 80 80">
        <circle className="compare-ring-track" cx="40" cy="40" r={radius} />
        <circle
          className="compare-ring-value"
          cx="40"
          cy="40"
          r={radius}
          strokeDasharray={circumference}
          strokeDashoffset={typeof score === 'number' ? offset : circumference}
        />
      </svg>
      <div className="compare-mini-ring-copy">
        <strong>{typeof score === 'number' ? score : '—'}</strong>
      </div>
    </div>
  )
}

function MetricCard({ label, before, after, delta, better, suffix = '' }) {
  const tone = changeClass(delta, better)
  return (
    <article className={`compare-metric-card ${tone}`}>
      <h3>{label}</h3>
      <div className="compare-metric-values">
        <div>
          <p className="compare-metric-kicker">Before</p>
          <strong>{before}</strong>
        </div>
        <div className="compare-metric-divider" aria-hidden="true">→</div>
        <div>
          <p className="compare-metric-kicker">After</p>
          <strong>{after}</strong>
        </div>
      </div>
      <DeltaChip value={delta} better={better} suffix={suffix} />
    </article>
  )
}

function DeltaChip({ value, better, suffix = '' }) {
  const tone = changeClass(value, better)
  const arrow = value == null || value === 0 ? '·' : value > 0 ? '↑' : '↓'
  return (
    <p className={`compare-delta-chip ${tone}`}>
      <span aria-hidden="true">{arrow}</span>
      {formatDelta(value, better, suffix)}
    </p>
  )
}

function orderByTime(a, b) {
  if (!a || !b) return { before: a, after: b, swapped: false }
  const ta = timeValue(a)
  const tb = timeValue(b)
  if (tb < ta) return { before: b, after: a, swapped: true }
  return { before: a, after: b, swapped: false }
}

function scanOptionLabel(item, currentId) {
  const when = formatWhen(item.finishedAt || item.createdAt) || 'Unknown time'
  const score = typeof item.score === 'number' ? `Score ${item.score}` : 'No score'
  const issues = `${item.issueCount ?? 0} issues`
  const current = item.id === currentId ? ' · this scan' : ''
  const band = scoreBand(item.score)?.label
  return `${when} — ${score}${band ? ` (${band})` : ''} — ${issues}${current}`
}

function timeValue(item) {
  const raw = item?.finishedAt || item?.createdAt || ''
  const value = Date.parse(raw)
  return Number.isFinite(value) ? value : 0
}

function delta(right, left) {
  if (typeof right !== 'number' || typeof left !== 'number') return null
  return right - left
}

function formatScore(score) {
  return typeof score === 'number' ? String(score) : '—'
}

function formatPass(checks) {
  if (typeof checks?.rate !== 'number') return '—'
  return `${checks.rate}%`
}

function formatDelta(value, better, suffix = '') {
  if (value == null || Number.isNaN(value)) return 'No change data'
  if (value === 0) return 'No change'
  const sign = value > 0 ? '+' : ''
  const tip = (better === 'up' ? value > 0 : value < 0) ? ' improved' : ' worse'
  return `${sign}${value}${suffix}${tip}`
}

function formatDeltaShort(value) {
  if (value == null || Number.isNaN(value) || value === 0) return '0'
  const sign = value > 0 ? '+' : ''
  return `${sign}${value}`
}

function changeClass(value, better) {
  if (value == null || value === 0) return 'is-flat'
  const improved = better === 'up' ? value > 0 : value < 0
  return improved ? 'is-up' : 'is-down'
}

function verdictTone(scoreDelta, issueDelta) {
  const scoreBetter = typeof scoreDelta === 'number' && scoreDelta > 0
  const issuesBetter = typeof issueDelta === 'number' && issueDelta < 0
  if (scoreBetter || issuesBetter) return 'good'
  if ((typeof scoreDelta === 'number' && scoreDelta < 0) || (typeof issueDelta === 'number' && issueDelta > 0)) {
    return 'bad'
  }
  return 'flat'
}

function verdictText(scoreDelta, issueDelta) {
  const scoreBetter = typeof scoreDelta === 'number' && scoreDelta > 0
  const issuesBetter = typeof issueDelta === 'number' && issueDelta < 0
  if (scoreBetter && issuesBetter) {
    return `After scan improved: score ${formatDelta(scoreDelta, 'up')} and issues ${formatDelta(issueDelta, 'down')}.`
  }
  if (scoreBetter) return `Score improved by ${Math.abs(scoreDelta)} point(s) on the after scan.`
  if (issuesBetter) return `Issue count dropped by ${Math.abs(issueDelta)} on the after scan.`
  if (typeof scoreDelta === 'number' && scoreDelta < 0) {
    return `Score dropped by ${Math.abs(scoreDelta)} point(s) on the after scan.`
  }
  if (typeof issueDelta === 'number' && issueDelta > 0) {
    return `Issue count rose by ${issueDelta} on the after scan.`
  }
  return 'No clear improvement or regression between the selected scans.'
}
