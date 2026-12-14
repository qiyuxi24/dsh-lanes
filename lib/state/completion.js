/**
 * Closing a task: the completion gate, the delivery record, dependency
 * promotion, and the repeat spawner.
 *
 * This is the one place a task leaves the active board, and the one place the
 * "an agent cannot close its own work" rule is enforced. Keeping it in its own
 * module means that rule has exactly one home instead of living in the middle
 * of a 1400-line file.
 *
 * Extracted from the old writer; callers import this module directly.
 */
import { existsSync, readFileSync, unlinkSync } from 'node:fs';

import { REPEAT_RULES, addRepeat, dueDateOf, localDay } from '../primitives/dates.js';
import { fieldLine, heading } from '../foundation/format.js';
import { ledgerLang } from '../primitives/language.js';
import { appendLog } from '../primitives/log.js';
import { loadState, saveState } from './ledger-state.js';
import { archivedOutcome } from '../domain/task-fields.js';
import { cmdAdd } from './task-repo.js';
import { readTask, taskPath, writeTaskAt } from '../primitives/task-io.js';

function reconcileCompletion(L, slug) {
  const { indexItems, queueRefs } = loadState(L);
  const nextIndex = indexItems.filter((item) => item.slug !== slug);
  const nextQueue = queueRefs.filter((item) => item.slug !== slug);
  let changed = nextIndex.length !== indexItems.length || nextQueue.length !== queueRefs.length;
  const transitions = [];
  for (const item of nextIndex) {
    const task = readTask(L, item.slug);
    if (!task) continue;
    const predecessors = task.meta.depends_on;
    const eligible = task.meta.blocker_cause === 'dependency' && Array.isArray(predecessors) && predecessors.length > 0 && predecessors.includes(slug) && predecessors.every((predecessor) => archivedOutcome(L, predecessor) === 'completed');
    if (eligible && task.meta.status === 'blocked') {
      task.meta.status = 'todo';
      task.meta.updated = localDay();
      writeTaskAt(L, task.path, task.meta, task.body);
      transitions.push(item.slug);
    }
    if (eligible && task.meta.status === 'todo') {
      if (item.status !== 'todo') { item.status = 'todo'; changed = true; }
      const queue = nextQueue.find((entry) => entry.slug === item.slug);
      if (queue && queue.status !== 'todo') { queue.status = 'todo'; changed = true; }
      if (!queue) { nextQueue.push({ slug: item.slug, status: 'todo' }); changed = true; }
    }
  }
  if (changed) saveState(L, { indexItems: nextIndex, queueRefs: nextQueue });
  for (const dependent of transitions) {
    const marker = `todo_dependency ${dependent} → todo`;
    if (!readFileSync(L.log, 'utf8').includes(marker)) appendLog(L, marker);
  }
}

/**
 * A repeating task spawns its next instance when it is completed. Only a real
 * completion does this (a drop stops the series). The next slug carries the due
 * date so repeats never collide with each other or with the archived copy.
 */
function spawnNextRepeat(L, meta) {
  const rule = typeof meta?.repeat === 'string' ? meta.repeat.trim().toLowerCase() : '';
  if (!REPEAT_RULES.includes(rule)) return null;
  const base = dueDateOf(meta) || localDay();
  const next = addRepeat(base, rule);
  if (!next) return null;
  let slug = `${meta.slug}-${next}`;
  let suffix = 2;
  while (existsSync(taskPath(L, slug)) || existsSync(taskPath(L, slug, 'archived'))) {
    slug = `${meta.slug}-${next}-${suffix++}`;
  }
  cmdAdd(L, {
    slug,
    title: meta.title || meta.slug,
    description: meta.description,
    line: meta.line,
    deadline: next,
    judge: meta.judge,
    files: Array.isArray(meta.files) ? meta.files : [],
    effortHuman: meta.effortHuman,
    effortAi: meta.effortAi,
    aiDoable: meta.aiDoable,
    goals: Array.isArray(meta.goals) ? meta.goals : undefined,
    repeat: rule,
  });
  appendLog(L, `todo_repeat ${meta.slug} → ${slug} (${rule}, due ${next})`);
  return slug;
}

function finalize(L, args, { conclusion }) {
  if (typeof args.evidence !== 'string' || !args.evidence.trim()) throw new Error('Missing evidence (acceptance proof)');
  if (typeof args.signoff !== 'string' || !args.signoff.trim()) throw new Error('Missing signoff (the owner words confirming closure)');
  const t = readTask(L, args.slug);
  if (!t) {
    if (conclusion === 'completed' && archivedOutcome(L, args.slug) === 'completed') {
      reconcileCompletion(L, args.slug);
      return `archived ${args.slug} → ${L.dir}/archived/${args.slug}.md`;
    }
    throw new Error(`Task not found: ${args.slug}`);
  }
  // Completion gate: the agent can only move a task to review. Only a human
  // confirmation (the ledger panel button) may archive it. Without this, a model
  // that declares "done" makes the whole board untrustworthy.
  if (args.confirmedBy !== 'human') {
    if (t.meta.status !== 'review') {
      throw new Error(
        `${args.slug} is ${t.meta.status}. Move it to review with todo_status, then ask the owner to confirm — an agent cannot close a task by itself.`,
      );
    }
    throw new Error(
      `${args.slug} is in review and needs the owner. Do not close it yourself: ask the owner to accept it from the ledger panel (or quote their sign-off in a human-confirmed close).`,
    );
  }
  const today = localDay();
  const lang = ledgerLang(L);
  const record = `\n${heading('delivery', lang)}

${fieldLine('completedOn', today, lang)}
${fieldLine('outcome', conclusion, lang)}
${fieldLine('deliverables', '', lang).trimEnd()}
${(args.files || []).map((f) => `  - \`${f}\``).join('\n') || '  - (not registered)'}
${fieldLine('evidence', args.evidence, lang)}
${fieldLine('signoff', args.signoff, lang)}
${fieldLine('leftover', args.legacy || 'none', lang)}
`;
  t.meta.status = 'archived';
  t.meta.archived = today;
  t.meta.updated = today;
  const dest = taskPath(L, args.slug, 'archived');
  if (existsSync(dest)) {
    if (conclusion !== 'completed' || archivedOutcome(L, args.slug) !== 'completed') throw new Error(`Conflicting archive: ${args.slug}`);
  } else writeTaskAt(L, dest, t.meta, t.body.trimEnd() + '\n' + record);
  unlinkSync(t.path);
  if (conclusion === 'completed') reconcileCompletion(L, args.slug);
  // The task file is gone now; rebuild both indexes from what remains so a
  // completed or dropped task can never linger in todo.md / tasks.md.
  saveState(L);
  if (conclusion === 'completed') {
    try { spawnNextRepeat(L, t.meta); } catch (error) { appendLog(L, `todo_repeat ${args.slug} failed — ${error.message}`); }
  }
  const marker = `${args.slug} archived — ${conclusion}`;
  if (!readFileSync(L.log, 'utf8').includes(marker)) appendLog(L, marker);
  return `archived ${args.slug} → ${L.dir}/archived/${args.slug}.md`;
}

export const cmdComplete = (L, args) => finalize(L, args, { conclusion: 'completed' });
export const cmdArchive = (L, args) => {
  if (!args.reason) throw new Error('archive requires reason (why the task is dropped)');
  return finalize(L, args, { conclusion: `dropped: ${args.reason}` });
};

/** Owner-only closure: the panel path stamps confirmedBy: 'human'. */
export const cmdAccept = (L, args) => finalize(L, { ...args, confirmedBy: 'human' }, { conclusion: 'completed' });
export const cmdAcceptDrop = (L, args) => {
  if (!args.reason) throw new Error('archive requires reason (why the task is dropped)');
  return finalize(L, { ...args, confirmedBy: 'human' }, { conclusion: `dropped: ${args.reason}` });
};
