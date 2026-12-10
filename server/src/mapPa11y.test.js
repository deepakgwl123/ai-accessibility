import assert from 'node:assert/strict';
import test from 'node:test';
import { mapPa11yIssues, pa11yRuleId, wcagFromPa11yCode } from './mapPa11y.js';

test('wcagFromPa11yCode reads the criterion from an HTML CodeSniffer code', () => {
  assert.deepEqual(wcagFromPa11yCode('WCAG2AA.Principle1.Guideline1_1.1_1_1.H37'), ['1.1.1']);
  assert.deepEqual(wcagFromPa11yCode('WCAG2AA.Principle4.Guideline4_1.4_1_2.H91'), ['4.1.2']);
  assert.equal(pa11yRuleId('WCAG2AA.Principle1.Guideline1_1.1_1_1.H37'), 'H37');
  assert.equal(pa11yRuleId('WCAG2AA.Principle1.Guideline1_1.1_1_1.H67.2'), 'H67.2');
});

test('mapPa11yIssues categorizes messages and maps Pa11y levels', () => {
  const issues = mapPa11yIssues([
    {
      code: 'WCAG2AA.Principle1.Guideline1_1.1_1_1.H37',
      type: 'error',
      message: 'Img element missing an alt attribute.',
      context: '<img src="hero.jpg">',
      selector: 'html > body > img',
    },
    {
      code: 'WCAG2AA.Principle1.Guideline1_4.1_4_3.G18',
      type: 'warning',
      message: 'This element has insufficient contrast.',
      context: '<p style="color:#ccc">Low</p>',
      selector: 'p',
    },
    {
      code: 'WCAG2AA.Principle2.Guideline2_4.2_4_6.G130',
      type: 'notice',
      message: 'Heading is missing text.',
      context: '<h2></h2>',
      selector: 'h2',
    },
  ], 'https://example.com/');

  assert.equal(issues.length, 3);
  assert.equal(issues[0].source, 'pa11y');
  assert.equal(issues[0].id, 'H37');
  assert.equal(issues[0].severity, 'Serious');
  assert.equal(issues[0].category, 'images');
  assert.deepEqual(issues[0].wcag, ['1.1.1']);
  assert.equal(issues[1].severity, 'Moderate');
  assert.equal(issues[1].category, 'color');
  assert.equal(issues[2].severity, 'Minor');
  assert.equal(issues[2].category, 'headings');
});
