import assert from 'node:assert/strict';
import test from 'node:test';
import { mergeIssues } from './merge.js';

test('merge keeps axe findings and drops the same selector from later engines', () => {
  const axe = [{
    id: 'image-alt',
    source: 'axe',
    wcag: ['1.1.1'],
    category: 'images',
    severity: 'Critical',
    selector: 'img.hero',
    pageUrl: 'https://example.com/',
    message: 'Images must have alternative text',
    impact: 'Missing alt',
    html: '<img class="hero" src="a.jpg">',
    helpUrl: '',
    nodeIndex: 0,
  }];
  const lighthouse = [
    {
      id: 'image-alt',
      source: 'lighthouse',
      wcag: [],
      category: 'images',
      severity: 'Critical',
      selector: 'img.hero',
      pageUrl: 'https://example.com/',
      message: 'Image elements do not have [alt] attributes',
      impact: '',
      html: '<img class="hero" src="a.jpg">',
      helpUrl: '',
      nodeIndex: 0,
    },
    {
      id: 'color-contrast',
      source: 'lighthouse',
      wcag: [],
      category: 'color',
      severity: 'Serious',
      selector: 'p.faint',
      pageUrl: 'https://example.com/',
      message: 'Background and foreground colors do not have a sufficient contrast ratio',
      impact: '',
      html: '<p class="faint">Low</p>',
      helpUrl: '',
      nodeIndex: 0,
    },
  ];
  const pa11y = [
    {
      id: 'H37',
      source: 'pa11y',
      wcag: ['1.1.1'],
      category: 'images',
      severity: 'Serious',
      selector: 'img.hero',
      pageUrl: 'https://example.com/',
      message: 'Img element missing an alt attribute',
      impact: 'WCAG2AA.Principle1.Guideline1_1.1_1_1.H37',
      html: '<img class="hero" src="a.jpg">',
      helpUrl: '',
      nodeIndex: 0,
    },
    {
      id: 'H57',
      source: 'pa11y',
      wcag: ['3.1.1'],
      category: 'structure',
      severity: 'Serious',
      selector: 'html',
      pageUrl: 'https://example.com/',
      message: 'The html element should have a lang attribute',
      impact: 'WCAG2AA.Principle3.Guideline3_1.3_1_1.H57',
      html: '<html>',
      helpUrl: '',
      nodeIndex: 1,
    },
  ];

  const issues = mergeIssues([axe, lighthouse, pa11y]);
  assert.deepEqual(issues.map((issue) => `${issue.source}:${issue.id}`), [
    'axe:image-alt',
    'lighthouse:color-contrast',
    'pa11y:H57',
  ]);
});

test('page-level findings with the same WCAG criterion are not listed twice', () => {
  const issues = mergeIssues([
    [{
      id: 'document-title',
      source: 'axe',
      wcag: ['2.4.2'],
      severity: 'Serious',
      selector: 'html',
      html: '<html>',
      message: 'Documents must have a title',
    }],
    [{
      id: 'NoTitleEl',
      source: 'pa11y',
      wcag: ['2.4.2'],
      severity: 'Serious',
      selector: 'html > head',
      html: '<head>',
      message: 'The title element is missing',
    }],
  ]);
  assert.deepEqual(issues.map((issue) => issue.id), ['document-title']);
});
