import { useMemo } from 'react'

export default function FixPanel({ issue, compact = false, hideCode = false }) {
  const htmlSample = issue.samples?.html
  const cssSample = issue.samples?.css
  const htmlAfter = htmlSample?.after || ''
  const cssAfter = cssSample?.after || ''
  const before = htmlSample?.before || issue.html || ''
  const after = htmlAfter || cssAfter
  const afterIsCss = !htmlAfter && Boolean(cssAfter)
  const explanation = issue.explanation || issue.impact || issue.message || ''
  const recommendation = issue.recommendation || 'Review the failing element and apply the smallest accessibility fix.'
  const highlightedAfter = useMemo(
    () => (afterIsCss ? after : highlightAdditions(before, after)),
    [before, after, afterIsCss],
  )
  const sameAdvice = normalizeText(explanation) === normalizeText(recommendation)

  return (
    <div className={`fix-panel${compact ? ' is-compact' : ''}`}>
      {issue.thirdParty ? (
        <p className="third-party-note" role="note">
          <span className="badge badge-third-party">Third-party</span>
          {' '}
          Likely from {issue.thirdPartyVendor || 'an external app or plugin'} — your theme/page code may not own this fix.
        </p>
      ) : null}
      <div className="fix-copy">
        <div className="fix-block">
          <h4>What this means</h4>
          <p>{explanation}</p>
        </div>
        {!sameAdvice ? (
          <div className="fix-block is-recommend">
            <h4>Recommended fix</h4>
            <p>{recommendation}</p>
          </div>
        ) : null}
      </div>

      {hideCode ? null : (
        <div className="fix-columns">
          <div className="code-pane">
            <h4>Before</h4>
            {before ? (
              <pre><code>{before}</code></pre>
            ) : (
              <p className="fix-empty">No sample HTML for this issue.</p>
            )}
          </div>
          <div className="code-pane after-pane">
            <h4>{afterIsCss ? 'After (CSS)' : 'After'}</h4>
            {after ? (
              <pre><code>{highlightedAfter}</code></pre>
            ) : (
              <p className="fix-empty">No sample fix for this issue.</p>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

function normalizeText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().toLowerCase()
}

/**
 * Highlight text present in `after` but not aligned in `before` with a yellow mark.
 */
export function highlightAdditions(before, after) {
  if (!after) return null
  if (!before || before === after) return after

  const beforeTokens = tokenize(before)
  const afterTokens = tokenize(after)
  const lcs = longestCommonSubsequence(beforeTokens, afterTokens)
  const nodes = []
  let lcsIndex = 0
  let buffer = ''

  function flushPlain() {
    if (!buffer) return
    nodes.push(buffer)
    buffer = ''
  }

  afterTokens.forEach((token, index) => {
    if (lcsIndex < lcs.length && token === lcs[lcsIndex]) {
      flushPlain()
      buffer += token
      lcsIndex += 1
      return
    }
    flushPlain()
    nodes.push(
      <mark key={`add-${index}`} className="code-highlight">
        {token}
      </mark>,
    )
  })
  flushPlain()

  return nodes.length ? nodes : after
}

function tokenize(value) {
  // Split tags/attributes finely so only newly added pieces get highlighted —
  // not the entire <img ...> when one attribute changes.
  const source = String(value)
  const tokens = []
  const re = /(\s+)|(\/?>)|(<\/?[a-zA-Z][\w:-]*)|([\w:-]+)=("[^"]*"|'[^']*'|[^\s>]+)|(https?:\/\/\S+)|([^\s<]+)/g
  let match
  while ((match = re.exec(source))) {
    const token = match[0]
    const attr = token.match(/^([\w:-]+)=(["'])([\s\S]*)\2$/i)
    if (attr && /^style$/i.test(attr[1])) {
      tokens.push(`${attr[1]}=${attr[2]}`)
      const chunks = String(attr[3]).split(/(;)/)
      for (const chunk of chunks) {
        if (chunk !== '') tokens.push(chunk)
      }
      tokens.push(attr[2])
      continue
    }
    tokens.push(token)
  }
  return tokens.length ? tokens : [source]
}

function longestCommonSubsequence(a, b) {
  const rows = a.length
  const cols = b.length
  const dp = Array.from({ length: rows + 1 }, () => Array(cols + 1).fill(0))
  for (let i = 1; i <= rows; i += 1) {
    for (let j = 1; j <= cols; j += 1) {
      if (a[i - 1] === b[j - 1]) dp[i][j] = dp[i - 1][j - 1] + 1
      else dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1])
    }
  }

  const result = []
  let i = rows
  let j = cols
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      result.push(a[i - 1])
      i -= 1
      j -= 1
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i -= 1
    } else {
      j -= 1
    }
  }
  return result.reverse()
}
