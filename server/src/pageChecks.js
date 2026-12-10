import { categorizeIssue } from './categorize.js';

const ALLOWED_ROLES = new Set([
  'alert', 'alertdialog', 'application', 'article', 'banner', 'blockquote', 'button', 'caption',
  'cell', 'checkbox', 'code', 'columnheader', 'combobox', 'complementary', 'contentinfo',
  'definition', 'deletion', 'dialog', 'directory', 'document', 'emphasis', 'feed', 'figure',
  'form', 'generic', 'grid', 'gridcell', 'group', 'heading', 'img', 'insertion', 'link', 'list',
  'listbox', 'listitem', 'log', 'main', 'marquee', 'math', 'meter', 'menu', 'menubar', 'menuitem',
  'menuitemcheckbox', 'menuitemradio', 'navigation', 'none', 'note', 'option', 'paragraph',
  'presentation', 'progressbar', 'radio', 'radiogroup', 'region', 'row', 'rowgroup', 'rowheader',
  'scrollbar', 'search', 'searchbox', 'separator', 'slider', 'spinbutton', 'status', 'strong',
  'subscript', 'superscript', 'switch', 'tab', 'table', 'tablist', 'tabpanel', 'term', 'textbox',
  'time', 'timer', 'toolbar', 'tooltip', 'tree', 'treegrid', 'treeitem',
]);

const REQUIRED_PROPS = {
  checkbox: ['aria-checked'],
  combobox: ['aria-expanded'],
  heading: ['aria-level'],
  menuitemcheckbox: ['aria-checked'],
  menuitemradio: ['aria-checked'],
  meter: ['aria-valuenow'],
  radio: ['aria-checked'],
  scrollbar: ['aria-valuenow'],
  slider: ['aria-valuenow'],
  spinbutton: ['aria-valuenow'],
  switch: ['aria-checked'],
  tab: ['aria-selected'],
};

export function inspectPage() {
  const issues = {
    images: [],
    controls: [],
    buttons: [],
    headings: [],
    tabindexes: [],
    clickable: [],
    statusTexts: [],
    aria: [],
  };

  const push = (list, item, limit) => {
    if (list.length >= limit) return;
    list.push(item);
  };

  for (const img of document.querySelectorAll('img')) {
    if (hidden(img)) continue;
    const link = img.closest('a[href], [role="link"]');
    const alt = img.getAttribute('alt');
    push(issues.images, {
      kind: 'img',
      selector: selectorFor(img),
      html: clip(img),
      alt,
      linkedEmpty: Boolean(link && alt !== null && alt.trim() === '' && linkHasOnlyThisImage(link, img)),
    }, 40);
  }

  for (const area of document.querySelectorAll('area')) {
    push(issues.images, {
      kind: 'area',
      selector: selectorFor(area),
      html: clip(area),
      alt: area.getAttribute('alt'),
    }, 40);
  }

  for (const input of document.querySelectorAll('input[type="image" i]')) {
    if (hidden(input)) continue;
    push(issues.images, {
      kind: 'input-image',
      selector: selectorFor(input),
      html: clip(input),
      alt: input.getAttribute('alt'),
    }, 40);
  }

  for (const el of document.querySelectorAll('a[href], button, [role="button"], [role="link"], [role="img"]')) {
    if (hidden(el) || issues.images.length >= 40) continue;
    const style = getComputedStyle(el);
    if (!/url\(/i.test(style.backgroundImage || '')) continue;
    if (el.getAttribute('aria-hidden') === 'true') continue;
    const role = (el.getAttribute('role') || '').toLowerCase();
    if (role === 'presentation' || role === 'none') continue;
    if ((el.innerText || '').trim()) continue;
    if ((el.getAttribute('aria-label') || '').trim()) continue;
    push(issues.images, {
      kind: 'background',
      selector: selectorFor(el),
      html: clip(el),
    }, 40);
  }

  for (const el of document.querySelectorAll('input, select, textarea')) {
    if (hidden(el)) continue;
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    if (['hidden', 'submit', 'button', 'reset', 'image'].includes(type)) continue;
    push(issues.controls, {
      selector: selectorFor(el),
      html: clip(el),
      labeled: hasFieldLabel(el),
    }, 40);
  }

  for (const el of document.querySelectorAll('button, a[href], input[type="button" i], input[type="submit" i], input[type="reset" i], [role="button"], [role="link"]')) {
    if (hidden(el)) continue;
    const tag = el.tagName.toLowerCase();
    const role = (el.getAttribute('role') || '').toLowerCase();
    const kind = tag === 'a' || role === 'link' ? 'link' : 'button';
    push(issues.buttons, {
      kind,
      selector: selectorFor(el),
      html: clip(el),
      name: accessibleName(el),
    }, 40);
  }

  for (const el of document.querySelectorAll('h1, h2, h3, h4, h5, h6')) {
    if (hidden(el)) continue;
    push(issues.headings, {
      selector: selectorFor(el),
      html: clip(el),
      level: Number(el.tagName[1]),
      text: (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim(),
    }, 40);
  }

  for (const el of document.querySelectorAll('[tabindex]')) {
    if (hidden(el)) continue;
    const value = Number(el.getAttribute('tabindex'));
    if (!Number.isFinite(value) || value <= 0) continue;
    push(issues.tabindexes, {
      selector: selectorFor(el),
      html: clip(el),
      tabindex: value,
    }, 20);
  }

  for (const el of document.querySelectorAll('div, span')) {
    if (issues.clickable.length >= 20 || hidden(el)) continue;
    if (el.getAttribute('role') || el.closest('a[href], button, [role="button"], [role="link"]')) continue;
    if (!hasClickHandler(el) || hasKeyHandler(el)) continue;
    push(issues.clickable, {
      selector: selectorFor(el),
      html: clip(el),
    }, 20);
  }

  for (const el of document.querySelectorAll('[class*="error" i], [class*="status" i], [class*="alert" i], [class*="toast" i], [id*="error" i], [id*="status" i]')) {
    if (issues.statusTexts.length >= 15 || hidden(el)) continue;
    if (el.closest('[aria-live], [role="alert"], [role="status"]')) continue;
    const text = (el.innerText || '').replace(/\s+/g, ' ').trim();
    if (!text || text.length > 180) continue;
    if (el.matches('html, body, main, header, footer, nav')) continue;
    push(issues.statusTexts, {
      selector: selectorFor(el),
      html: clip(el),
      text,
    }, 15);
  }

  for (const el of document.querySelectorAll('[role], [aria-labelledby]')) {
    if (issues.aria.length >= 40 || hidden(el)) continue;
    const role = el.getAttribute('role') || '';
    const labelledby = el.getAttribute('aria-labelledby') || '';
    const brokenIds = labelledby.split(/\s+/).filter(Boolean).filter((id) => !document.getElementById(id));
    const attrs = {};
    for (const name of ['aria-checked', 'aria-expanded', 'aria-level', 'aria-selected', 'aria-valuenow']) {
      attrs[name] = el.hasAttribute(name);
    }
    if (!role && !brokenIds.length) continue;
    push(issues.aria, {
      selector: selectorFor(el),
      html: clip(el),
      role,
      brokenIds,
      attrs,
    }, 40);
  }

  return issues;

  function hidden(el) {
    if (el.closest('[hidden], [aria-hidden="true"]')) return true;
    for (let node = el; node && node.nodeType === 1; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (style.display === 'none' || style.visibility === 'hidden') return true;
    }
    return false;
  }

  function linkHasOnlyThisImage(link, img) {
    if ((link.getAttribute('aria-label') || '').trim()) return false;
    const ids = (link.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
    if (ids.some((id) => (document.getElementById(id)?.textContent || '').trim())) return false;
    const text = [...link.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim());
    if (text) return false;
    return link.querySelectorAll('img').length === 1 && link.contains(img);
  }

  function hasFieldLabel(el) {
    if ((el.getAttribute('aria-label') || '').trim()) return true;
    const ids = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
    if (ids.length && ids.every((id) => (document.getElementById(id)?.textContent || '').trim())) return true;
    if (el.labels && [...el.labels].some((label) => (label.innerText || label.textContent || '').trim())) return true;
    const wrap = el.closest('label');
    if (!wrap) return false;
    const clone = wrap.cloneNode(true);
    clone.querySelectorAll('input, select, textarea').forEach((node) => node.remove());
    return Boolean((clone.textContent || '').trim());
  }

  function accessibleName(el) {
    const aria = (el.getAttribute('aria-label') || '').trim();
    if (aria) return aria;
    const ids = (el.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
    const fromIds = ids.map((id) => (document.getElementById(id)?.innerText || document.getElementById(id)?.textContent || '').trim()).filter(Boolean).join(' ');
    if (fromIds) return fromIds;
    const type = (el.getAttribute('type') || '').toLowerCase();
    if (el.tagName === 'INPUT' && ['submit', 'button', 'reset'].includes(type) && (el.value || '').trim()) {
      return el.value.trim();
    }
    const text = (el.innerText || '').replace(/\s+/g, ' ').trim();
    if (text) return text;
    const alts = [...el.querySelectorAll('img[alt]')].map((img) => img.getAttribute('alt').trim()).filter(Boolean);
    return alts.join(' ');
  }

  function hasClickHandler(el) {
    if (el.hasAttribute('onclick') || typeof el.onclick === 'function') return true;
    const key = Object.keys(el).find((name) => name.startsWith('__reactProps$') || name.startsWith('__reactEventHandlers$'));
    const props = key ? el[key] : null;
    return Boolean(props && (props.onClick || props.onClickCapture));
  }

  function hasKeyHandler(el) {
    if (el.hasAttribute('onkeydown') || el.hasAttribute('onkeyup') || el.hasAttribute('onkeypress')) return true;
    if (typeof el.onkeydown === 'function' || typeof el.onkeyup === 'function') return true;
    const key = Object.keys(el).find((name) => name.startsWith('__reactProps$') || name.startsWith('__reactEventHandlers$'));
    const props = key ? el[key] : null;
    return Boolean(props && (props.onKeyDown || props.onKeyUp || props.onKeyPress));
  }

  function selectorFor(el) {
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
  }

  function clip(el) {
    const text = (el.outerHTML || '').replace(/\s+/g, ' ').trim();
    return text.length > 300 ? `${text.slice(0, 297)}...` : text;
  }
}

export function ariaProblems({ role = '', brokenIds = [], attrs = {} }) {
  const invalidRoles = String(role).split(/\s+/).filter(Boolean).filter((token) => !ALLOWED_ROLES.has(token));
  const missingProps = [];
  for (const token of String(role).split(/\s+/).filter(Boolean)) {
    for (const prop of REQUIRED_PROPS[token] || []) {
      if (!attrs[prop]) missingProps.push(prop);
    }
  }
  return {
    invalidRoles,
    missingProps: [...new Set(missingProps)],
    brokenIds: brokenIds.filter(Boolean),
  };
}

export function mapPageFindings(snapshot, pageUrl) {
  const issues = [];
  const data = snapshot || {};

  for (const image of data.images || []) {
    if (image.kind === 'background') {
      issues.push(makeIssue({
        id: 'css-image',
        wcag: ['1.1.1'],
        severity: 'Serious',
        selector: image.selector,
        html: image.html,
        pageUrl,
        message: 'This background image has no text alternative.',
        impact: 'The element has a CSS background image, no visible text, and no accessible name.',
      }));
      continue;
    }

    const missing = image.alt == null;
    const blank = image.alt != null && String(image.alt).trim() === '';
    if (image.kind === 'img' && !missing && !(blank && image.linkedEmpty)) continue;
    if ((image.kind === 'area' || image.kind === 'input-image') && !missing && !blank) continue;

    const id = image.kind === 'area' ? 'area-alt' : image.kind === 'input-image' ? 'input-image-alt' : 'image-alt';
    issues.push(makeIssue({
      id,
      wcag: ['1.1.1'],
      severity: missing ? 'Critical' : 'Serious',
      selector: image.selector,
      html: image.html,
      pageUrl,
      message: blank
        ? 'This linked image is the only content of the link and its alt text is empty.'
        : 'This image is missing a text alternative.',
      impact: blank
        ? 'Add alt text that says where the link goes, or add visible link text.'
        : 'Add an alt attribute that describes the image, or alt="" if it is decorative.',
    }));
  }

  for (const control of data.controls || []) {
    if (control.labeled) continue;
    issues.push(makeIssue({
      id: 'label',
      wcag: ['1.3.1', '4.1.2'],
      severity: 'Serious',
      selector: control.selector,
      html: control.html,
      pageUrl,
      message: 'This form control has no label.',
      impact: 'Add a <label>, aria-label, or aria-labelledby that names the control.',
    }));
  }

  for (const control of data.buttons || []) {
    if (control.name) continue;
    const link = control.kind === 'link';
    issues.push(makeIssue({
      id: link ? 'link-name' : 'button-name',
      wcag: link ? ['2.4.4', '4.1.2'] : ['4.1.2'],
      severity: 'Serious',
      selector: control.selector,
      html: control.html,
      pageUrl,
      message: link ? 'This link has no accessible name.' : 'This button has no accessible name.',
      impact: link
        ? 'Add visible link text or an aria-label that says where the link goes.'
        : 'Add visible text or an aria-label. Icon-only buttons still need a name.',
    }));
  }

  const headings = data.headings || [];
  const h1s = headings.filter((heading) => heading.level === 1);
  if (!h1s.length) {
    issues.push(makeIssue({
      id: 'page-has-heading-one',
      wcag: ['1.3.1', '2.4.6'],
      severity: 'Moderate',
      selector: 'html',
      html: '<html>',
      pageUrl,
      message: 'The page has no h1.',
      impact: 'Add one h1 that describes the page.',
    }));
  }
  if (h1s.length > 1) {
    issues.push(makeIssue({
      id: 'heading-multiple',
      wcag: ['1.3.1', '2.4.6'],
      severity: 'Moderate',
      selector: h1s[1].selector,
      html: h1s[1].html,
      pageUrl,
      message: 'The page has more than one h1.',
      impact: 'Keep a single h1 and use h2–h6 for the sections under it.',
    }));
  }

  let previousLevel = 0;
  for (const heading of headings) {
    if (!heading.text) {
      issues.push(makeIssue({
        id: 'empty-heading',
        wcag: ['1.3.1', '2.4.6'],
        severity: 'Serious',
        selector: heading.selector,
        html: heading.html,
        pageUrl,
        message: 'This heading is empty.',
        impact: 'Give the heading text, or remove it.',
      }));
    }
    if (previousLevel && heading.level > previousLevel + 1) {
      issues.push(makeIssue({
        id: 'heading-order',
        wcag: ['1.3.1'],
        severity: 'Moderate',
        selector: heading.selector,
        html: heading.html,
        pageUrl,
        message: `Heading level skips from h${previousLevel} to h${heading.level}.`,
        impact: 'Use the next heading level so the outline does not skip.',
      }));
    }
    previousLevel = heading.level;
  }

  for (const item of data.tabindexes || []) {
    issues.push(makeIssue({
      id: 'tabindex',
      wcag: ['2.4.3'],
      severity: 'Serious',
      selector: item.selector,
      html: item.html,
      pageUrl,
      message: `This element has tabindex="${item.tabindex}".`,
      impact: 'Remove the positive tabindex so keyboard order follows the page.',
    }));
  }

  for (const item of data.clickable || []) {
    issues.push(makeIssue({
      id: 'click-events-have-key-events',
      wcag: ['2.1.1'],
      severity: 'Serious',
      selector: item.selector,
      html: item.html,
      pageUrl,
      message: 'This element has a click handler but no keyboard handler or role.',
      impact: 'Use a button, or add a role and a key handler so it works from the keyboard.',
    }));
  }

  for (const item of data.statusTexts || []) {
    issues.push(makeIssue({
      id: 'status-message',
      wcag: ['4.1.3'],
      severity: 'Moderate',
      selector: item.selector,
      html: item.html,
      pageUrl,
      message: 'This status or error text is missing a live region.',
      impact: 'Add role="alert" or role="status", or aria-live, so a screen reader announces it.',
    }));
  }

  for (const item of data.aria || []) {
    const problems = ariaProblems(item);
    if (problems.invalidRoles.length) {
      issues.push(makeIssue({
        id: 'aria-roles',
        wcag: ['4.1.2'],
        severity: 'Serious',
        selector: item.selector,
        html: item.html,
        pageUrl,
        message: `The role "${problems.invalidRoles.join(' ')}" is not allowed.`,
        impact: 'Use a role from the ARIA specification, or remove the role attribute.',
      }));
    }
    if (problems.missingProps.length) {
      issues.push(makeIssue({
        id: 'aria-required-attr',
        wcag: ['4.1.2'],
        severity: 'Serious',
        selector: item.selector,
        html: item.html,
        pageUrl,
        message: `The role is missing ${problems.missingProps.join(', ')}.`,
        impact: 'Add the required ARIA property for this role.',
      }));
    }
    if (problems.brokenIds.length) {
      issues.push(makeIssue({
        id: 'aria-labelledby',
        wcag: ['4.1.2', '1.3.1'],
        severity: 'Serious',
        selector: item.selector,
        html: item.html,
        pageUrl,
        message: `aria-labelledby points at a missing id: ${problems.brokenIds.join(', ')}.`,
        impact: 'Point aria-labelledby at an element that exists on the page.',
      }));
    }
  }

  return issues.map((issue, index) => ({ ...issue, nodeIndex: index }));
}

function makeIssue({ id, wcag, severity, selector, html, pageUrl, message, impact }) {
  return {
    id,
    source: 'page',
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
