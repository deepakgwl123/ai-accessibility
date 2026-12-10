import assert from 'node:assert/strict';
import test from 'node:test';
import { mapAxeViolations, wcagFromTags } from './mapAxe.js';

test('wcagFromTags reads axe criterion tags', () => {
  assert.deepEqual(wcagFromTags(['wcag2a', 'wcag111', 'wcag412', 'wcag1413', 'wcag22aa']), [
    '1.1.1',
    '4.1.2',
    '1.4.13',
  ]);
});

test('mapAxeViolations uses the shared issue shape and severity words', () => {
  const issues = mapAxeViolations([
    {
      id: 'image-alt',
      impact: 'critical',
      tags: ['wcag2a', 'wcag111', 'cat.text-alternatives'],
      description: 'Images must have alternate text',
      help: 'Images must have alternative text',
      helpUrl: 'https://dequeuniversity.com/rules/axe/image-alt',
      nodes: [
        {
          impact: 'critical',
          html: '<img src="hero.jpg">',
          target: ['.hero', 'img'],
          failureSummary: 'Element does not have an alt attribute',
        },
      ],
    },
    {
      id: 'color-contrast',
      impact: 'serious',
      tags: ['wcag2aa', 'wcag143', 'cat.color'],
      help: 'Elements must meet minimum color contrast ratio thresholds',
      description: 'Contrast is too low',
      helpUrl: 'https://dequeuniversity.com/rules/axe/color-contrast',
      nodes: [
        {
          impact: 'serious',
          html: '<p style="color:#777">Low</p>',
          target: ['p'],
          failureSummary: 'Expected contrast ratio of 4.5:1',
        },
      ],
    },
  ], 'https://example.com/');

  assert.equal(issues.length, 2);
  assert.deepEqual(issues[0], {
    id: 'image-alt',
    source: 'axe',
    wcag: ['1.1.1'],
    category: 'images',
    severity: 'Critical',
    selector: '.hero img',
    pageUrl: 'https://example.com/',
    message: 'Images must have alternative text',
    impact: 'Element does not have an alt attribute',
    html: '<img src="hero.jpg">',
    helpUrl: 'https://dequeuniversity.com/rules/axe/image-alt',
    nodeIndex: 0,
  });
  assert.equal(issues[1].severity, 'Serious');
  assert.equal(issues[1].category, 'color');
  assert.deepEqual(issues[1].wcag, ['1.4.3']);
});

test('document-title stays in structure even with the text-alternatives tag', () => {
  const [issue] = mapAxeViolations([
    {
      id: 'document-title',
      impact: 'serious',
      tags: ['cat.text-alternatives', 'wcag2a', 'wcag242'],
      help: 'Documents must have <title> element to aid in navigation',
      description: 'Missing title',
      helpUrl: '',
      nodes: [{ impact: 'serious', html: '<html>', target: ['html'], failureSummary: '' }],
    },
  ], 'https://example.com/');
  assert.equal(issue.category, 'structure');
  assert.deepEqual(issue.wcag, ['2.4.2']);
});

test('color-contrast stores foreground, background, and the required ratio', () => {
  const [issue] = mapAxeViolations([
    {
      id: 'color-contrast',
      impact: 'serious',
      tags: ['wcag2aa', 'wcag143', 'cat.color'],
      help: 'Elements must meet minimum color contrast ratio thresholds',
      description: 'Contrast is too low',
      helpUrl: '',
      nodes: [{
        impact: 'serious',
        html: '<p class="faint">Low</p>',
        target: ['p.faint'],
        failureSummary: 'Expected contrast ratio of 4.5:1',
        any: [{
          id: 'color-contrast',
          data: {
            fgColor: '#777777',
            bgColor: '#ffffff',
            contrastRatio: 4.48,
            expectedContrastRatio: 4.5,
          },
        }],
      }],
    },
  ], 'https://example.com/');

  assert.equal(issue.category, 'color');
  assert.deepEqual(issue.contrast, {
    foreground: '#777777',
    background: '#ffffff',
    ratio: 4.48,
    required: '4.5:1',
  });
});

test('duplicate nodes are collapsed', () => {
  const violation = {
    id: 'label',
    impact: 'moderate',
    tags: ['wcag2a', 'wcag412', 'cat.forms'],
    help: 'Form elements must have labels',
    description: 'Missing label',
    helpUrl: '',
    nodes: [
      { impact: 'minor', html: '<input>', target: ['#email'], failureSummary: '' },
      { impact: 'minor', html: '<input>', target: ['#email'], failureSummary: '' },
    ],
  };
  const issues = mapAxeViolations([violation], 'https://example.com/');
  assert.equal(issues.length, 1);
  assert.equal(issues[0].severity, 'Minor');
});
