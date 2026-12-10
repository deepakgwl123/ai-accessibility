import { categorizeIssue } from './categorize.js';

export async function runKeyboardChecks(page, pageUrl) {
  const trace = {
    steps: [],
    anyVisibleFocus: false,
    knownInTabOrder: false,
    reachedKnown: false,
    hiddenSteps: [],
    dialogs: [],
  };

  try {
    await page.evaluate(installFocusProbe);
    trace.knownInTabOrder = await page.evaluate(() => window.__auditKnownInTabOrder());
    await page.evaluate(() => {
      const active = document.activeElement;
      if (active && active !== document.body && active !== document.documentElement) active.blur();
    });

    let previous = '';
    let repeats = 0;
    for (let index = 0; index < 40; index += 1) {
      await page.keyboard.press('Tab');
      const step = await page.evaluate(() => window.__auditReadFocus());
      if (!step || step.tag === 'body' || step.tag === 'html') break;
      if (step.selector && step.selector === previous) {
        repeats += 1;
        if (repeats >= 2) break;
      } else {
        repeats = 0;
        previous = step.selector;
      }
      if (step.selector && trace.steps.some((item) => item.selector === step.selector)) break;
      trace.steps.push(step);
      if (step.visibleFocus) trace.anyVisibleFocus = true;
      if (step.known) trace.reachedKnown = true;
      if (step.hidden) trace.hiddenSteps.push(step);
    }

    trace.dialogs = await checkDialogs(page);
  } finally {
    await page.evaluate(() => {
      delete window.__auditReadFocus;
      delete window.__auditKnownInTabOrder;
      delete window.__auditSelector;
    }).catch(() => {});
  }

  return {
    issues: keyboardIssues(trace, pageUrl),
    focused: trace.steps.map((step) => step.selector).filter(Boolean),
  };
}

export function keyboardIssues(trace, pageUrl) {
  const issues = [];
  const steps = trace?.steps || [];

  if (steps.length && !trace.anyVisibleFocus) {
    issues.push(makeIssue({
      id: 'focus-visible',
      wcag: ['2.4.7'],
      severity: 'Serious',
      selector: steps[0].selector,
      html: steps[0].html,
      pageUrl,
      message: 'Keyboard focus is not visible.',
      impact: `Tab moved through ${steps.length} controls and none showed an outline, shadow, or other focus style. Focused: ${listSelectors(steps)}.`,
    }));
  }

  if (trace?.knownInTabOrder && !trace?.reachedKnown) {
    issues.push(makeIssue({
      id: 'focus-order',
      wcag: ['2.4.1', '2.4.3'],
      severity: 'Serious',
      selector: steps[0]?.selector || 'body',
      html: steps[0]?.html || '<body>',
      pageUrl,
      message: 'Tab never reached the skip link, main region, or first button.',
      impact: steps.length
        ? `Focus left the expected loop. Focused: ${listSelectors(steps)}.`
        : 'The page has a primary control in the tab order, and Tab did not reach it.',
    }));
  }

  const seenHidden = new Set();
  for (const step of trace?.hiddenSteps || []) {
    const key = `${step.hidden}|${step.selector}`;
    if (seenHidden.has(key)) continue;
    seenHidden.add(key);
    const aria = step.hidden === 'aria-hidden';
    issues.push(makeIssue({
      id: aria ? 'aria-hidden-focus' : 'hidden-focus',
      wcag: ['2.4.3', '4.1.2'],
      severity: 'Critical',
      selector: step.selector,
      html: step.html,
      pageUrl,
      message: aria
        ? 'Focus landed inside aria-hidden content.'
        : 'Focus landed on an element that is not displayed.',
      impact: aria
        ? 'Remove aria-hidden from this control, or take it out of the tab order.'
        : 'Do not place keyboard focus on content with display: none or visibility: hidden.',
    }));
  }

  for (const dialog of trace?.dialogs || []) {
    if (!dialog.opened) continue;
    if (!dialog.focusInside) {
      issues.push(makeIssue({
        id: 'dialog-focus',
        wcag: ['2.4.3'],
        severity: 'Serious',
        selector: dialog.selector,
        html: dialog.html,
        pageUrl,
        message: 'Opening this dialog or menu did not move focus inside it.',
        impact: 'Move focus to the dialog or menu when it opens.',
      }));
      continue;
    }
    if (dialog.trapped) {
      issues.push(makeIssue({
        id: 'focus-trap',
        wcag: ['2.1.2'],
        severity: 'Critical',
        selector: dialog.selector,
        html: dialog.html,
        pageUrl,
        message: 'Escape did not release focus from this dialog or menu.',
        impact: 'Close the dialog on Escape and return focus to the control that opened it.',
      }));
    } else if (!dialog.returned) {
      issues.push(makeIssue({
        id: 'dialog-focus-return',
        wcag: ['2.4.3'],
        severity: 'Serious',
        selector: dialog.selector,
        html: dialog.html,
        pageUrl,
        message: 'Escape did not return focus to the control that opened this dialog or menu.',
        impact: 'Send focus back to the trigger when the dialog or menu closes.',
      }));
    }
  }

  return issues.map((issue, index) => ({ ...issue, nodeIndex: index }));
}

function makeIssue({ id, wcag, severity, selector, html, pageUrl, message, impact }) {
  return {
    id,
    source: 'keyboard',
    wcag,
    category: categorizeIssue({ id, wcag, message }),
    severity,
    selector: selector || '',
    pageUrl,
    message,
    impact,
    html: html || '',
    helpUrl: '',
    nodeIndex: 0,
  };
}

function listSelectors(steps) {
  return steps.map((step) => step.selector).filter(Boolean).slice(0, 8).join(', ');
}

async function checkDialogs(page) {
  const triggers = await page.evaluate(() => {
    if (typeof window.__auditSelector !== 'function') return [];
    const found = [];
    for (const el of document.querySelectorAll('button, [role="button"], a[aria-haspopup]')) {
      if (found.length >= 3) break;
      const popup = (el.getAttribute('aria-haspopup') || '').toLowerCase();
      const controlled = document.getElementById(el.getAttribute('aria-controls') || '');
      const role = (controlled?.getAttribute('role') || '').toLowerCase();
      const dialogLike = popup === 'dialog' || popup === 'menu' || role === 'dialog' || role === 'menu' || role === 'alertdialog';
      if (!dialogLike) continue;
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden') continue;
      found.push(window.__auditSelector(el));
    }
    return found;
  });

  const results = [];
  for (const selector of triggers) {
    const result = { selector, opened: false, focusInside: false, returned: false, trapped: false, html: '' };
    try {
      const startUrl = page.url();
      await page.locator(selector).first().click({ timeout: 2000 });
      await page.waitForTimeout(150);
      if (page.url() !== startUrl) {
        await page.goBack({ waitUntil: 'domcontentloaded', timeout: 5000 }).catch(() => {});
        continue;
      }
      const state = await page.evaluate((sel) => {
        const trigger = document.querySelector(sel);
        const active = document.activeElement;
        const open = visibleLayer();
        return {
          opened: Boolean(open) || trigger?.getAttribute('aria-expanded') === 'true',
          focusInside: Boolean(open && active && open.contains(active)),
          html: clipNode(trigger),
        };

        function visibleLayer() {
          return [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], [role="menu"], [aria-modal="true"]')].find((node) => {
            const style = getComputedStyle(node);
            return style.display !== 'none' && style.visibility !== 'hidden' && !node.hasAttribute('hidden');
          });
        }

        function clipNode(node) {
          const text = (node?.outerHTML || '').replace(/\s+/g, ' ').trim();
          return text.length > 300 ? `${text.slice(0, 297)}...` : text;
        }
      }, selector);
      result.opened = state.opened;
      result.focusInside = state.focusInside;
      result.html = state.html;
      if (state.opened) {
        await page.keyboard.press('Escape');
        await page.waitForTimeout(100);
        const after = await page.evaluate((sel) => {
          const trigger = document.querySelector(sel);
          const active = document.activeElement;
          const trapped = [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], [role="menu"], [aria-modal="true"]')].some((node) => {
            const style = getComputedStyle(node);
            const visible = style.display !== 'none' && style.visibility !== 'hidden' && !node.hasAttribute('hidden');
            return visible && active && node.contains(active);
          });
          return {
            returned: Boolean(trigger && active && (active === trigger || trigger.contains(active))),
            trapped,
          };
        }, selector);
        result.returned = after.returned;
        result.trapped = after.trapped;
      }
      results.push(result);
    } catch {
      // A trigger that cannot be clicked is not a keyboard failure by itself.
    }
  }
  return results;
}

function installFocusProbe() {
  const cache = new WeakMap();

  function snapshot(el) {
    const style = getComputedStyle(el);
    return {
      outlineStyle: style.outlineStyle,
      outlineWidth: style.outlineWidth,
      outlineColor: style.outlineColor,
      boxShadow: style.boxShadow,
      backgroundColor: style.backgroundColor,
      borderTopWidth: style.borderTopWidth,
      borderTopColor: style.borderTopColor,
      textDecorationLine: style.textDecorationLine,
    };
  }

  function transparent(color) {
    return !color || color === 'transparent' || color === 'rgba(0, 0, 0, 0)';
  }

  function focusVisible(before, after) {
    const width = parseFloat(after.outlineWidth) || 0;
    if (after.outlineStyle !== 'none' && width > 0 && !transparent(after.outlineColor)) return true;
    if (after.boxShadow && after.boxShadow !== 'none' && (!before || before.boxShadow !== after.boxShadow)) return true;
    if (!before) return false;
    if (before.backgroundColor !== after.backgroundColor) return true;
    if (before.borderTopColor !== after.borderTopColor || before.borderTopWidth !== after.borderTopWidth) return true;
    return before.textDecorationLine !== after.textDecorationLine && after.textDecorationLine !== 'none';
  }

  function hiddenReason(el) {
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      if (node.getAttribute('aria-hidden') === 'true') return 'aria-hidden';
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return 'display-none';
    }
    return '';
  }

  function isKnownControl(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.matches('main, [role="main"]')) return true;
    if (el.matches('a[href^="#"]') && /skip|jump to/.test((el.textContent || '').toLowerCase())) return true;
    const firstButton = document.querySelector('button:not([disabled]), [role="button"]:not([aria-disabled="true"])');
    return Boolean(firstButton && firstButton === el);
  }

  window.__auditSelector = function selectorFor(el) {
    if (!(el instanceof Element)) return '';
    if (el.id && document.querySelectorAll(`#${CSS.escape(el.id)}`).length === 1) return `#${CSS.escape(el.id)}`;
    const parts = [];
    let node = el;
    while (node && node.nodeType === 1 && parts.length < 4) {
      let part = node.tagName.toLowerCase();
      if (node.classList.length) {
        part += `.${[...node.classList].slice(0, 2).map((name) => CSS.escape(name)).join('.')}`;
      }
      const parent = node.parentElement;
      if (parent) {
        const same = [...parent.children].filter((child) => child.tagName === node.tagName);
        if (same.length > 1) part += `:nth-of-type(${same.indexOf(node) + 1})`;
      }
      parts.unshift(part);
      node = node.parentElement;
    }
    return parts.join(' > ');
  };

  document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex], [contenteditable="true"]').forEach((el) => {
    if (!cache.has(el)) cache.set(el, snapshot(el));
  });

  window.__auditKnownInTabOrder = () => {
    const nodes = [...document.querySelectorAll('a[href], button, input, select, textarea, summary, [tabindex]')];
    return nodes.filter((el) => {
      if (el.tabIndex < 0 || el.disabled) return false;
      const style = getComputedStyle(el);
      return style.display !== 'none' && style.visibility !== 'hidden';
    }).slice(0, 40).some((el) => isKnownControl(el));
  };

  window.__auditReadFocus = () => {
    const el = document.activeElement;
    if (!(el instanceof Element)) return null;
    const after = snapshot(el);
    return {
      tag: el.tagName.toLowerCase(),
      selector: window.__auditSelector(el),
      html: (el.outerHTML || '').replace(/\s+/g, ' ').trim().slice(0, 300),
      visibleFocus: focusVisible(cache.get(el), after),
      hidden: hiddenReason(el),
      known: isKnownControl(el),
    };
  };
}
