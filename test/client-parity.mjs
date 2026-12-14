#!/usr/bin/env node
// The panel's own copy of the week-number formula must agree with the host's.
//
// `client.js` cannot import `lib/` — it is a separate `__ModuleLoader__` module
// that talks to the host over HTTP only. So `weekIndexOf()` there is a deliberate
// mirror of `dates.weekNumber()`, and until now nothing checked that the two
// agreed. A one-off divergence (a DST fix applied on one side, a term-start off
// by one day) would be invisible: the panel would quietly put a class in week 0
// or week 2 while the tool API said week 1.
//
// This test extracts the function source from `client.js` and runs it against
// the real one over a wide date range, including month/year boundaries and a
// term that does not start on a Monday.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';

import { weekNumber } from '../lib/primitives/dates.js';

const root = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(root, '../client.js'), 'utf8');

// Pull `function weekIndexOf(...) { ... }` out of the module factory. A brace
// counter, not a regex, so nested braces cannot truncate it.
const start = source.indexOf('function weekIndexOf(');
assert.ok(start > 0, 'client.js no longer declares weekIndexOf — update this test with it');
let depth = 0;
let end = -1;
for (let i = source.indexOf('{', start); i < source.length; i += 1) {
  if (source[i] === '{') depth += 1;
  else if (source[i] === '}') {
    depth -= 1;
    if (depth === 0) { end = i + 1; break; }
  }
}
assert.ok(end > start, 'could not extract weekIndexOf from client.js');
const fnSource = source.slice(start, end);

const sandbox = {};
runInNewContext(`${fnSource}\nthis.weekIndexOf = weekIndexOf;`, sandbox);
const clientWeek = sandbox.weekIndexOf;
assert.equal(typeof clientWeek, 'function', 'client weekIndexOf did not evaluate');

// The mirror is only meaningful if it is still marked as one: if someone
// "fixes" the panel copy without touching the host copy, this comment is the
// last line of defence and the assertion below is the first.
assert.match(
  source.slice(start - 120, start),
  /mirrors weekNumber\(\)/,
  'the comment marking weekIndexOf as a mirror of dates.weekNumber was removed',
);

const pad = (n) => String(n).padStart(2, '0');
const key = (at) => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;

const terms = [
  '2026-01-05', // a Monday
  '2026-02-23', // a Monday, spring term
  '2025-09-01', // a Monday in another year
  '2026-01-07', // a Wednesday: a term start need not be a Monday
  '2024-02-29', // a leap day
  '2026-12-28', // a term that runs over the new year
];

let checked = 0;
for (const termStart of terms) {
  const startAt = new Date(`${termStart}T00:00:00Z`);
  // 0..420 days covers a whole academic year plus a week of slack.
  for (let offset = -3; offset <= 420; offset += 1) {
    const at = new Date(startAt.getTime() + offset * 86400000);
    const dateKey = key(new Date(at.getUTCFullYear(), at.getUTCMonth(), at.getUTCDate()));
    const host = weekNumber(termStart, dateKey);
    const panel = clientWeek(termStart, dateKey);
    assert.equal(
      panel,
      host,
      `week number disagrees for termStart=${termStart} date=${dateKey}: client.js says ${panel}, dates.js says ${host}`,
    );
    checked += 1;
  }
}

// The term-start day itself is always week 1, on both sides.
for (const termStart of terms) {
  assert.equal(weekNumber(termStart, termStart), 1);
  assert.equal(clientWeek(termStart, termStart), 1);
}

// `weekNumber` also accepts a Date for the second argument; the panel only ever
// passes a key, so parity is asserted for the string form it actually uses.
assert.equal(weekNumber('2026-01-05', new Date(2026, 0, 12)), 2);

assert.ok(checked > 2000, `expected a wide sweep, only checked ${checked} pairs`);
