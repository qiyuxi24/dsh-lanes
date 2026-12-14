#!/usr/bin/env node
// SMART readiness: the five-criteria check is derived from facts already on the
// task, never stored — so these cases pin the derivation, not a UI.
import assert from 'node:assert/strict';
import { readinessOf } from '../lib/domain/readiness.js';

// A fully-formed task meets all five.
{
  const r = readinessOf(
    {
      line: 'graded',
      description: 'Write the report',
      acceptance: 'Passes the rubric',
      milestones: [{ date: '2026-12-20', title: 'draft' }],
      effortHuman: 6,
      deadline: '2026-12-20',
      goals: ['g-exam'],
    },
    { hasGoalTable: true },
  );
  assert.equal(r.score, 5);
  assert.deepEqual(r.missing, []);
  assert.equal(r.explore, false);
}

// A bare task under a goal table is missing everything except relevance.
{
  const r = readinessOf({ line: 'main' }, { hasGoalTable: true });
  assert.equal(r.criteria.relevant, false); // goal table exists, no goals linked
  assert.deepEqual(r.missing, ['specific', 'measurable', 'achievable', 'relevant', 'timeBound']);
  assert.equal(r.score, 0);
}

// Without a goal table, a lane makes the task "relevant" rather than failing it.
{
  const r = readinessOf({ line: 'main' }, { hasGoalTable: false });
  assert.equal(r.criteria.relevant, true);
  assert.deepEqual(r.missing, ['specific', 'measurable', 'achievable', 'timeBound']);
}

// A legacy single-letter lane is accepted exactly like its word.
{
  const r = readinessOf({ line: 'A', deadline: '2026-12-20' });
  assert.equal(r.criteria.timeBound, true);
  assert.equal(r.criteria.relevant, true);
}

// The explore lane is exempt from time-bound by design — a missing deadline is not a fault.
{
  const r = readinessOf({ line: 'explore' });
  assert.equal(r.criteria.timeBound, true);
  assert.equal(r.explore, true);
  assert.ok(!r.missing.includes('timeBound'));
}

// Specific is satisfied by acceptance or subtasks even with no description.
{
  assert.equal(readinessOf({ line: 'main', subtasks: [{ text: 'a', done: false }] }).criteria.specific, true);
  assert.equal(readinessOf({ line: 'main', acceptance: 'x' }).criteria.specific, true);
}

// Measurable needs acceptance or a milestone, not just a description.
{
  assert.equal(readinessOf({ line: 'main', description: 'd' }).criteria.measurable, false);
  assert.equal(readinessOf({ line: 'main', milestones: [{ date: '2026-12-20', title: 'm' }] }).criteria.measurable, true);
}

// The empty scaffold (a blank `- ` acceptance bullet, one blank subtask row)
// must not count as "specific" or "measurable" — only real text does.
{
  const bare = readinessOf({ line: 'main', acceptance: '- ', subtasks: [{ text: '', done: false }] });
  assert.equal(bare.criteria.specific, false);
  assert.equal(bare.criteria.measurable, false);
  const real = readinessOf({ line: 'main', acceptance: '- Passes the rubric' });
  assert.equal(real.criteria.specific, true);
  assert.equal(real.criteria.measurable, true);
}

// Achievable wants a positive effort estimate; zero/absent/string-garbage do not count.
{
  assert.equal(readinessOf({ line: 'main', effortHuman: 0 }).criteria.achievable, false);
  assert.equal(readinessOf({ line: 'main' }).criteria.achievable, false);
  assert.equal(readinessOf({ line: 'main', effortHuman: '4' }).criteria.achievable, true);
}

// Defensive: a non-object or empty call still returns a total result.
{
  const r = readinessOf();
  assert.equal(r.total, 5);
  assert.equal(r.score, 0);
}

console.log('readiness: ok');
