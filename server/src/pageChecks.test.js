import assert from 'node:assert/strict';
import test from 'node:test';
import { ariaProblems, mapPageFindings } from './pageChecks.js';

const page = 'https://example.com/';

test('aria problems catch a bad role, a missing property, and a broken label reference', () => {
  assert.deepEqual(ariaProblems({
    role: 'checkbox made-up',
    brokenIds: ['missing'],
    attrs: { 'aria-checked': false },
  }), {
    invalidRoles: ['made-up'],
    missingProps: ['aria-checked'],
    brokenIds: ['missing'],
  });
});

test('page findings cover alt text, labels, headings, buttons, tabindex, clicks, and live regions', () => {
  const issues = mapPageFindings({
    images: [
      { kind: 'img', selector: 'img.hero', html: '<img class="hero" src="a.jpg">', alt: null },
      { kind: 'img', selector: 'a.logo img', html: '<img alt="">', alt: '', linkedEmpty: true },
      { kind: 'img', selector: 'img.decor', html: '<img alt="">', alt: '', linkedEmpty: false },
      { kind: 'background', selector: 'a.icon', html: '<a class="icon" href="/next"></a>' },
    ],
    controls: [
      { selector: '#email', html: '<input id="email">', labeled: false },
      { selector: '#name', html: '<input id="name">', labeled: true },
    ],
    buttons: [
      { kind: 'button', selector: 'button.icon', html: '<button class="icon"></button>', name: '' },
      { kind: 'link', selector: 'a.more', html: '<a href="/more"></a>', name: '' },
      { kind: 'button', selector: 'button.ok', html: '<button>Save</button>', name: 'Save' },
    ],
    headings: [
      { selector: 'h1', html: '<h1>Home</h1>', level: 1, text: 'Home' },
      { selector: 'h1:nth-of-type(2)', html: '<h1></h1>', level: 1, text: '' },
      { selector: 'h3', html: '<h3>Details</h3>', level: 3, text: 'Details' },
    ],
    tabindexes: [{ selector: '#jump', html: '<a id="jump" tabindex="3">', tabindex: 3 }],
    clickable: [{ selector: 'div.card', html: '<div class="card" onclick="open()"></div>' }],
    statusTexts: [{ selector: '.error', html: '<p class="error">Email is required</p>', text: 'Email is required' }],
    aria: [{
      selector: '#agree',
      html: '<div id="agree" role="checkbox">',
      role: 'checkbox',
      brokenIds: ['missing'],
      attrs: { 'aria-checked': false },
    }],
  }, page);

  const ids = issues.map((issue) => issue.id);
  assert.ok(ids.includes('image-alt'));
  assert.ok(ids.includes('css-image'));
  assert.ok(ids.includes('label'));
  assert.ok(ids.includes('button-name'));
  assert.ok(ids.includes('link-name'));
  assert.ok(ids.includes('heading-multiple'));
  assert.ok(ids.includes('empty-heading'));
  assert.ok(ids.includes('heading-order'));
  assert.ok(ids.includes('tabindex'));
  assert.ok(ids.includes('click-events-have-key-events'));
  assert.ok(ids.includes('status-message'));
  assert.ok(ids.includes('aria-required-attr'));
  assert.ok(ids.includes('aria-labelledby'));
  assert.equal(issues.filter((issue) => issue.selector === 'img.decor').length, 0);
  assert.equal(issues.find((issue) => issue.id === 'image-alt' && issue.selector === 'img.hero').severity, 'Critical');
  assert.equal(issues.find((issue) => issue.id === 'label').category, 'forms');
  assert.equal(issues.find((issue) => issue.id === 'button-name').category, 'buttons');
  assert.equal(issues.find((issue) => issue.id === 'heading-order').category, 'headings');
  assert.equal(issues.find((issue) => issue.id === 'tabindex').category, 'keyboard');
  assert.equal(issues.find((issue) => issue.id === 'status-message').category, 'screen-reader');
  assert.equal(issues.find((issue) => issue.id === 'aria-required-attr').category, 'aria');
  assert.equal(issues.find((issue) => issue.selector === 'h3').message, 'Heading level skips from h1 to h3.');
});

test('a page with no h1 is reported once', () => {
  const issues = mapPageFindings({
    headings: [{ selector: 'h2', html: '<h2>Section</h2>', level: 2, text: 'Section' }],
  }, page);
  assert.deepEqual(issues.map((issue) => issue.id), ['page-has-heading-one']);
  assert.equal(issues[0].category, 'headings');
});
