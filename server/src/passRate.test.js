import assert from 'node:assert/strict';
import test from 'node:test';
import { axePassRate } from './passRate.js';

test('pass rate counts axe nodes that passed and failed', () => {
  assert.deepEqual(axePassRate({
    passes: [{ id: 'html-has-lang', nodes: [{}, {}, {}] }],
    violations: [{ id: 'image-alt', nodes: [{}] }],
  }), { passed: 3, failed: 1, rate: 75 });
});

test('a rule with no nodes still counts as one check', () => {
  assert.deepEqual(axePassRate({
    passes: [{ id: 'document-title', nodes: [] }],
    violations: [],
  }), { passed: 1, failed: 0, rate: 100 });
});

test('pass rate is empty when axe reported nothing', () => {
  assert.deepEqual(axePassRate({ passes: [], violations: [] }), {
    passed: 0,
    failed: 0,
    rate: null,
  });
});
