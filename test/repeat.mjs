import test from 'node:test';
import assert from 'node:assert/strict';

import { cmdArchive, cmdComplete } from '../lib/state/completion.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { readTask } from '../lib/primitives/task-io.js';
import { cmdAdd } from '../lib/state/task-repo.js';
import { cmdEdit } from '../lib/state/task-edit.js';
import { addRepeat } from '../lib/primitives/dates.js';

import { withLedger } from './_fixture.mjs';

const fixture = (fn) => withLedger('repeat', fn);

const closure = (slug) => ({ slug, evidence: 'Acceptance verified', signoff: 'Owner approved', confirmedBy: 'human' });

test('addRepeat advances the date and clamps monthly at month end', () => {
  assert.equal(addRepeat('2026-12-13', 'daily'), '2026-12-14');
  assert.equal(addRepeat('2026-12-13', 'weekly'), '2026-12-20');
  assert.equal(addRepeat('2026-12-13', 'monthly'), '2027-01-13');
  assert.equal(addRepeat('2026-01-31', 'monthly'), '2026-02-28');
  assert.equal(addRepeat('2028-01-31', 'monthly'), '2028-02-29');
  assert.equal(addRepeat('2026-12-31', 'daily'), '2027-01-01');
  assert.equal(addRepeat('bad', 'daily'), undefined);
  assert.equal(addRepeat('2026-12-13', 'yearly'), undefined);
});

test('add validates and stores a repeat rule; unknown rules are rejected', () => fixture((L) => {
  cmdAdd(L, { slug: 'weekly-report', title: 'Weekly report', deadline: '2026-12-13', repeat: 'weekly' });
  assert.equal(readTask(L, 'weekly-report').meta.repeat, 'weekly');
  cmdAdd(L, { slug: 'plain', title: 'Plain', repeat: 'none' });
  assert.equal(readTask(L, 'plain').meta.repeat, undefined);
  assert.throws(() => cmdAdd(L, { slug: 'bad', title: 'Bad', repeat: 'yearly' }), /repeat must be one of/);
  assert.equal(readTask(L, 'bad'), null);
}));

test('completing a repeating task spawns the next instance, advancing the deadline', () => fixture((L) => {
  cmdAdd(L, {
    slug: 'water-plants', title: 'Water the plants', status: 'review',
    line: 'main', deadline: '2026-12-13', repeat: 'daily',
    effortHuman: 0.5, effortAi: 0.1,
  });
  cmdComplete(L, closure('water-plants'));
  const next = readTask(L, 'water-plants-2026-12-14');
  assert.ok(next, 'next instance exists');
  assert.equal(next.meta.title, 'Water the plants');
  assert.equal(next.meta.deadline, '2026-12-14');
  assert.equal(next.meta.repeat, 'daily');
  assert.equal(next.meta.line, 'B');
  assert.equal(Number(next.meta.effortHuman), 0.5);
  assert.equal(next.meta.status, 'todo');
  assert.equal(readTask(L, 'water-plants'), null, 'the original is archived away');
}));

test('weekly and monthly advance by their own rules', () => fixture((L) => {
  cmdAdd(L, { slug: 'review-week', title: 'Weekly review', status: 'review', deadline: '2026-12-13', repeat: 'weekly' });
  cmdComplete(L, closure('review-week'));
  assert.equal(readTask(L, 'review-week-2026-12-20').meta.deadline, '2026-12-20');

  cmdAdd(L, { slug: 'monthly-close', title: 'Month close', status: 'review', deadline: '2026-01-31', repeat: 'monthly' });
  cmdComplete(L, closure('monthly-close'));
  assert.equal(readTask(L, 'monthly-close-2026-02-28').meta.deadline, '2026-02-28');
}));

test('a non-repeating task spawns nothing, and a drop stops the series', () => fixture((L) => {
  cmdAdd(L, { slug: 'one-off', title: 'One off', status: 'review', deadline: '2026-12-13' });
  cmdComplete(L, closure('one-off'));
  assert.equal(readTask(L, 'one-off-2026-12-14'), null);

  cmdAdd(L, { slug: 'drop-me', title: 'Drop me', status: 'review', deadline: '2026-12-13', repeat: 'daily' });
  cmdArchive(L, { ...closure('drop-me'), reason: 'Cancelled' });
  assert.equal(readTask(L, 'drop-me-2026-12-14'), null);
}));

test('todo_edit can set and clear a repeat rule on an existing task', () => fixture((L) => {
  cmdAdd(L, { slug: 'habit', title: 'Habit', deadline: '2026-12-13' });
  cmdEdit(L, { slug: 'habit', repeat: 'monthly' });
  assert.equal(readTask(L, 'habit').meta.repeat, 'monthly');
  cmdEdit(L, { slug: 'habit', repeat: 'none' });
  assert.equal(readTask(L, 'habit').meta.repeat, undefined);
  cmdEdit(L, { slug: 'habit', repeat: 'weekly' });
  cmdEdit(L, { slug: 'habit', repeat: null });
  assert.equal(readTask(L, 'habit').meta.repeat, undefined);
}));
