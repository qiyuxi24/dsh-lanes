import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { layout } from '../lib/foundation/ledger-paths.js';
import { ensureLayout } from '../lib/state/ledger-state.js';
import { cmdAdd } from '../lib/state/task-repo.js';
import { addEntry } from '../lib/domain/schedule.js';
import { buildIcs, icsBody } from '../lib/domain/ics.js';

// The calendar feed is a read-only projection: task deadlines plus the near
// window of timetable occurrences, emitted as RFC 5545 text a phone can
// subscribe to. Nothing here writes to the ledger.
const root = mkdtempSync(join(tmpdir(), 'lanes-ics-'));
try {
  const L = layout(root);
  ensureLayout(L, { scaffold: true });
  const now = new Date(2026, 11, 1, 0, 0, 0);

  cmdAdd(L, { slug: 'alpha', title: 'Submit lab report', deadline: '2026-12-20' });
  cmdAdd(L, {
    slug: 'beta',
    title: 'Design review, with the whole team and every stakeholder invited, please be on time',
    deadline: '2026-12-21 14:30',
    line: 'main',
  });
  cmdAdd(L, { slug: 'no-deadline', title: 'Someday' });
  addEntry(L, { kind: 'exam', title: 'Midterm, part 2', when: '2026-12-13 09:00-11:00', place: 'Hall B' });

  const text = buildIcs(L, { now });

  assert.match(text, /^BEGIN:VCALENDAR\r\n/, 'the feed must open with VCALENDAR');
  assert.match(text, /VERSION:2\.0\r\n/);
  assert.match(text, /END:VCALENDAR\r\n$/, 'the feed must close with a trailing CRLF');
  assert.equal((text.match(/BEGIN:VEVENT/g) ?? []).length, 3, 'two deadlines plus one timetable slot');

  // Task deadlines: all-day when no clock, timed when the deadline carries one.
  assert.match(text, /UID:task-alpha@dsh-lanes\r\n/, 'the task needs a stable UID');
  assert.match(text, /DTSTART;VALUE=DATE:20261220\r\n/);
  assert.match(text, /DTEND;VALUE=DATE:20261221\r\n/, 'an all-day event ends the next day (exclusive)');
  assert.match(text, /DTSTART:20261221T143000\r\n/);
  assert.match(text, /DTEND:20261221T153000\r\n/, 'a timed deadline runs one hour');

  // A task without a deadline is not exported.
  assert.doesNotMatch(text, /UID:task-no-deadline/, 'a task with no deadline must be skipped');

  // A comma in a timetable title is escaped as TEXT, and the place becomes LOCATION.
  assert.match(text, /SUMMARY:Midterm\\, part 2\r\n/);
  assert.match(text, /LOCATION:Hall B\r\n/);

  // Long lines fold at 75 octets with a leading space on the continuation.
  const longLine = text.split('\r\n').find((line) => line.startsWith('SUMMARY:Design review'));
  assert.ok(longLine, 'the long summary must be present');
  assert.ok(Buffer.byteLength(longLine, 'utf8') <= 75, 'a content line must fold at 75 octets');
  const joined = text.split('\r\n');
  const at = joined.indexOf(longLine);
  assert.match(joined[at + 1], /^ /, 'the folded remainder must start with a space');

  // The helper mirrors the route: unbound root is reported, not thrown.
  assert.equal(icsBody('').ok, false);
  // The clock is injected here as well: without it this assertion reads the real
  // date, and a timetable entry in the fixture falls out of the near window the
  // day after it, so the event count drifts from 3 to 2 on a calendar boundary
  // rather than on a code change.
  const body = icsBody(root, { now });
  assert.equal(body.ok, true);
  assert.equal(body.events, 3);
  assert.match(body.text, /^BEGIN:VCALENDAR/);
} finally {
  rmSync(root, { recursive: true, force: true });
}

console.log('ics: ok');
