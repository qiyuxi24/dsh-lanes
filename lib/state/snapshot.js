/**
 * Read-only views over the ledger: the injected snapshot, the task detail the
 * editor loads, the ledger overview, and the `doctor` integrity check.
 *
 * Nothing here writes ledger content. `cmdDoctor` is the one exception that
 * calls `ensureLayout` — and it explicitly refuses to scaffold a ledger that
 * does not exist, because a check that silently creates what it is checking for
 * is not a check.
 *
 * Extracted from the old writer; callers import this module directly.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { BEHAVIOR_RANGES, DEFAULT_BEHAVIOR, EXPLORE_LANE_CAP, LANE_NAME, TEXT_BUDGET, laneId } from '../foundation/defaults.js';
import { alarmAcked, readAlarmAcks } from '../domain/alarm.js';
import { daysSince, daysUntil, humanAge, priorityFor } from '../primitives/dates.js';
import { CHECKPOINT_HEADINGS, DEFAULT_LANG, SECTION_ALIASES, fieldValue, heading, sectionText } from '../foundation/format.js';
import { lastRealLine, parseResources } from '../primitives/ledger-markdown.js';
import { deriveState, ensureLayout, ledgerPresent } from './ledger-state.js';
import { STATES } from '../foundation/ledger-paths.js';
import { logDirectory, readLog } from '../primitives/log.js';
import { nextMilestone, parseChecklist, parseMilestones } from '../domain/milestones.js';
import { archivedOutcome, validateDependency } from '../domain/task-fields.js';
import { activeTasks, readTask } from '../primitives/task-io.js';
import { readProfile } from '../domain/profile.js';
import { readinessOf } from '../domain/readiness.js';
import { rulesOf } from '../domain/task-schedule.js';
import { formatRuleLine } from '../primitives/schedule-parse.js';

/** One task as the editor needs it: metadata, derived values, and every body section. */
export function taskDetail(L, slug) {
  const t = readTask(L, slug);
  if (!t) throw new Error(`Task not found: ${slug}`);
  const derivedPriority = priorityFor(t.meta);
  const sections = {
    goal: sectionText(t.body, 'goal').trim(),
    subtasks: parseChecklist(t.body, 'subtasks'),
    acceptance: sectionText(t.body, 'acceptance').trim(),
    progress: sectionText(t.body, 'progress').trim(),
    blocker: sectionText(t.body, 'blocker').trim(),
    // What the owner is being asked to accept. The panel shows it next to the
    // accept action, so a sign-off is never a blind click.
    review: sectionText(t.body, 'review').trim(),
    milestones: parseMilestones(t.body),
    resources: parseResources(t.body),
    // Optional time rules (`## Schedule`): the editor shows them, and the
    // timetable renders from exactly the same rules — one source of truth.
    schedule: rulesOf(t.body).map((rule) => ({ ...rule, line: formatRuleLine(rule) })),
  };
  let hasGoalTable = false;
  try {
    hasGoalTable = readProfile(L).goals.length > 0;
  } catch {
    hasGoalTable = false;
  }
  // Advisory SMART readiness, derived from the facts above — never stored, never
  // a gate. The editor shows which criteria a task still lacks.
  const readiness = readinessOf(
    {
      line: t.meta.line,
      description: t.meta.description,
      deadline: t.meta.deadline,
      effortHuman: t.meta.effortHuman,
      goals: t.meta.goals,
      acceptance: sections.acceptance,
      subtasks: sections.subtasks,
      milestones: sections.milestones,
    },
    { hasGoalTable },
  );
  return {
    slug,
    meta: t.meta,
    derived: {
      daysLeft: daysUntil(t.meta),
      priority: derivedPriority.priority,
      prioritySource: derivedPriority.source,
      staleDays: daysSince(t.meta.updated),
      // Provenance, not a second source of truth: `status` stays authoritative,
      // and whether a blocked task is blocked by its dependency graph or by hand
      // is surfaced for display instead of being re-derived in the panel.
      blockedBy: t.meta.status === 'blocked' ? (t.meta.blocker_cause === 'dependency' ? 'dependency' : 'manual') : null,
      dependsRemaining: Array.isArray(t.meta.depends_on)
        ? t.meta.depends_on.filter((predecessor) => archivedOutcome(L, predecessor) !== 'completed')
        : [],
      readiness,
    },
    sections,
  };
}

export function snapshot(L, { maxChars = DEFAULT_BEHAVIOR.maxSnapshotChars, stats, alarm = true, alarmDays = DEFAULT_BEHAVIOR.alarmDays, sessionId } = {}) {
  if (!existsSync(L.index)) return '';
  const { indexItems } = deriveState(L);
  let ledgerTime;
  try {
    ledgerTime = statSync(L.index).mtimeMs;
  } catch {
    ledgerTime = undefined;
  }
  const parts = ['Root: ' + L.root];
  if (ledgerTime) parts.push('Ledger last written: ' + humanAge(Date.now() - ledgerTime) + ` (${L.dir}/tasks.md)`);

  if (stats) {
    const head = stats.hasTodoWrite
      ? 'Accounting: the last todo write this session was `' + stats.lastTodoName + '` (' + humanAge(Date.now() - stats.lastTodoTime) + '); since then ' + stats.callsSince + ' tool calls, ' + stats.writesSince + ' of them write-class.'
      : 'Accounting: no ledger write this session yet (no todo_add / todo_status / todo_describe / todo_note / todo_checkpoint).';
    parts.push('\n' + head);
    if (stats.writesSince >= 3) {
      // A write-class count alone is not drift: three file edits on a question
      // that never touched the ledger is not bookkeeping the ledger missed. Only
      // warn when something is actually in progress and could have gone stale.
      const inProgress = indexItems.filter((item) => item.status === 'doing').map((item) => item.slug);
      if (inProgress.length) {
        parts.push(
          '⚠ ' + stats.writesSince + ' write-class operations since the last ledger write while ' +
            inProgress.slice(0, 3).join(', ') + ' is in progress: run todo_note / todo_checkpoint before doing more work.',
        );
      }
    }
  }

  const count = (state) => indexItems.filter((i) => i.status === state).length;
  parts.push(
    '\nTasks: ' + indexItems.length + ' (todo ' + count('todo') + ' / doing ' + count('doing') +
      ' / blocked ' + count('blocked') + ' / review ' + count('review') + '); read the full queue with todo_list.',
  );

  // Deadline / lane board first: what is due, not what is in progress.
  const live = activeTasks(L);
  const [alarmMin, alarmMax] = BEHAVIOR_RANGES.alarmDays;
  const windowDays = Number.isFinite(Number(alarmDays)) ? Math.max(alarmMin, Math.min(alarmMax, Number(alarmDays))) : DEFAULT_BEHAVIOR.alarmDays;
  // Acknowledged tasks stay out of the board, so "stop reminding me" is a ledger
  // fact and the prompt rule stops firing for them.
  const acks = alarm ? readAlarmAcks(L) : {};
  const isLive = (entry) => !alarmAcked(acks, entry.task.meta.slug);
  for (const block of [
    deadlineBoard(live, { alarm, windowDays, isLive }),
    nextMilestoneBlock(live, { alarm, windowDays }),
    laneDBlock(live),
  ]) {
    if (block) parts.push(block);
  }

  // Ownership: a task created in another DSH session carries its id, and the
  // prompt rule makes such an entry read-only without the owner's confirmation.
  // That rule was unenforceable while nothing showed the agent whose entry it is.
  // When the host does not expose a session id the plugin cannot tell, so it says
  // "bound to a session" rather than guessing "other".
  const ownerMark = (task) => {
    const source = task?.meta?.sourceSession;
    if (typeof source !== 'string' || !source) return '';
    if (typeof sessionId === 'string' && sessionId) return source === sessionId ? '' : ' [other session]';
    return ' [bound to a session]';
  };
  const review = indexItems.filter((i) => i.status === 'review');
  const blocked = indexItems.filter((i) => i.status === 'blocked');
  if (review.length) {
    const reviewTags = review.slice(0, 6).map((i) => {
      const t = readTask(L, i.slug);
      const days = daysSince(t?.meta?.updated);
      const asked = sectionText(t?.body || '', 'review').trim();
      return i.slug + (days ? '(' + days + 'd)' : '') + ownerMark(t) + (asked ? '' : ' [no review request — write one with todo_status review_request]');
    });
    parts.push('\nAwaiting review (' + review.length + '): ' + reviewTags.join(', ') + (review.length > 6 ? '…' : '') + ' (close with todo_complete plus the owner sign-off quote)');
  }
  if (blocked.length) {
    parts.push('Blocked (' + blocked.length + '): ' + blocked.slice(0, 6).map((i) => i.slug + ownerMark(readTask(L, i.slug))).join(', ') + (blocked.length > 6 ? '…' : ''));
  }

  // What the owner did in the panel since the last ledger write in the log.
  // Panel writes never pass through the agent's tools, so without this block the
  // agent cannot tell an accept from a drop, or a moved deadline from its own.
  const logEntries = readLog(L);
  let lastToolEntry = -1;
  logEntries.forEach((entry, at) => { if (!/^panel:/.test(entry.text)) lastToolEntry = at; });
  const ownerRows = logEntries.slice(lastToolEntry + 1).filter((entry) => /^panel:/.test(entry.text)).slice(-5);
  if (ownerRows.length) {
    parts.push(
      '\n[Owner actions in the panel since your last ledger write] ' + ownerRows.length + ':\n' +
        ownerRows.map((entry) => '- ' + entry.ref + ' ' + entry.time + ' ' + entry.text).join('\n'),
    );
  }

  const doing = indexItems.filter((i) => i.status === 'doing');
  if (doing.length) {
    const rows = [];
    for (const it of doing.slice(0, 6)) {
      const t = readTask(L, it.slug);
      const progress = lastRealLine(t?.body || '', 'progress');
      const block = lastRealLine(t?.body || '', 'blocker');
      const staleDays = daysSince(t?.meta?.updated);
      rows.push(
        '- [doing] ' + it.slug + ' — ' + it.title + ownerMark(t) +
          (staleDays !== undefined && staleDays >= 2 ? ' (state unchanged for ' + staleDays + 'd)' : '') +
          (progress ? '\n  Progress: ' + progress : '') +
          (block ? '\n  Blocker: ' + block : ''),
      );
    }
    parts.push('\nIn progress:\n' + rows.join('\n'));
  }

  const cp = checkpointInfo(L);
  if (cp) {
    const bits = [];
    if (cp.goal) bits.push('Goal: ' + cp.goal);
    if (cp.next) bits.push('Next: ' + cp.next);
    parts.push('\nCurrent context (' + L.dir + '/context/now.md, ' + (cp.age ?? 'unknown') + '):' + (bits.length ? '\n' + bits.join('\n') : ' empty — run todo_checkpoint'));
  }

  const dir = logDirectory(L, { limit: 3, maxChars: 160 });
  if (dir.rows.length) {
    parts.push('\nRecent log (' + dir.rows.length + ' of ' + dir.total + ' entries, newest last):\n' + dir.rows.map((r) => '- ' + r.ref + ' ' + r.time + ' ' + r.summary).join('\n'));
  }

  const hint = '\nFull text on disk: ' + L.dir + '/context/log.md (entry ids above) · context/now.md (checkpoint) · or todo_list / todo_show <slug>.';
  const body = parts.join('\n');
  if (body.length + hint.length <= maxChars) return body + hint;
  return body.slice(0, Math.max(0, maxChars - hint.length)).trimEnd() + '\n…[snapshot truncated]' + hint;
}

/**
 * `[Deadline board]`: what is due, not what is in progress.
 *
 * Acknowledged tasks are already filtered out by `isLive`, so "stop reminding
 * me" is a ledger fact rather than a prompt-level promise.
 */
function deadlineBoard(live, { alarm, windowDays, isLive }) {
  if (!alarm) return '';
  const dated = live
    .map((task) => ({ task, days: daysUntil(task.meta) }))
    .filter((entry) => typeof entry.days === 'number')
    .sort((a, b) => a.days - b.days);
  const overdue = dated.filter((entry) => entry.days < 0).filter(isLive);
  const soon = dated.filter((entry) => entry.days >= 0 && entry.days <= windowDays).filter(isLive);
  if (!overdue.length && !soon.length) return '';
  const rows = [];
  for (const { task, days } of [...overdue, ...soon].slice(0, 8)) {
    const code = laneId(task.meta.line);
    const lane = code ? `[${LANE_NAME[code]}] ` : '';
    const when = days < 0 ? `overdue ${-days}d` : days === 0 ? 'due today' : `in ${days}d`;
    rows.push(`- ${task.meta.deadline} ${lane}${task.meta.slug} — ${task.meta.title} · ${when}`);
  }
  const flag = overdue.length ? `⚠ ${overdue.length} overdue` : `${soon.length} due within ${windowDays}d`;
  return `\n[Deadline board] ${flag} (raise this in your reply; todo_alarm ack silences one):\n${rows.join('\n')}`;
}

/**
 * `[Next milestone]`: the nearest node of each task, one line.
 *
 * Milestones stay out of the deadline board — one long task would otherwise
 * flood it every week — so they get their own block with a wider horizon.
 */
function nextMilestoneBlock(live, { alarm, windowDays }) {
  if (!alarm) return '';
  const horizon = Math.max(windowDays, 14);
  const upcoming = [];
  for (const task of live) {
    const next = nextMilestone(parseMilestones(task.body));
    if (!next || typeof next.daysLeft !== 'number') continue;
    if (next.daysLeft <= horizon) upcoming.push({ task, next });
  }
  upcoming.sort((a, b) => a.next.daysLeft - b.next.daysLeft);
  if (!upcoming.length) return '';
  const rows = upcoming.slice(0, 3).map(({ task, next }) => {
    const when = next.daysLeft < 0 ? `overdue ${-next.daysLeft}d` : next.daysLeft === 0 ? 'today' : `in ${next.daysLeft}d`;
    return `- ${next.date} ${next.title} · ${task.meta.slug} (${when})`;
  });
  return `\n[Next milestone] ${upcoming.length} pending, nearest first:\n${rows.join('\n')}`;
}

/** `[Lane D]`: the no-judge lane is capped, so say how full it is. */
function laneDBlock(live) {
  const noJudge = live.filter((task) => laneId(task.meta.line) === 'explore');
  if (!noJudge.length) return '';
  return (
    `\n[Explore lane] ${noJudge.length}/${EXPLORE_LANE_CAP} (${noJudge.length >= EXPLORE_LANE_CAP ? '🔴 full — do not start another' : 'room left'}): ` +
    noJudge.map((task) => task.meta.slug).join(', ')
  );
}

function nowSection(text, names, maxChars) {
  const list = Array.isArray(names) ? names : [names];
  const alt = list.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  // Accept both the canonical `## Heading` and the bold form a human or a
  // hand-written checkpoint naturally uses (`**Heading**：`). Only looking for
  // the heading form silently reported a written checkpoint as empty.
  const m =
    new RegExp('## (?:' + alt + ')\\s*\\n+([\\s\\S]*?)(?=\\n## |$)').exec(text) ??
    new RegExp('\\*\\*(?:' + alt + ')\\*\\*\\s*[:：]?\\s*([^\\n]+)').exec(text);
  if (!m) return '';
  const line = m[1]
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('>') && !/^[（(].*[）)]$/.test(l));
  if (!line) return '';
  const clean = line.replace(/^[-*]\s*/, '');
  return clean.length > maxChars ? clean.slice(0, maxChars) + '…' : clean;
}

export function checkpointInfo(L, { maxChars = TEXT_BUDGET.checkpoint } = {}) {
  if (!existsSync(L.now)) return undefined;
  const text = readFileSync(L.now, 'utf8');
  let age;
  const chars = text.length;
  try { age = humanAge(Date.now() - statSync(L.now).mtimeMs); } catch { age = undefined; }
  return {
    path: L.now,
    age,
    chars,
    goal: nowSection(text, CHECKPOINT_HEADINGS.goal, maxChars),
    next: nowSection(text, CHECKPOINT_HEADINGS.next, maxChars),
    done: nowSection(text, CHECKPOINT_HEADINGS.done, maxChars),
  };
}

export function taskDirectory(L, { status } = {}) {
  const { indexItems } = deriveState(L);
  const rows = [];
  for (const item of indexItems) {
    if (status && item.status !== status) continue;
    const task = readTask(L, item.slug);
    rows.push({
      slug: item.slug,
      status: item.status,
      title: item.title,
      staleDays: daysSince(task?.meta?.updated),
      dependsOn: task?.meta?.depends_on,
      blocker: lastRealLine(task?.body || '', 'blocker', 120) || undefined,
      progress: lastRealLine(task?.body || '', 'progress', 160) || undefined,
    });
  }
  return rows;
}

export function overview(L) {
  const { indexItems } = deriveState(L);
  const count = (state) => indexItems.filter((i) => i.status === state).length;
  const cp = checkpointInfo(L, { maxChars: 160 });
  const log = logDirectory(L, { limit: 5, maxChars: 120 });
  return {
    root: L.root,
    dir: L.dir,
    tasks: { total: indexItems.length, todo: count('todo'), doing: count('doing'), blocked: count('blocked'), review: count('review') },
    doing: indexItems.filter((i) => i.status === 'doing').map((i) => i.slug),
    review: indexItems.filter((i) => i.status === 'review').map((i) => i.slug),
    blocked: indexItems.filter((i) => i.status === 'blocked').map((i) => i.slug),
    checkpoint: cp ? { age: cp.age, goal: cp.goal, next: cp.next } : undefined,
    log: { total: log.total, latest: log.rows.map((r) => ({ ref: r.ref, time: r.time, summary: r.summary })) },
  };
}

export function cmdDoctor(L) {
  // A read-only check must not scaffold a ledger at a root that has none —
  // reporting "no ledger yet" is honest; silently creating an empty skeleton is
  // not.
  if (!ledgerPresent(L)) {
    return { errors: [], warns: [`no ledger at ${L.root} — run todo_init to create one`], okLine: 'no ledger yet' };
  }
  ensureLayout(L);
  const errors = [];
  const warns = [];
  const { indexItems, queueRefs, problems } = deriveState(L);
  errors.push(...problems);
  const onDisk = readdirSync(L.tasks).filter((f) => f.endsWith('.md')).map((f) => f.replace(/\.md$/, ''));
  const inIndex = indexItems.map((i) => i.slug);
  for (const s of onDisk) if (!inIndex.includes(s)) errors.push(`tasks/${s}.md exists on disk but is not registered in tasks.md`);
  for (const s of inIndex) if (!onDisk.includes(s)) errors.push(`tasks.md registers ${s} but tasks/${s}.md does not exist`);
  const seen = new Set();
  for (const it of indexItems) {
    if (seen.has(it.slug)) errors.push(`duplicate registration in tasks.md: ${it.slug}`);
    seen.add(it.slug);
    if (!STATES.includes(it.status)) errors.push(`invalid state: ${it.slug} = ${it.status}`);
  }
  const queued = new Set();
  for (const r of queueRefs) {
    if (queued.has(r.slug)) errors.push(`duplicate queue entry: ${r.slug}`);
    queued.add(r.slug);
    if (!inIndex.includes(r.slug)) errors.push(`todo.md references ${r.slug}, which is not in tasks.md`);
    const item = indexItems.find((i) => i.slug === r.slug);
    if (item && item.status !== r.status) errors.push(`status mismatch for ${r.slug}: tasks.md=${item.status}, todo.md=${r.status}`);
  }
  for (const item of indexItems) {
    if (!queued.has(item.slug)) errors.push(`tasks.md registers ${item.slug} but todo.md does not`);
    const task = readTask(L, item.slug);
    if (task && task.meta.status !== item.status) errors.push(`status mismatch for ${item.slug}: tasks.md=${item.status}, detail=${task.meta.status}`);
    if (!task || task.meta.depends_on === undefined) continue;
    try { validateDependency(L, item.slug, task.meta.depends_on, task.meta.blocker_cause); }
    catch (error) { errors.push(`${item.slug}: ${error.message}`); }
    if (task.meta.status === 'blocked' && task.meta.blocker_cause === 'dependency' && Array.isArray(task.meta.depends_on) && task.meta.depends_on.length && task.meta.depends_on.every((s) => archivedOutcome(L, s) === 'completed')) errors.push(`${item.slug} has completed predecessors but remains dependency-blocked`);
  }
  const archivedFiles = readdirSync(L.archived).filter((f) => f.endsWith('.md'));
  for (const f of archivedFiles) {
    const text = readFileSync(join(L.archived, f), 'utf8');
    if (!new RegExp(`^## (?:${SECTION_ALIASES.delivery.join('|')})\\s*$`, 'm').test(text)) errors.push(`archived/${f} has no \`${heading('delivery', DEFAULT_LANG)}\` section`);
    if (!String(fieldValue(text, 'signoff') ?? '').trim()) errors.push(`archived/${f} delivery record has no sign-off quote`);
    if (!String(fieldValue(text, 'evidence') ?? '').trim()) errors.push(`archived/${f} delivery record has no evidence`);
  }
  for (const s of onDisk) {
    const t = readTask(L, s);
    if (t && t.meta.status === 'review') warns.push(`${s} is in review, awaiting the owner sign-off`);
  }
  if (!existsSync(L.now)) warns.push('context/now.md does not exist (todo_checkpoint has not run yet)');
  const okLine = errors.length
    ? `tasks=${onDisk.length} archived=${archivedFiles.length} queue=${queueRefs.length}, ${errors.length} error(s)`
    : `OK  tasks=${onDisk.length} archived=${archivedFiles.length} queue=${queueRefs.length}, no errors`;
  return { errors, warns, okLine };
}
