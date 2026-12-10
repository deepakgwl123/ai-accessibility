/**
 * Rule-based explanations and fix templates.
 * Templates only change the failing attribute, label, heading level, or contrast value.
 */

function attr(html, name, value) {
  const source = String(html || '').trim();
  if (!source) return '';
  const pattern = new RegExp(`\\s${name}\\s*=\\s*(["'])[\\s\\S]*?\\1`, 'i');
  if (pattern.test(source)) return source.replace(pattern, ` ${name}=${JSON.stringify(value)}`);
  return source.replace(/^<([a-z0-9-]+)/i, `<$1 ${name}=${JSON.stringify(value)}`);
}

function setTag(html, tag) {
  const source = String(html || '').trim();
  if (!source) return `<${tag}></${tag}>`;
  return source
    .replace(/^<\s*h[1-6]/i, `<${tag}`)
    .replace(/<\/\s*h[1-6]\s*>/i, `</${tag}>`);
}

function forToHtmlFor(html) {
  return String(html || '').replace(/\sfor=/gi, ' htmlFor=');
}

function selfClosingToJsx(html) {
  return String(html || '')
    .replace(/\sclass=/gi, ' className=')
    .replace(/\sfor=/gi, ' htmlFor=')
    .replace(/<(img|input|area|br|hr)([^>]*?)(?<!\/)\s*>/gi, '<$1$2 />');
}

function labelAround(html, text = 'Label') {
  const source = String(html || '').trim() || '<input>';
  if (/^<label[\s>]/i.test(source)) return source;
  return `<label>${text} ${source}</label>`;
}

function buttonText(html, text = 'Button label') {
  const source = String(html || '').trim();
  if (!source) return `<button type="button">${text}</button>`;
  if (/aria-label=/i.test(source)) return attr(source, 'aria-label', text);
  if (/<\/button>/i.test(source)) {
    return source.replace(/>\s*<\/button>/i, `>${text}</button>`);
  }
  return attr(source, 'aria-label', text);
}

function linkText(html, text = 'Link purpose') {
  const source = String(html || '').trim();
  if (!source) return `<a href="#">${text}</a>`;
  if (/aria-label=/i.test(source)) return attr(source, 'aria-label', text);
  if (/<\/a>/i.test(source)) {
    return source.replace(/>\s*<\/a>/i, `>${text}</a>`);
  }
  return attr(source, 'aria-label', text);
}

function contrastCss(issue) {
  const required = issue?.contrast?.required || '4.5:1';
  const selector = issue?.selector || '.text';
  return `${selector} {\n  /* Raise contrast to at least ${required}. */\n  color: #111111;\n  background-color: #ffffff;\n}`;
}

function focusCss(selector) {
  const target = selector || ':focus-visible';
  return `${target}:focus-visible {\n  outline: 3px solid #0b5fff;\n  outline-offset: 2px;\n}`;
}

function makeIdUnique(html) {
  const source = String(html || '<div id="item">').trim();
  const match = source.match(/\sid\s*=\s*(["'])([^"']*)\1/i);
  const current = match?.[2] || 'item';
  const next = /(?:-unique|-dup|-2)$/i.test(current) ? `${current}-fix` : `${current}-unique`;
  return attr(source, 'id', next);
}

function enlargeTouchTarget(html) {
  let source = String(html || '<button type="button" aria-label="Action"></button>').trim();
  if (/\b(h-[123]|w-[123]|size-[123])\b/.test(source)) {
    source = source
      .replace(/\bh-[123]\b/g, 'min-h-6')
      .replace(/\bw-[123]\b/g, 'min-w-6')
      .replace(/\bsize-[123]\b/g, 'min-h-6 min-w-6');
    if (!/\bp-[2-9]\b/.test(source) && !/\b(px|py|pt|pb|pl|pr)-[2-9]\b/.test(source)) {
      source = source.replace(/\sclass=(["'])([^"']*)\1/i, (all, quote, cls) => ` class=${quote}${cls} p-2${quote}`);
    }
    return source;
  }
  if (/style=/i.test(source)) {
    return source.replace(/style=(["'])([\s\S]*?)\1/i, (all, quote, css) => {
      const next = `${String(css).trim().replace(/;?\s*$/, '')}; min-width: 24px; min-height: 24px;`;
      return `style=${quote}${next}${quote}`;
    });
  }
  return source.replace(/^<([a-z0-9-]+)/i, '<$1 style="min-width: 24px; min-height: 24px"');
}

const TOUCH_TARGET_RULE = {
  explanation: 'Small buttons and links are hard to tap. WCAG 2.2 asks for at least a 24×24 CSS pixel target (larger is better).',
  recommendation: 'Increase the control size or padding to at least 24×24px. For Tailwind, replace h-2 w-2 with min-h-6 min-w-6 and add padding.',
  templates: {
    html: (before) => enlargeTouchTarget(before),
    css: (_before, issue) => `${issue?.selector || 'button'} {\n  min-width: 24px;\n  min-height: 24px;\n  padding: 8px;\n}`,
    react: (before) => selfClosingToJsx(enlargeTouchTarget(before)),
    liquid: (before) => enlargeTouchTarget(before),
  },
};

const IMAGE_ALT_RULE = {
  explanation: 'Images need text alternatives so screen readers can describe them.',
  recommendation: 'Add an alt attribute that states the purpose of the image. Use alt="" for decorative images.',
  templates: {
    html: (before) => attr(before || '<img src="image.jpg">', 'alt', 'Describe the image'),
    css: () => '',
    react: (before) => selfClosingToJsx(attr(before || '<img src="image.jpg">', 'alt', 'Describe the image')),
    liquid: () => `{{ image | image_tag: alt: 'Describe the image' }}`,
  },
};

const DECORATIVE_IMAGE_RULE = {
  explanation: 'This image is marked so assistive technology ignores it (usually alt=""). That is correct only when the image is decorative.',
  recommendation: 'If the image is decorative, keep alt="". If it conveys meaning, replace alt="" with a short description of the image.',
  templates: {
    html: (before) => {
      const source = String(before || '<img src="image.jpg" alt="">').trim();
      if (/alt\s*=\s*(["'])\s*\1/i.test(source)) {
        return source.replace(/alt\s*=\s*(["'])\s*\1/i, 'alt="Describe the image"');
      }
      return attr(source, 'alt', 'Describe the image');
    },
    css: () => '',
    react: (before) => {
      const source = String(before || '<img src="image.jpg" alt="">').trim();
      const fixed = /alt\s*=\s*(["'])\s*\1/i.test(source)
        ? source.replace(/alt\s*=\s*(["'])\s*\1/i, 'alt="Describe the image"')
        : attr(source, 'alt', 'Describe the image');
      return selfClosingToJsx(fixed);
    },
    liquid: () => `{{ image | image_tag: alt: 'Describe the image' }}`,
  },
};

function removeAlignAttribute(html) {
  const source = String(html || '<img src="image.jpg" align="right" alt="">').trim();
  const alignMatch = source.match(/\salign\s*=\s*(["'])([^"']*)\1/i);
  const alignValue = (alignMatch?.[2] || 'right').toLowerCase();
  let next = source.replace(/\s*align\s*=\s*(["'])[^"']*\1/gi, '');
  const styleMap = {
    right: 'float: right;',
    left: 'float: left;',
    center: 'display: block; margin-left: auto; margin-right: auto;',
    middle: 'vertical-align: middle;',
    absmiddle: 'vertical-align: middle;',
    top: 'vertical-align: top;',
    bottom: 'vertical-align: bottom;',
  };
  const css = styleMap[alignValue] || 'vertical-align: middle;';
  if (/style\s*=\s*(["'])([\s\S]*?)\1/i.test(next)) {
    next = next.replace(/style\s*=\s*(["'])([\s\S]*?)\1/i, (_all, quote, cssText) => {
      const cleaned = String(cssText).trim().replace(/;?\s*$/, '');
      return `style=${quote}${cleaned}; ${css}${quote}`;
    });
  } else {
    next = next.replace(/^<([a-z0-9-]+)/i, `<$1 style="${css}"`);
  }
  return next;
}

const ALIGN_ATTRIBUTE_RULE = {
  explanation: 'The HTML align attribute is old and unreliable for assistive technology and modern browsers. Layout should use CSS instead.',
  recommendation: 'Remove the align attribute and use CSS (for example float, margin, or vertical-align) to position the image.',
  templates: {
    html: (before) => removeAlignAttribute(before),
    css: (before, issue) => {
      const selector = issue?.selector || 'img';
      const alignMatch = String(before || '').match(/\salign\s*=\s*(["'])([^"']*)\1/i);
      const alignValue = (alignMatch?.[2] || 'right').toLowerCase();
      if (alignValue === 'right') return `${selector} {\n  float: right;\n}`;
      if (alignValue === 'left') return `${selector} {\n  float: left;\n}`;
      if (alignValue === 'center') {
        return `${selector} {\n  display: block;\n  margin-left: auto;\n  margin-right: auto;\n}`;
      }
      return `${selector} {\n  vertical-align: middle;\n}`;
    },
    react: (before) => selfClosingToJsx(removeAlignAttribute(before)),
    liquid: (before) => removeAlignAttribute(before),
  },
};

export const RULES = {
  'image-alt': IMAGE_ALT_RULE,
  H37: IMAGE_ALT_RULE,
  'H67.2': DECORATIVE_IMAGE_RULE,
  H67: DECORATIVE_IMAGE_RULE,
  'align-attribute': ALIGN_ATTRIBUTE_RULE,
  align: ALIGN_ATTRIBUTE_RULE,
  'input-image-alt': {
    explanation: 'Image inputs need alt text so assistive technology can name the control.',
    recommendation: 'Add an alt attribute that describes the action of the image button.',
    templates: {
      html: (before) => attr(before || '<input type="image">', 'alt', 'Submit'),
      css: () => '',
      react: (before) => selfClosingToJsx(attr(before || '<input type="image">', 'alt', 'Submit')),
      liquid: (before) => attr(before || '<input type="image">', 'alt', 'Submit'),
    },
  },
  'area-alt': {
    explanation: 'Image map areas need alternative text.',
    recommendation: 'Add an alt attribute that describes the linked area.',
    templates: {
      html: (before) => attr(before || '<area>', 'alt', 'Describe the area'),
      css: () => '',
      react: (before) => selfClosingToJsx(attr(before || '<area>', 'alt', 'Describe the area')),
      liquid: (before) => attr(before || '<area>', 'alt', 'Describe the area'),
    },
  },
  label: {
    explanation: 'Form fields need a visible or programmatic label so users know what to enter.',
    recommendation: 'Add a <label>, aria-label, or aria-labelledby that names the control.',
    templates: {
      html: (before) => labelAround(before, 'Email'),
      css: () => '',
      react: (before) => forToHtmlFor(labelAround(before, 'Email').replace('<label>', '<label htmlFor="email">').replace('<input', '<input id="email"')),
      liquid: (before) => `{% assign field_id = 'email' %}\n<label for="{{ field_id }}">Email</label>\n${String(before || '<input>').replace(/id="[^"]*"/i, '').replace(/^<input/i, '<input id="{{ field_id }}"')}`,
    },
  },
  'button-name': {
    explanation: 'Buttons need an accessible name so screen readers can announce their purpose.',
    recommendation: 'Add visible text or an aria-label. Icon-only buttons still need a name.',
    templates: {
      html: (before) => buttonText(before, 'Save'),
      css: () => '',
      react: (before) => selfClosingToJsx(buttonText(before, 'Save')),
      liquid: (before) => buttonText(before, 'Save'),
    },
  },
  'link-name': {
    explanation: 'Links need an accessible name that describes the destination or purpose.',
    recommendation: 'Add visible link text or an aria-label that says where the link goes.',
    templates: {
      html: (before) => linkText(before, 'Read more about accessibility'),
      css: () => '',
      react: (before) => selfClosingToJsx(linkText(before, 'Read more about accessibility')),
      liquid: (before) => linkText(before, 'Read more about accessibility'),
    },
  },
  'heading-order': {
    explanation: 'Heading levels should increase by one so the page outline stays predictable.',
    recommendation: 'Use the next heading level instead of skipping (for example h2 after h1, not h3).',
    templates: {
      html: (before, issue) => {
        const match = /skips from h(\d) to h(\d)/i.exec(issue?.message || '');
        const next = match ? Number(match[1]) + 1 : 2;
        return setTag(before || `<h${next}></h${next}>`, `h${next}`);
      },
      css: () => '',
      react: (before, issue) => {
        const match = /skips from h(\d) to h(\d)/i.exec(issue?.message || '');
        const next = match ? Number(match[1]) + 1 : 2;
        return setTag(before || `<h${next}></h${next}>`, `h${next}`);
      },
      liquid: (before, issue) => {
        const match = /skips from h(\d) to h(\d)/i.exec(issue?.message || '');
        const next = match ? Number(match[1]) + 1 : 2;
        return setTag(before || `<h${next}></h${next}>`, `h${next}`);
      },
    },
  },
  'empty-heading': {
    explanation: 'Empty headings create a confusing outline for screen reader users.',
    recommendation: 'Give the heading text, or remove the empty heading.',
    templates: {
      html: (before) => {
        const tag = (/^<\s*(h[1-6])/i.exec(before || '') || [])[1] || 'h2';
        return setTag(before || `<${tag}></${tag}>`, tag).replace(/>\s*<\/h/i, '>Section title</h');
      },
      css: () => '',
      react: (before) => {
        const tag = (/^<\s*(h[1-6])/i.exec(before || '') || [])[1] || 'h2';
        return setTag(before || `<${tag}></${tag}>`, tag).replace(/>\s*<\/h/i, '>Section title</h');
      },
      liquid: (before) => {
        const tag = (/^<\s*(h[1-6])/i.exec(before || '') || [])[1] || 'h2';
        return setTag(before || `<${tag}></${tag}>`, tag).replace(/>\s*<\/h/i, '>Section title</h');
      },
    },
  },
  'page-has-heading-one': {
    explanation: 'Pages should have one h1 that describes the main topic.',
    recommendation: 'Add a single h1 that names the page.',
    templates: {
      html: () => '<h1>Page title</h1>',
      css: () => '',
      react: () => '<h1>Page title</h1>',
      liquid: () => '<h1>{{ page_title }}</h1>',
    },
  },
  'color-contrast': {
    explanation: 'Text and UI components need enough contrast against their background.',
    recommendation: 'Increase the contrast to at least 4.5:1 for normal text, or 3:1 for large text and UI components.',
    templates: {
      html: (before, issue) => {
        const required = issue?.contrast?.required || '4.5:1';
        const source = String(before || '<p>Text</p>');
        if (/style=/i.test(source)) {
          return source.replace(/style=(["'])([\s\S]*?)\1/i, (all, quote, css) => {
            const next = `${css}; color: #111111; background-color: #ffffff /* >= ${required} */`;
            return `style=${quote}${next}${quote}`;
          });
        }
        return source.replace(/^<([a-z0-9-]+)/i, `<$1 style="color: #111111; background-color: #ffffff"`);
      },
      css: (_before, issue) => contrastCss(issue),
      react: (before, issue) => {
        const required = issue?.contrast?.required || '4.5:1';
        return selfClosingToJsx(String(before || '<p>Text</p>')).replace(
          /^<([A-Za-z0-9.]+)/,
          `<$1 style={{ color: '#111111', backgroundColor: '#ffffff' /* >= ${required} */ }}`,
        );
      },
      liquid: (before, issue) => {
        const required = issue?.contrast?.required || '4.5:1';
        const source = String(before || '<p>Text</p>');
        if (/style=/i.test(source)) {
          return source.replace(/style=(["'])([\s\S]*?)\1/i, (all, quote, css) => {
            const next = `${css}; color: #111111; background-color: #ffffff /* >= ${required} */`;
            return `style=${quote}${next}${quote}`;
          });
        }
        return source.replace(/^<([a-z0-9-]+)/i, `<$1 style="color: #111111; background-color: #ffffff"`);
      },
    },
  },
  'target-size': TOUCH_TARGET_RULE,
  'touch-target': TOUCH_TARGET_RULE,
  'html-has-lang': {
    explanation: 'The page language tells screen readers how to pronounce the content.',
    recommendation: 'Add a lang attribute to the html element, for example lang="en".',
    templates: {
      html: (before) => attr(before || '<html>', 'lang', 'en'),
      css: () => '',
      react: () => '<html lang="en">',
      liquid: () => '<html lang="{{ request.locale.iso_code }}">',
    },
  },
  'aria-allowed-attr': {
    explanation: 'ARIA attributes must be valid for the element’s role.',
    recommendation: 'Remove the unsupported ARIA attribute, or change the role so the attribute is allowed.',
    templates: {
      html: (before) => String(before || '').replace(/\saria-[a-z0-9-]+=(["'])[\s\S]*?\1/i, ''),
      css: () => '',
      react: (before) => selfClosingToJsx(String(before || '').replace(/\saria-[a-z0-9-]+=(["'])[\s\S]*?\1/i, '')),
      liquid: (before) => String(before || '').replace(/\saria-[a-z0-9-]+=(["'])[\s\S]*?\1/i, ''),
    },
  },
  'aria-roles': {
    explanation: 'ARIA roles must come from the allowed role vocabulary.',
    recommendation: 'Use a valid ARIA role, or remove the role attribute.',
    templates: {
      html: (before) => String(before || '').replace(/\srole=(["'])[\s\S]*?\1/i, ''),
      css: () => '',
      react: (before) => selfClosingToJsx(String(before || '').replace(/\srole=(["'])[\s\S]*?\1/i, '')),
      liquid: (before) => String(before || '').replace(/\srole=(["'])[\s\S]*?\1/i, ''),
    },
  },
  'aria-required-attr': {
    explanation: 'Some ARIA roles require specific properties to be present.',
    recommendation: 'Add the required ARIA property for this role.',
    templates: {
      html: (before) => attr(before || '<div role="checkbox">', 'aria-checked', 'false'),
      css: () => '',
      react: (before) => selfClosingToJsx(attr(before || '<div role="checkbox">', 'aria-checked', 'false')),
      liquid: (before) => attr(before || '<div role="checkbox">', 'aria-checked', 'false'),
    },
  },
  'aria-labelledby': {
    explanation: 'aria-labelledby must point at an element that exists on the page.',
    recommendation: 'Point aria-labelledby at a real id, or use aria-label instead.',
    templates: {
      html: (before) => attr(String(before || '<div>').replace(/\saria-labelledby=(["'])[\s\S]*?\1/i, ''), 'aria-label', 'Accessible name'),
      css: () => '',
      react: (before) => selfClosingToJsx(attr(String(before || '<div>').replace(/\saria-labelledby=(["'])[\s\S]*?\1/i, ''), 'aria-label', 'Accessible name')),
      liquid: (before) => attr(String(before || '<div>').replace(/\saria-labelledby=(["'])[\s\S]*?\1/i, ''), 'aria-label', 'Accessible name'),
    },
  },
  'duplicate-id': {
    explanation: 'The same id is used more than once on the page. Ids must be unique so labels, links, and SVG references work correctly.',
    recommendation: 'Rename the duplicate id so every id appears only once (for example clip0 → clip0-unique). Update any url(#clip0) / aria-labelledby references too.',
    templates: {
      html: (before) => makeIdUnique(before || '<div id="item">'),
      css: () => '',
      react: (before) => selfClosingToJsx(makeIdUnique(before || '<div id="item">')),
      liquid: (before) => makeIdUnique(before || '<div id="item">'),
    },
  },
  'duplicate-id-active': {
    explanation: 'Active elements with the same id confuse assistive technology.',
    recommendation: 'Make each interactive id unique.',
    templates: {
      html: (before) => makeIdUnique(before || '<button id="action">'),
      css: () => '',
      react: (before) => selfClosingToJsx(makeIdUnique(before || '<button id="action">')),
      liquid: (before) => makeIdUnique(before || '<button id="action">'),
    },
  },
  'focus-visible': {
    explanation: 'Keyboard users need a visible focus indicator to know where they are.',
    recommendation: 'Add a clear :focus-visible style with outline or box-shadow.',
    templates: {
      html: () => '',
      css: (_before, issue) => focusCss(issue?.selector),
      react: () => '',
      liquid: () => '',
    },
  },
  tabindex: {
    explanation: 'Positive tabindex values take keyboard users out of the natural reading order.',
    recommendation: 'Remove the positive tabindex so focus follows the page order.',
    templates: {
      html: (before) => String(before || '').replace(/\stabindex=(["'])[1-9][0-9]*\1/i, ''),
      css: () => '',
      react: (before) => selfClosingToJsx(String(before || '').replace(/\stabindex=(["'])[1-9][0-9]*\1/i, '')),
      liquid: (before) => String(before || '').replace(/\stabindex=(["'])[1-9][0-9]*\1/i, ''),
    },
  },
  'status-message': {
    explanation: 'Status and error messages need a live region so screen readers announce them.',
    recommendation: 'Add role="alert" or role="status", or aria-live, on the message container.',
    templates: {
      html: (before) => attr(before || '<p class="error">Message</p>', 'role', 'alert'),
      css: () => '',
      react: (before) => selfClosingToJsx(attr(before || '<p class="error">Message</p>', 'role', 'alert')),
      liquid: (before) => attr(before || '<p class="error">Message</p>', 'role', 'alert'),
    },
  },
  'click-events-have-key-events': {
    explanation: 'Clickable elements without a keyboard path exclude keyboard and screen-reader users.',
    recommendation: 'Use a button, or add a role and a key handler so it works from the keyboard.',
    templates: {
      html: (before) => {
        const source = String(before || '<div></div>');
        if (/^<div/i.test(source)) return source.replace(/^<div/i, '<button type="button"').replace(/<\/div>/i, '</button>');
        if (/^<span/i.test(source)) return source.replace(/^<span/i, '<button type="button"').replace(/<\/span>/i, '</button>');
        return attr(attr(source, 'role', 'button'), 'tabindex', '0');
      },
      css: () => '',
      react: (before) => {
        const source = String(before || '<div></div>');
        if (/^<div/i.test(source)) return source.replace(/^<div/i, '<button type="button"').replace(/<\/div>/i, '</button>');
        return selfClosingToJsx(attr(attr(source, 'role', 'button'), 'tabindex', '0'));
      },
      liquid: (before) => {
        const source = String(before || '<div></div>');
        if (/^<div/i.test(source)) return source.replace(/^<div/i, '<button type="button"').replace(/<\/div>/i, '</button>');
        return source;
      },
    },
  },
};

function ensureInlineColors(html) {
  const source = String(html || '<span>Text</span>').trim();
  if (/style=/i.test(source)) {
    return source.replace(/style=(["'])([\s\S]*?)\1/i, (all, quote, css) => {
      let next = String(css);
      if (!/(^|;)\s*color\s*:/i.test(next)) next += '; color: #111111';
      if (!/(^|;)\s*background(-color)?\s*:/i.test(next)) next += '; background-color: #ffffff';
      return `style=${quote}${next.replace(/^;\s*/, '')}${quote}`;
    });
  }
  return source.replace(/^<([a-z0-9-]+)/i, '<$1 style="color: #111111; background-color: #ffffff"');
}

function headingFromStrong(html) {
  const source = String(html || '<p><strong>Section title</strong></p>').trim();
  const text = (source.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()) || 'Section title';
  return `<h2>${text}</h2>`;
}

function navAsList(html) {
  const source = String(html || '<div><a href="/">Home</a></div>').trim();
  const links = [...source.matchAll(/<a\b[^>]*>[\s\S]*?<\/a>/gi)].map((m) => m[0]);
  if (!links.length) {
    return `<nav aria-label="Main">\n  <ul>\n    <li><a href="/">Home</a></li>\n  </ul>\n</nav>`;
  }
  const items = links.map((link) => `    <li>${link}</li>`).join('\n');
  return `<nav aria-label="Main">\n  <ul>\n${items}\n  </ul>\n</nav>`;
}

function anchorWithHref(html) {
  const source = String(html || '<a>Click me</a>').trim();
  if (/\shref\s*=/i.test(source)) return source;
  if (/\sid\s*=/i.test(source) || /\sname\s*=/i.test(source)) return source;
  return source.replace(/^<a\b/i, '<a href="#"');
}

function demoteExtraH1(html) {
  const source = String(html || '<h1>Title</h1>').trim();
  return source
    .replace(/^<\s*h1\b/i, '<h2')
    .replace(/<\/\s*h1\s*>/i, '</h2>');
}

function keyboardFriendlyControl(html) {
  const source = String(html || '<div onclick="doThing()">Open</div>').trim();
  if (/^<div\b/i.test(source)) {
    return source
      .replace(/^<div\b/i, '<button type="button"')
      .replace(/<\/div>/i, '</button>')
      .replace(/\sonclick=(["'])([\s\S]*?)\1/i, ' onclick=$1$2$1');
  }
  if (/^<span\b/i.test(source)) {
    return source
      .replace(/^<span\b/i, '<button type="button"')
      .replace(/<\/span>/i, '</button>');
  }
  return attr(attr(source, 'role', 'button'), 'tabindex', '0');
}

function fixedPositionCss(issue) {
  const selector = issue?.selector || '.fixed-panel';
  return `${selector} {\n  /* Keep fixed UI reachable without two-dimensional scrolling */\n  position: sticky;\n  max-height: 100vh;\n  overflow: auto;\n}`;
}

Object.assign(RULES, {
  F77: RULES['duplicate-id'],
  G18: RULES['color-contrast'],
  G145: RULES['color-contrast'],
  H67: RULES['H67.2'],
  BGColour: {
    explanation: 'When you set an inline background colour, also set a clear text colour so contrast stays readable.',
    recommendation: 'Add an explicit color (and background-color if needed) in the same style attribute or CSS rule.',
    templates: {
      html: (before) => ensureInlineColors(before),
      css: (_before, issue) => `${issue?.selector || '.text'} {\n  color: #111111;\n  background-color: #ffffff;\n}`,
      react: (before) => selfClosingToJsx(ensureInlineColors(before)),
      liquid: (before) => ensureInlineColors(before),
    },
  },
  FGColour: {
    explanation: 'When you set an inline text colour, also set a clear background so contrast stays readable.',
    recommendation: 'Add an explicit background-color (and color if needed) in the same style attribute or CSS rule.',
    templates: {
      html: (before) => ensureInlineColors(before),
      css: (_before, issue) => `${issue?.selector || '.text'} {\n  color: #111111;\n  background-color: #ffffff;\n}`,
      react: (before) => selfClosingToJsx(ensureInlineColors(before)),
      liquid: (before) => ensureInlineColors(before),
    },
  },
  Abs: {
    explanation: 'Absolutely positioned content can sit over unknown backgrounds, so contrast cannot be trusted.',
    recommendation: 'Set both color and background-color on the positioned element, or avoid absolute positioning for text.',
    templates: {
      html: (before) => ensureInlineColors(before),
      css: (_before, issue) => `${issue?.selector || '.absolute'} {\n  color: #111111;\n  background-color: #ffffff;\n}`,
      react: (before) => selfClosingToJsx(ensureInlineColors(before)),
      liquid: (before) => ensureInlineColors(before),
    },
  },
  BgImage: {
    explanation: 'Text on a background image often fails contrast depending on the image.',
    recommendation: 'Add a solid background behind the text, or use a darker overlay so contrast reaches at least 4.5:1.',
    templates: {
      html: (before) => ensureInlineColors(before),
      css: (_before, issue) => `${issue?.selector || '.on-image'} {\n  color: #ffffff;\n  background-color: rgba(0, 0, 0, 0.65);\n}`,
      react: (before) => selfClosingToJsx(ensureInlineColors(before)),
      liquid: (before) => ensureInlineColors(before),
    },
  },
  C32: {
    explanation: 'Fixed-position panels can force awkward scrolling and trap content off-screen on small viewports.',
    recommendation: 'Prefer sticky positioning, or limit height and allow overflow scroll so content stays reachable.',
    templates: {
      html: (before) => String(before || '<div style="position:fixed">Panel</div>')
        .replace(/position\s*:\s*fixed/ig, 'position: sticky'),
      css: (_before, issue) => fixedPositionCss(issue),
      react: (before) => selfClosingToJsx(String(before || '<div style="position:fixed">Panel</div>')
        .replace(/position\s*:\s*fixed/ig, 'position: sticky')),
      liquid: (before) => String(before || '<div style="position:fixed">Panel</div>')
        .replace(/position\s*:\s*fixed/ig, 'position: sticky'),
    },
  },
  G90: {
    explanation: 'Mouse-only event handlers exclude keyboard users.',
    recommendation: 'Use a real button, or add keyboard support (Enter/Space) with role="button" and tabindex="0".',
    templates: {
      html: (before) => keyboardFriendlyControl(before),
      css: () => '',
      react: (before) => selfClosingToJsx(keyboardFriendlyControl(before)),
      liquid: (before) => keyboardFriendlyControl(before),
    },
  },
  H42: {
    explanation: 'If this text acts like a heading, mark it with a real heading tag so screen reader users can navigate by outline.',
    recommendation: 'Replace the styled paragraph/strong text with an h2–h6 that matches the page structure.',
    templates: {
      html: (before) => headingFromStrong(before),
      css: () => '',
      react: (before) => headingFromStrong(before),
      liquid: (before) => headingFromStrong(before),
    },
  },
  H48: {
    explanation: 'Navigation links are easier to understand when marked up as a list inside a nav landmark.',
    recommendation: 'Wrap the links in <nav><ul><li>…</li></ul></nav>.',
    templates: {
      html: (before) => navAsList(before),
      css: () => '',
      react: (before) => navAsList(before),
      liquid: (before) => navAsList(before),
    },
  },
  'heading-multiple': {
    explanation: 'More than one h1 makes the page outline unclear.',
    recommendation: 'Keep a single page h1. Change extra h1 elements to h2 (or the next correct level).',
    templates: {
      html: (before) => demoteExtraH1(before),
      css: () => '',
      react: (before) => demoteExtraH1(before),
      liquid: (before) => demoteExtraH1(before),
    },
  },
  Placeholder: {
    explanation: 'An anchor without href, id, or name is not a reliable link for keyboard or assistive technology users.',
    recommendation: 'Add href for a real link, or use a <button> if it only triggers an action.',
    templates: {
      html: (before) => anchorWithHref(before),
      css: () => '',
      react: (before) => selfClosingToJsx(anchorWithHref(before)),
      liquid: (before) => anchorWithHref(before),
    },
  },
});

export function getRule(id) {
  if (!id) return null;
  if (RULES[id]) return RULES[id];
  // Pa11y sometimes joins techniques: "C32,C31,C33,..."
  if (String(id).includes(',')) {
    for (const part of String(id).split(',')) {
      const hit = RULES[part.trim()];
      if (hit) return hit;
    }
  }
  return null;
}
