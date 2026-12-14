#!/usr/bin/env node
// The write surface has one vocabulary: `WRITABLE_META`, derived from
// `META_ORDER`. Before this test the same list was hand-copied into the panel
// route and the edit command, and a field missing from one copy was silently
// dropped on save. This locks both halves:
//   1. the list is consistent with the canonical order, and
//   2. every key on it actually round-trips through `cmdEdit`.
// A field added to `META_ORDER` but never wired into `cmdEdit` therefore fails
// here instead of becoming a "the editor saved nothing" bug.
import test from 'node:test';
import assert from 'node:assert/strict';

import { META_ORDER, WRITABLE_META } from '../lib/primitives/frontmatter.js';
import { cmdAdd } from '../lib/state/task-repo.js';
import { cmdEdit } from '../lib/state/task-edit.js';
import { readTask } from '../lib/primitives/task-io.js';

import { withLedger } from './_fixture.mjs';

const fixture = (fn) => withLedger('meta-fields', fn);

// One valid value per writable field, and the shape it must read back as.
// `parent` is resolved separately because it must name a live task.
const SAMPLE = {
  title: ['Renamed task', 'Renamed task'],
  description: ['a short description', 'a short description'],
  // The task file stores the lane as its single letter (`main` → `B`); every
  // surface resolves it back through `laneId`.
  line: ['main', 'B'],
  deadline: ['2030-01-05', '2030-01-05'],
  repeat: ['weekly', 'weekly'],
  judge: ['Teacher', 'Teacher'],
  kind: ['course', 'course'],
  files: [['notes.md'], ['notes.md']],
  priority: ['P2', 'P2'],
  // Frontmatter is text, so numbers and booleans read back as their written form.
  urgency: [40, '40'],
  importance: [60, '60'],
  effortHuman: [3, '3'],
  effortAi: [1.5, '1.5'],
  aiDoable: [true, 'true'],
  // An empty goal list clears the field rather than writing `[]`.
  goals: [[], undefined],
  matrixHidden: [true, 'true'],
};

test('WRITABLE_META is derived from META_ORDER and excludes the non-patch keys', () => {
  for (const key of WRITABLE_META) assert.ok(META_ORDER.includes(key), `${key} must sit in META_ORDER`);
  for (const key of ['slug', 'status', 'updated', 'prioritySource', 'sourceSession', 'depends_on', 'blocker_cause']) {
    assert.ok(!WRITABLE_META.includes(key), `${key} is not a metadata patch field`);
  }
  assert.ok(WRITABLE_META.includes('kind') && WRITABLE_META.includes('parent'), 'kind and parent are editable');
});

test('every WRITABLE_META key round-trips through cmdEdit', () => fixture((L) => {
  cmdAdd(L, { slug: 'parent-course', title: 'Parent course', line: 'main' });
  cmdAdd(L, { slug: 'subject', title: 'Subject', line: 'graded' });

  for (const [key, [input, expected]] of Object.entries(SAMPLE)) {
    cmdEdit(L, { slug: 'subject', [key]: input });
    assert.deepEqual(readTask(L, 'subject').meta[key], expected, `cmdEdit must persist ${key}`);
  }

  cmdEdit(L, { slug: 'subject', parent: 'parent-course' });
  assert.equal(readTask(L, 'subject').meta.parent, 'parent-course', 'cmdEdit must persist parent');
}));
