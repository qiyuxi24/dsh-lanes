#!/usr/bin/env node
// The panel cannot import `lib/` (it ships as one browser file), so it mirrors a
// few vocabularies by hand: task states, the lane letter map, and the lane/kind
// colour role lists. `client-parity.mjs` already locks the week-number mirror;
// this locks the vocabulary mirrors, which had no guard and had started to drift
// (`client.js` grew its own colour-role label table next to `lib/defaults.js`).
// A lane, state or kind added on one side without the other now fails here.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { COLOR_ROLES, KINDS, LANES, laneId } from '../lib/foundation/defaults.js';
import { STATES } from '../lib/foundation/ledger-paths.js';

const here = dirname(fileURLToPath(import.meta.url));
const source = readFileSync(resolve(here, '../client.js'), 'utf8');

/** `['a', 'b']` as it appears in the client source → `['a', 'b']`. */
const arrayLiteral = (pattern, label) => {
  const match = source.match(pattern);
  assert.ok(match, `client.js must still declare ${label}`);
  return JSON.parse(match[1].replace(/'/g, '"'));
};

test('the panel state order matches STATES', () => {
  assert.deepEqual(arrayLiteral(/const ORDER = (\[[^\]]*\]);/, 'ORDER'), STATES);
});

test('the panel lane letter map matches the host lane mapping', () => {
  const match = source.match(/const LETTER_TO_LANE = \{([^}]*)\}/);
  assert.ok(match, 'client.js must still declare LETTER_TO_LANE');
  const pairs = [...match[1].matchAll(/([A-Z])\s*:\s*'([a-z]+)'/g)];
  assert.ok(pairs.length >= 4, 'the letter map must cover every lane');
  for (const [, letter, lane] of pairs) {
    assert.equal(lane, laneId(letter), `${letter} must map to the host lane for ${letter}`);
  }
  for (const lane of LANES) assert.ok(pairs.some(([, , value]) => value === lane), `the panel must know the ${lane} lane`);
});

test('the panel colour-role groups match COLOR_ROLES', () => {
  assert.deepEqual(
    arrayLiteral(/\['status', 'colorGroupStatus', (\[[^\]]*\])\]/, 'the status colour group'),
    COLOR_ROLES.status,
  );
  assert.deepEqual(arrayLiteral(/\['lane', 'colorGroupLane', (\[[^\]]*\])\]/, 'the lane colour group'), LANES);
  assert.deepEqual(arrayLiteral(/\['kind', 'colorGroupKind', (\[[^\]]*\])\]/, 'the kind colour group'), KINDS);
});

// The panel ships two dictionaries and the host's own rule is that they carry
// identical key sets — a key present in one and missing from the other falls
// back silently, which is how three timetable strings stayed English on a
// Chinese host. This is the guard for that, and `LANG` is the pair the host
// requires (`zh` and `en` are its baseline locales).
test('the panel dictionaries carry identical key sets', () => {
  const block = /const MESSAGES = \{([\s\S]*?)\n    \};/.exec(source);
  assert.ok(block, 'client.js must still declare the MESSAGES table');
  const body = block[1];
  const at = (name) => {
    const start = body.indexOf(`\n      ${name}: {`);
    assert.ok(start >= 0, `MESSAGES.${name} is missing`);
    return start;
  };
  const zhAt = at('zh');
  const enAt = at('en');
  const zh = body.slice(zhAt, enAt > zhAt ? enAt : body.length);
  const en = body.slice(enAt, enAt > zhAt ? body.length : zhAt);
  const keys = (segment) => new Set([...segment.matchAll(/^\s{8}([A-Za-z][A-Za-z0-9_]*): /gm)].map((m) => m[1]));
  const zhKeys = keys(zh);
  const enKeys = keys(en);
  assert.ok(zhKeys.size > 300 && enKeys.size > 300, `expected the full dictionary on both sides, got ${zhKeys.size}/${enKeys.size}`);
  const missingZh = [...enKeys].filter((key) => !zhKeys.has(key));
  const missingEn = [...zhKeys].filter((key) => !enKeys.has(key));
  assert.deepEqual(missingZh, [], `MESSAGES.zh is missing ${missingZh.join(', ')}`);
  assert.deepEqual(missingEn, [], `MESSAGES.en is missing ${missingEn.join(', ')}`);
});
