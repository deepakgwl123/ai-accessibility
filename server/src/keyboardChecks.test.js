import assert from 'node:assert/strict';
import test from 'node:test';
import { keyboardIssues } from './keyboardChecks.js';

const page = 'https://example.com/';

test('keyboard failures use keyboard category and Serious or Critical severity', () => {
  const issues = keyboardIssues({
    steps: [
      { selector: 'a.skip', html: '<a class="skip">', visibleFocus: false, hidden: '', known: false },
      { selector: 'button.next', html: '<button>', visibleFocus: false, hidden: 'aria-hidden', known: false },
    ],
    anyVisibleFocus: false,
    knownInTabOrder: true,
    reachedKnown: false,
    hiddenSteps: [
      { selector: 'button.next', html: '<button>', hidden: 'aria-hidden' },
    ],
    dialogs: [
      { selector: '#menu', html: '<button id="menu">', opened: true, focusInside: false, returned: false, trapped: false },
      { selector: '#dialog', html: '<button id="dialog">', opened: true, focusInside: true, returned: false, trapped: true },
    ],
  }, page);

  assert.deepEqual(issues.map((issue) => [issue.id, issue.severity, issue.category]), [
    ['focus-visible', 'Serious', 'keyboard'],
    ['focus-order', 'Serious', 'keyboard'],
    ['aria-hidden-focus', 'Critical', 'keyboard'],
    ['dialog-focus', 'Serious', 'keyboard'],
    ['focus-trap', 'Critical', 'keyboard'],
  ]);
  assert.match(issues[0].impact, /a\.skip/);
  assert.match(issues[0].impact, /button\.next/);
});

test('visible focus that reaches a known control produces no keyboard issue', () => {
  const issues = keyboardIssues({
    steps: [{ selector: 'button.save', html: '<button>', visibleFocus: true, hidden: '', known: true }],
    anyVisibleFocus: true,
    knownInTabOrder: true,
    reachedKnown: true,
    hiddenSteps: [],
    dialogs: [{ selector: '#ok', opened: false, focusInside: false, returned: false, trapped: false }],
  }, page);
  assert.deepEqual(issues, []);
});

test('a dialog that closes without returning focus is Serious', () => {
  const [issue] = keyboardIssues({
    steps: [],
    anyVisibleFocus: false,
    knownInTabOrder: false,
    reachedKnown: false,
    hiddenSteps: [],
    dialogs: [{
      selector: '#open',
      html: '<button id="open">',
      opened: true,
      focusInside: true,
      returned: false,
      trapped: false,
    }],
  }, page);
  assert.equal(issue.id, 'dialog-focus-return');
  assert.equal(issue.severity, 'Serious');
  assert.equal(issue.category, 'keyboard');
});
