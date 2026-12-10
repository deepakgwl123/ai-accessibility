import { categorizeIssue } from './categorize.js';

export function severityFromWeight(weight) {
  if (typeof weight !== 'number') return 'Serious';
  if (weight >= 10) return 'Critical';
  if (weight >= 7) return 'Serious';
  if (weight >= 3) return 'Moderate';
  return 'Minor';
}

export function mapLighthouse(lhr, pageUrl) {
  const scoreRaw = lhr?.categories?.accessibility?.score;
  const score = typeof scoreRaw === 'number' ? Math.round(scoreRaw * 100) : null;
  const refs = new Map();
  for (const ref of lhr?.categories?.accessibility?.auditRefs || []) {
    refs.set(ref.id, ref);
  }

  const issues = [];
  const seen = new Set();
  for (const [id, ref] of refs) {
    const audit = lhr.audits?.[id];
    if (!audit || !isFailedAudit(audit)) continue;
    const nodes = nodesFromAudit(audit);
    const rows = nodes.length ? nodes : [{ selector: '', html: '', explanation: '' }];
    rows.forEach((node, index) => {
      const html = clip(node.html);
      const selector = node.selector || '';
      const key = `${id}|${selector}|${html}`;
      if (seen.has(key)) return;
      seen.add(key);
      const message = audit.title || id;
      issues.push({
        id,
        source: 'lighthouse',
        wcag: [],
        category: categorizeIssue({ id, message, group: ref.group || '' }),
        severity: severityFromWeight(ref.weight),
        selector,
        pageUrl,
        message,
        impact: plainText(node.explanation || audit.description || ''),
        html,
        helpUrl: firstUrl(audit.description),
        nodeIndex: index,
      });
    });
  }

  return { score, issues };
}

function isFailedAudit(audit) {
  const mode = audit.scoreDisplayMode;
  if (mode === 'manual' || mode === 'notApplicable' || mode === 'informative' || mode === 'error') return false;
  return typeof audit.score === 'number' && audit.score < 1;
}

function nodesFromAudit(audit) {
  const items = audit.details?.items || [];
  const nodes = [];
  for (const item of items) {
    const node = item?.node && typeof item.node === 'object' ? item.node : null;
    if (!node) continue;
    nodes.push({
      selector: typeof node.selector === 'string' ? node.selector : '',
      html: node.snippet || node.nodeLabel || '',
      explanation: node.explanation || '',
    });
  }
  return nodes;
}

function plainText(value) {
  return String(value || '')
    .replace(/\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g, '$1')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function firstUrl(value) {
  const match = String(value || '').match(/https?:\/\/[^\s)]+/);
  return match ? match[0] : '';
}

function clip(html) {
  const text = String(html || '').replace(/\s+/g, ' ').trim();
  return text.length > 500 ? `${text.slice(0, 497)}...` : text;
}
