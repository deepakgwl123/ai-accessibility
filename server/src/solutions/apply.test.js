import assert from 'node:assert/strict';
import test from 'node:test';
import { enrichIssue } from './apply.js';
import { getRule } from './rules.js';

test('Pa11y contrast and touch-target issues get After samples', async () => {
  const { enrichIssue } = await import('./apply.js');
  const contrast = enrichIssue({
    id: 'G18',
    message: 'This element has insufficient contrast at this conformance level. Expected a contrast ratio of at least 4.5:1, but text in this element has a contrast ratio of 2.67:1.',
    html: '<button type="button">1</button>',
    selector: 'button',
  });
  assert.match(contrast.samples.html.after, /color:\s*#111111/i);

  const touch = enrichIssue({
    id: 'target-size',
    message: 'Touch targets do not have sufficient size or spacing.',
    html: '<button class="dot h-2 w-2 cursor-pointer" type="button" aria-label="Go to slide 1">',
    selector: 'button.dot',
  });
  assert.match(touch.samples.html.after, /min-h-6/);
  assert.match(touch.samples.html.after, /min-w-6/);
  assert.doesNotMatch(touch.samples.html.after, /\bh-2\b/);
});

test('duplicate id issues get an After sample with a unique id', async () => {
  const { enrichIssue } = await import('./apply.js');
  const issue = enrichIssue({
    id: 'F77',
    source: 'pa11y',
    message: "Duplicate id attribute value 'clip0' found on the web page.",
    html: '<clipPath id="clip0"><rect width="30" height="30"></rect></clipPath>',
    selector: '#clip0',
  });
  assert.match(issue.explanation, /unique/i);
  assert.match(issue.samples.html.after, /id="clip0-unique"/);
  assert.doesNotMatch(issue.samples.html.after, /id="clip0"/);
});

test('align attribute issues get an After sample that removes align', async () => {
  const { enrichIssue } = await import('./apply.js');
  const issue = enrichIssue({
    id: 'G140',
    source: 'pa11y',
    message: 'Align attributes.',
    html: '<img src="icon.png" align="right" alt="chat">',
    selector: '#lo_green_blinker',
  });
  assert.match(issue.explanation, /align attribute/i);
  assert.match(issue.recommendation, /CSS/i);
  assert.match(issue.samples.html.after, /float:\s*right/i);
  assert.doesNotMatch(issue.samples.html.after, /\salign=/i);
});

test('Pa11y decorative image alerts get a real explanation and sample', async () => {
  const { enrichIssue } = await import('./apply.js');
  const issue = enrichIssue({
    id: 'H67.2',
    source: 'pa11y',
    category: 'images',
    severity: 'Moderate',
    message: 'Img element is marked so that it is ignored by Assistive Technology.',
    impact: 'Img element is marked so that it is ignored by Assistive Technology.',
    html: '<img src="photo.jpg" alt="">',
  });
  assert.match(issue.explanation, /decorative/i);
  assert.match(issue.recommendation, /alt=""/i);
  assert.match(issue.samples.html.after, /Describe the image/);
});

test('known rules expose explanation, recommendation, and format samples', () => {
  for (const id of [
    'image-alt',
    'label',
    'button-name',
    'link-name',
    'heading-order',
    'color-contrast',
    'html-has-lang',
    'aria-allowed-attr',
    'duplicate-id',
  ]) {
    assert.ok(getRule(id), id);
  }

  const issue = enrichIssue({
    id: 'image-alt',
    message: 'Images must have alternative text',
    impact: 'Element does not have an alt attribute',
    html: '<img src="hero.jpg">',
    selector: 'img',
    severity: 'Critical',
    category: 'images',
    wcag: ['1.1.1'],
  });

  assert.match(issue.explanation, /text alternatives/i);
  assert.match(issue.recommendation, /alt/i);
  assert.equal(issue.samples.html.before, '<img src="hero.jpg">');
  assert.match(issue.samples.html.after, /alt=/i);
  assert.match(issue.samples.react.after, /alt=/i);
  assert.match(issue.samples.liquid.after, /image_tag/);
  assert.equal(issue.samples.css.after, '');
});

test('unknown rules keep the engine help text and empty code samples', () => {
  const issue = enrichIssue({
    id: 'custom-engine-rule',
    message: 'Engine help text',
    impact: 'Engine detail',
    html: '<div class="x">',
  });
  assert.equal(issue.explanation, 'Engine help text');
  assert.equal(issue.recommendation, 'Engine help text');
  assert.equal(issue.samples.html.before, '<div class="x">');
  assert.equal(issue.samples.html.after, '');
  assert.equal(issue.samples.css.after, '');
  assert.equal(issue.samples.react.after, '');
  assert.equal(issue.samples.liquid.after, '');
});

test('color-contrast templates include CSS and preserve required ratio context', () => {
  const issue = enrichIssue({
    id: 'color-contrast',
    message: 'Elements must meet minimum color contrast ratio thresholds',
    html: '<p class="faint" style="color:#bbb">Low</p>',
    selector: 'p.faint',
    contrast: {
      foreground: '#bbbbbb',
      background: '#ffffff',
      ratio: 1.8,
      required: '4.5:1',
    },
  });
  assert.match(issue.samples.css.after, /4\.5:1/);
  assert.match(issue.samples.css.after, /p\.faint/);
  assert.match(issue.samples.html.after, /#111111/);
});

test('label react samples use htmlFor instead of for', () => {
  const issue = enrichIssue({
    id: 'label',
    message: 'Form elements must have labels',
    html: '<input id="email">',
  });
  assert.match(issue.samples.react.after, /htmlFor=/);
  assert.doesNotMatch(issue.samples.react.after, /\sfor=/);
});
