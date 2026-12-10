const SEVERITY_RANK = { Critical: 0, Serious: 1, Moderate: 2, Minor: 3 };

export function mergeIssues(groups) {
  const merged = [];
  for (const group of groups) {
    for (const issue of group || []) {
      if (merged.some((existing) => isDuplicate(issue, existing))) continue;
      merged.push(issue);
    }
  }

  merged.sort((a, b) => {
    const bySeverity = (SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9);
    if (bySeverity !== 0) return bySeverity;
    return a.id.localeCompare(b.id) || a.selector.localeCompare(b.selector);
  });
  return merged;
}

function isDuplicate(candidate, existing) {
  const sameId = normalize(candidate.id) !== '' && normalize(candidate.id) === normalize(existing.id);
  const selectorA = normalize(candidate.selector);
  const selectorB = normalize(existing.selector);
  const sameSelector = selectorA === selectorB;
  const sharedWcag = (candidate.wcag || []).some((criterion) => (existing.wcag || []).includes(criterion));

  if (sameId && sameSelector) return true;
  if (sharedWcag && sameSelector && selectorA) return true;
  if (sharedWcag && isPageLevel(selectorA) && isPageLevel(selectorB)) return true;
  if ((sameId || sharedWcag) && htmlOverlaps(candidate.html, existing.html)) return true;
  return false;
}

function isPageLevel(selector) {
  return /^(html|head|body|title)(\s*>\s*(html|head|body|title))*$/.test(selector);
}

function htmlOverlaps(left, right) {
  const a = normalize(left);
  const b = normalize(right);
  if (a.length < 16 || b.length < 16) return false;
  return a.includes(b) || b.includes(a);
}

function normalize(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().toLowerCase();
}
