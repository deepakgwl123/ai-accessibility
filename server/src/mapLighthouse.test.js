import assert from 'node:assert/strict';
import test from 'node:test';
import { mapLighthouse, severityFromWeight } from './mapLighthouse.js';

test('severityFromWeight follows Lighthouse accessibility weights', () => {
  assert.equal(severityFromWeight(10), 'Critical');
  assert.equal(severityFromWeight(7), 'Serious');
  assert.equal(severityFromWeight(3), 'Moderate');
  assert.equal(severityFromWeight(1), 'Minor');
});

test('mapLighthouse keeps the score and only failed accessibility audits', () => {
  const { score, issues } = mapLighthouse({
    categories: {
      accessibility: {
        score: 0.88,
        auditRefs: [
          { id: 'image-alt', weight: 10, group: 'a11y-names-labels' },
          { id: 'document-title', weight: 7, group: 'a11y-names-labels' },
          { id: 'focus-traps', weight: 0 },
        ],
      },
    },
    audits: {
      'image-alt': {
        title: 'Image elements do not have [alt] attributes',
        description: 'Images need text. [Learn more](https://example.com/image-alt).',
        score: 0,
        scoreDisplayMode: 'binary',
        details: {
          items: [{ node: { selector: 'img.hero', snippet: '<img class="hero">', explanation: 'Missing alt' } }],
        },
      },
      'document-title': {
        title: 'Document has a <title> element',
        description: 'Passed',
        score: 1,
        scoreDisplayMode: 'binary',
      },
      'focus-traps': {
        title: 'Focus traps',
        description: 'Manual',
        score: null,
        scoreDisplayMode: 'manual',
      },
    },
  }, 'https://example.com/');

  assert.equal(score, 88);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].id, 'image-alt');
  assert.equal(issues[0].source, 'lighthouse');
  assert.equal(issues[0].severity, 'Critical');
  assert.equal(issues[0].category, 'images');
  assert.equal(issues[0].selector, 'img.hero');
  assert.equal(issues[0].helpUrl, 'https://example.com/image-alt');
  assert.equal(issues[0].impact, 'Missing alt');
});
