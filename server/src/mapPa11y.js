import { categorizeIssue } from './categorize.js';

const SEVERITY = {
  error: 'Serious',
  warning: 'Moderate',
  notice: 'Minor',
};

export function wcagFromPa11yCode(code) {
  const match = String(code || '').match(/(?:^|\.)(\d+)_(\d+)_(\d+)(?:\.|$)/);
  if (!match) return [];
  return [`${Number(match[1])}.${Number(match[2])}.${Number(match[3])}`];
}

export function pa11yRuleId(code) {
  const parts = String(code || '').split('.').filter(Boolean);
  if (!parts.length) return 'pa11y';
  const last = parts.at(-1);
  const prev = parts.at(-2);
  // Keep technique suffixes such as H67.2 instead of collapsing to "2".
  if (prev && /^[A-Z]+\d+[A-Z]?$/i.test(prev) && /^\d+[A-Z]?$/i.test(last)) {
    return `${prev}.${last}`;
  }
  return last || 'pa11y';
}

export function mapPa11yIssues(issues, pageUrl) {
  const mapped = [];
  const seen = new Set();

  for (const issue of issues || []) {
    if (!SEVERITY[issue.type]) continue;
    const id = pa11yRuleId(issue.code);
    const selector = issue.selector || '';
    const html = clip(issue.context || '');
    const key = `${id}|${selector}|${html}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const wcag = wcagFromPa11yCode(issue.code);
    const message = cleanMessage(issue.message) || id;
    mapped.push({
      id,
      source: 'pa11y',
      wcag,
      category: categorizeIssue({ id, wcag, message }),
      severity: SEVERITY[issue.type],
      selector,
      pageUrl,
      message,
      impact: message,
      helpCode: issue.code || '',
      html,
      helpUrl: '',
      nodeIndex: mapped.length,
    });
  }

  return mapped;
}

function cleanMessage(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function clip(html) {
  const text = String(html || '').replace(/\s+/g, ' ').trim();
  return text.length > 500 ? `${text.slice(0, 497)}...` : text;
}
