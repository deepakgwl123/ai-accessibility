import { getRule } from './rules.js';

const FORMATS = ['html', 'css', 'react', 'liquid'];

export function enrichIssues(issues) {
  return (issues || []).map((issue) => enrichIssue(issue));
}

export function enrichIssue(issue) {
  const rule = getRule(issue.id) || ruleFromMessage(issue);
  const before = String(issue.html || '').trim();
  const samples = {};

  for (const format of FORMATS) {
    const rendered = renderTemplate(rule?.templates?.[format], before, issue);
    samples[format] = {
      before: format === 'css' ? '' : before,
      after: rendered,
    };
  }

  const fallbackHelp = readableHelp(issue);
  return {
    ...issue,
    explanation: rule?.explanation || fallbackHelp,
    recommendation: rule?.recommendation || oneLine(fallbackHelp),
    samples,
  };
}

function ruleFromMessage(issue) {
  const text = `${issue?.id || ''} ${issue?.message || ''} ${issue?.impact || ''}`.toLowerCase();
  if (/h67\.2|ignored by assistive technology|marked so that it is ignored/.test(text)) {
    return getRule('H67.2');
  }
  if (/h37|img element missing an alt|missing an alt attribute/.test(text)) {
    return getRule('H37');
  }
  if (/align attributes?|obsolete align|\balign=/.test(text) || (/\balign\b/.test(text) && /attribute/.test(text))) {
    return getRule('align-attribute');
  }
  if (/duplicate id|duplicate-id|f77/.test(text)) {
    return getRule('duplicate-id');
  }
  if (/color-contrast|insufficient contrast|contrast ratio|g18|g145/.test(text)) {
    return getRule('color-contrast');
  }
  if (/target-size|touch target|sufficient size or spacing|24px|44px/.test(text)) {
    return getRule('target-size');
  }
  if (/button-name|empty button|discernible text/.test(text) && /button/.test(text)) {
    return getRule('button-name');
  }
  if (/link-name|empty link|links must have discernible/.test(text)) {
    return getRule('link-name');
  }
  if (/\blabel\b/.test(text) && /form|input|accessible name/.test(text)) {
    return getRule('label');
  }
  if (/inherited foreground colour|bgcolour/.test(text)) return getRule('BGColour');
  if (/inherited background colour|fgcolour/.test(text)) return getRule('FGColour');
  if (/absolutely positioned and the background color|background color can not be determined/.test(text)) {
    return getRule('Abs');
  }
  if (/background image|bgimage/.test(text)) return getRule('BgImage');
  if (/position:\s*fixed|position": fixed|two dimensions/.test(text)) return getRule('C32');
  if (/event handler|available through the keyboard|g90/.test(text)) return getRule('G90');
  if (/heading markup should be used|intended as a heading|h42/.test(text)) return getRule('H42');
  if (/marked up as a list|navigation section|h48/.test(text)) return getRule('H48');
  if (/more than one h1|heading-multiple/.test(text)) return getRule('heading-multiple');
  if (/no href, id or name|placeholder|anchor element found with link content/.test(text)) {
    return getRule('Placeholder');
  }
  return null;
}

function readableHelp(issue) {
  const message = oneLine(issue?.message || '');
  if (message) return message;
  const impact = oneLine(issue?.impact || '');
  if (impact && !/^WCAG\d/i.test(impact)) return impact;
  return '';
}

function renderTemplate(template, before, issue) {
  if (!template) return '';
  try {
    const value = typeof template === 'function' ? template(before, issue) : template;
    return String(value || '').trim();
  } catch {
    return '';
  }
}

function oneLine(value) {
  return String(value || '').replace(/\s+/g, ' ').trim().slice(0, 180);
}
