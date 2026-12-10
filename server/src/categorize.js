const IMAGE_RULES = new Set([
  'image-alt',
  'input-image-alt',
  'area-alt',
  'svg-img-alt',
  'role-img-alt',
  'object-alt',
  'image-redundant-alt',
  'css-image',
]);

const KEYBOARD_RULES = new Set([
  'focus-visible',
  'focus-order',
  'dialog-focus',
  'dialog-focus-return',
  'focus-trap',
  'hidden-focus',
  'aria-hidden-focus',
  'click-events-have-key-events',
  'tabindex',
  'bypass',
  'skip-link',
]);

const STRUCTURE_RULES = new Set([
  'document-title',
  'html-has-lang',
  'html-lang-valid',
  'html-xml-lang-mismatch',
  'valid-lang',
  'landmark-one-main',
  'region',
  'duplicate-id',
  'duplicate-id-active',
  'duplicate-id-aria',
  'frame-title',
]);

const GROUP_CATEGORIES = {
  'a11y-color-contrast': 'color',
  'a11y-aria': 'aria',
  'a11y-language': 'structure',
  'a11y-names-labels': 'screen-reader',
  'a11y-navigation': 'keyboard',
  'a11y-tables-lists': 'structure',
  'a11y-best-practices': 'structure',
};

export function categorizeIssue({ id = '', tags = [], wcag = [], message = '', group = '' }) {
  return categoryFromAxe(id, tags) || categoryFromText({ id, wcag, message, group }) || 'other';
}

function categoryFromAxe(id, tags) {
  const tagSet = new Set(tags);
  if (KEYBOARD_RULES.has(id) || tagSet.has('cat.keyboard') || tagSet.has('cat.focus')) return 'keyboard';
  if (id === 'status-message') return 'screen-reader';
  if (tagSet.has('cat.color') || id.includes('color-contrast')) return 'color';
  if (IMAGE_RULES.has(id)) return 'images';
  if (tagSet.has('cat.forms') || id === 'label' || id === 'select-name' || id === 'autocomplete-valid') return 'forms';
  if (id.startsWith('heading') || id === 'page-has-heading-one' || id === 'empty-heading') return 'headings';
  if (id === 'button-name' || id === 'input-button-name' || id === 'link-name' || id === 'nested-interactive') {
    return 'buttons';
  }
  if (STRUCTURE_RULES.has(id) || tagSet.has('cat.structure') || tagSet.has('cat.semantics') || tagSet.has('cat.language')) {
    return 'structure';
  }
  if (tagSet.has('cat.aria') || id.startsWith('aria-')) return 'aria';
  if (tagSet.has('cat.text-alternatives')) return 'images';
  if (tagSet.has('cat.name-role-value')) return 'screen-reader';
  return null;
}

function categoryFromText({ id, wcag, message, group }) {
  const criteria = new Set(wcag || []);
  const text = `${id} ${message}`.toLowerCase();

  if (criteria.has('1.4.3') || criteria.has('1.4.11') || text.includes('contrast ratio') || text.includes('color-contrast')) {
    return 'color';
  }
  if (criteria.has('1.1.1') || /\balt\b|alternative text|image-alt/.test(text)) return 'images';
  if (criteria.has('2.4.6') || text.includes('heading')) return 'headings';
  if (id.startsWith('aria-') || text.includes('aria-') || text.includes('invalid role')) return 'aria';
  if (
    criteria.has('2.1.1') || criteria.has('2.1.2') || criteria.has('2.4.7') || criteria.has('2.4.3') ||
    /keyboard|focus visible|tabindex|skip link/.test(text)
  ) {
    return 'keyboard';
  }
  if (criteria.has('3.3.2') || criteria.has('1.3.5') || /\blabel\b|form field|fieldset/.test(text)) return 'forms';
  if (
    criteria.has('2.4.4') || criteria.has('2.4.9') || criteria.has('2.5.3') ||
    /button|link name|empty link|click here/.test(text)
  ) {
    return 'buttons';
  }
  if (criteria.has('4.1.2') || /accessible name|screen reader|live region/.test(text)) return 'screen-reader';
  if (
    criteria.has('3.1.1') || criteria.has('3.1.2') || criteria.has('2.4.2') || criteria.has('1.3.1') ||
    /language|lang attribute|landmark|duplicate id|document title|page title/.test(text)
  ) {
    return 'structure';
  }
  return GROUP_CATEGORIES[group] || null;
}
