/**
 * Task records — the CRUD commands over `tasks/<slug>.md`, plus the validation
 * helpers they share.
 *
 * This is the write path for a task's own file: create, relabel, retitle,
 * re-status, edit metadata, rewrite one body section, set milestones and
 * resources, append progress, and move an entry to `trash/`. Everything here
 * reads or writes exactly one task (plus the generated indexes it rebuilds).
 *
 * Extracted from the old writer; callers import this module directly.
 */
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { EXPLORE_LANE_CAP, KINDS, LANES, laneId, laneLetter } from '../foundation/defaults.js';
import { validSlug, validSlugLike } from '../foundation/slug.js';
import { isDayKey, localDay, localStamp, parseDeadline } from '../primitives/dates.js';
import { SECTION_ALIASES, heading, resolveLang } from '../foundation/format.js';
import { oneLine, readFrontmatter } from '../primitives/frontmatter.js';
import { ledgerLang, setLedgerLang } from '../primitives/language.js';
import {
  RESOURCE_KINDS,
  WRITABLE_SECTIONS,
  removeSection,
  renderResources,
  replaceSection,
  sectionGuard,
} from '../primitives/ledger-markdown.js';
import { loadState, readState, saveState, template, ensureLayout } from './ledger-state.js';
import { STATES } from '../foundation/ledger-paths.js';
import { appendLog } from '../primitives/log.js';
import { renderChecklist, renderMilestones } from '../domain/milestones.js';
import { activeTasks, readTask, taskPath, writeTaskAt } from '../primitives/task-io.js';
import { readSchedule } from '../domain/schedule.js';
import { sameEventTitle } from '../primitives/schedule-parse.js';import { renderRules, rulesFromLines } from '../domain/task-schedule.js';
import { archivedOutcome, goalTagsValue, hoursValue, repeatValue, scoreValue, validateDependency } from '../domain/task-fields.js';

// One rule for every entry point: starts with a letter/digit, then letters,
// digits and hyphens only, and short enough to be a real file name (a bare
// `-lead` or a 300-char slug used to create a task that could never be renamed
// or would blow up with a raw ENOENT).
export function cmdAdd(L, { slug, title, description, status, files = [], depends_on, blocker_cause, language, line, deadline, judge, kind, parent, priority, sourceSession, urgency, importance, effortHuman, effortAi, aiDoable, goals, repeat, schedule }) {
  if (!validSlug(slug)) throw new Error('slug must be kebab-case, e.g. rebuild-store');
  const statusProvided = status !== undefined && status !== null && status !== '';
  const baseStatus = statusProvided ? status : 'todo';
  if (!STATES.includes(baseStatus)) throw new Error(`Invalid state: ${baseStatus}`);
  ensureLayout(L);
  if (resolveLang(language)) setLedgerLang(L, language);
  if (existsSync(taskPath(L, slug)) || existsSync(taskPath(L, slug, 'archived'))) throw new Error(`Task already exists: ${slug}`);
  const extra = {};
  const lane = laneId(line);
  if (typeof line === 'string' && line.trim()) {
    if (!lane) throw new Error(`line must be one of ${LANES.join(' / ')}`);
    if (lane === 'explore') {
      const running = activeTasks(L).filter((t) => laneId(t.meta.line) === 'explore');
      if (running.length >= EXPLORE_LANE_CAP) {
        throw new Error(`The explore lane is full (cap ${EXPLORE_LANE_CAP}): ${running.map((t) => t.meta.slug).join(', ')}. Close one, or move this task to graded / main / creative.`);
      }
    }
    extra.line = laneLetter(lane);
  }
  if (typeof deadline === 'string' && deadline.trim()) {
    const parsed = parseDeadline(deadline);
    if (!parsed) throw new Error('deadline must be YYYY-MM-DD or YYYY-MM-DD HH:mm');
    // A one-off schedule entry that already names this event is the same event
    // registered twice; keep one record.
    const scheduleName = (typeof title === 'string' && title.trim())
      ? title.trim()
      : (typeof description === 'string' && description.trim() ? description.trim() : slug);
    const oneOff = readSchedule(L).entries.find(
      (entry) => entry.when.kind === 'date' && entry.when.date === parsed.date && sameEventTitle(scheduleName, entry.title),
    );
    if (oneOff) {
      throw new Error(`"${oneOff.title}" is already in the schedule on ${parsed.date}; register it once — drop the schedule entry or edit it instead of also adding a task`);
    }
    extra.deadline = parsed.text;
  }
  if (typeof judge === 'string' && judge.trim()) extra.judge = judge.trim();
  if (lane === 'explore' && !extra.judge) extra.judge = 'none';
  // `kind` is an optional display tag (timetable colour/icon), never a required
  // concept: a task without one is still a perfectly ordinary task.
  if (kind !== undefined && kind !== null && String(kind).trim()) {
    const k = String(kind).trim().toLowerCase();
    if (!KINDS.includes(k)) throw new Error(`kind must be one of ${KINDS.join(' / ')}`);
    extra.kind = k;
  }
  // Optional parent: a child task (e.g. an assignment or exam) that belongs to a
  // larger project/course. It is a membership link, not a dependency.
  if (typeof parent === 'string' && parent.trim()) {
    const p = parent.trim();
    if (!validSlugLike(p)) throw new Error('parent must be a task slug');
    if (p === slug) throw new Error('a task cannot be its own parent');
    if (!existsSync(taskPath(L, p)) && !existsSync(taskPath(L, p, 'archived'))) throw new Error(`parent task not found: ${p}`);
    extra.parent = p;
  }
  const rep = repeatValue(repeat);
  if (rep) extra.repeat = rep;
  const u = scoreValue(urgency, 'urgency');
  if (u !== undefined) extra.urgency = u;
  const imp = scoreValue(importance, 'importance');
  if (imp !== undefined) extra.importance = imp;
  const hHuman = hoursValue(effortHuman, 'effortHuman');
  if (hHuman !== undefined) extra.effortHuman = hHuman;
  const hAi = hoursValue(effortAi, 'effortAi');
  if (hAi !== undefined) extra.effortAi = hAi;
  if (typeof aiDoable === 'boolean') extra.aiDoable = aiDoable;
  const tagged = goalTagsValue(L, goals);
  if (Array.isArray(tagged) && tagged.length) extra.goals = tagged;
  // A new task's files go into its `## Resources` section (kind=file), built by
  // template(); they are not written to the frontmatter.
  const cleanFiles = (Array.isArray(files) ? files : []).map((file) => String(file).trim()).filter(Boolean);
  if (typeof sourceSession === 'string' && sourceSession.trim()) {
    const source = sourceSession.trim();
    if (/\r|\n/.test(source) || source.length > 300) throw new Error('sourceSession must be a single line of at most 300 characters');
    extra.sourceSession = source;
  }
  // A model-supplied priority is deliberately not stored anywhere: the level is
  // derived from the deadline, and only a human override (prioritySource=human)
  // can replace it. Keeping a dead `suggestedPriority` field only invited drift.
  const hasDeps = Array.isArray(depends_on) && depends_on.length > 0;
  // Matching the documented contract: a task that names predecessors starts
  // blocked (blocker_cause: dependency) until every one is formally completed.
  // An explicit, different, non-blocking state is still honoured.
  const cause = blocker_cause ?? (hasDeps && !statusProvided ? 'dependency' : undefined);
  const dependency = validateDependency(L, slug, depends_on, cause);
  const satisfied = hasDeps && cause === 'dependency' && depends_on.every((predecessor) => archivedOutcome(L, predecessor) === 'completed');
  let state = baseStatus;
  if (hasDeps && cause === 'dependency' && (baseStatus === 'todo' || baseStatus === 'blocked')) {
    state = satisfied ? 'todo' : 'blocked';
  }
  const t = title || slug;
  const note = typeof description === 'string' ? description.trim() : '';
  // Time rules are optional and live in the body's `## Schedule` section, never
  // in the frontmatter (the ledger stays a plain-Markdown task file).
  const rules = rulesFromLines(schedule);
  let text = template(slug, t, state, cleanFiles, dependency, ledgerLang(L), note, extra);
  if (Array.isArray(rules) && rules.length) {
    text = replaceSection(text, 'schedule', renderRules(rules), ledgerLang(L));
  }
  writeFileSync(taskPath(L, slug), text, 'utf8');
  const { indexItems, queueRefs } = loadState(L);
  indexItems.push({ status: state, slug, title: oneLine(note || t), link: `tasks/${slug}.md` });
  queueRefs.push({ status: state, slug });
  saveState(L, { indexItems, queueRefs });
  appendLog(L, `todo_add ${slug} [${state}] — ${note || t}`);
  return `added ${slug} [${state}] → ${L.dir}/tasks/${slug}.md`;
}

export function cmdList(L, { status } = {}) {
  const { indexItems } = readState(L);
  const rows = status ? indexItems.filter((i) => i.status === status) : indexItems;
  if (!rows.length) return '(none)';
  return rows.map((r) => `[${r.status}] ${r.slug} — ${r.title}`).join('\n');
}

export function cmdShow(L, slug) {
  const t = readTask(L, slug);
  if (!t) throw new Error(`Task not found: ${slug}`);
  return readFileSync(t.path, 'utf8');
}

export function cmdStatus(L, { slug, state, reviewRequest }) {
  if (!STATES.includes(state)) throw new Error(`State must be one of ${STATES.join(' / ')}`);
  if (!validSlug(slug)) throw new Error('invalid task slug');
  const t = readTask(L, slug);
  if (!t) throw new Error(`Task not found: ${slug}`);
  if (state === 'blocked' && t.meta.status !== 'blocked' && t.meta.blocker_cause === 'dependency') t.meta.blocker_cause = 'manual';
  t.meta.status = state;
  t.meta.updated = localDay();
  // The review request travels with the state change: moving a task to `review`
  // is the moment the agent states what the owner has to accept, so the two
  // cannot drift apart into "review with nothing to read".
  const request = typeof reviewRequest === 'string' ? reviewRequest.trim() : '';
  const body = request ? replaceSection(t.body, 'review', sectionGuard(request), ledgerLang(L)) : t.body;
  writeTaskAt(L, t.path, t.meta, body);
  const { indexItems, queueRefs } = loadState(L);
  const idx = indexItems.find((i) => i.slug === slug);
  if (idx) idx.status = state;
  else indexItems.push({ status: state, slug, title: t.meta.title || slug, link: `tasks/${slug}.md` });
  const q = queueRefs.find((r) => r.slug === slug);
  if (q) q.status = state;
  else queueRefs.push({ status: state, slug });
  saveState(L, { indexItems, queueRefs });
  appendLog(L, `todo_status ${slug} → ${state}${request ? ' (review request written)' : ''}`);
  return `${slug} → ${state}${request ? ` (review request: ${oneLine(request).slice(0, 80)})` : ''}`;
}

export function cmdDescribe(L, { slug, description }) {
  const note = typeof description === 'string' ? description.trim() : '';
  if (!note) throw new Error('description must be a non-empty string');
  if (!validSlug(slug)) throw new Error('invalid task slug');
  const t = readTask(L, slug);
  if (!t) throw new Error(`Task not found: ${slug}`);
  t.meta.description = note;
  t.meta.updated = localDay();
  writeTaskAt(L, t.path, t.meta, t.body);
  const { indexItems, queueRefs } = loadState(L);
  const label = oneLine(note);
  const idx = indexItems.find((i) => i.slug === slug);
  if (idx) idx.title = label;
  else indexItems.push({ status: t.meta.status, slug, title: label, link: `tasks/${slug}.md` });
  saveState(L, { indexItems, queueRefs });
  appendLog(L, `todo_describe ${slug} — ${note}`);
  return `description of ${slug} → ${note}`;
}


/**
 * Remove one entry from the board. The files are **moved to `trash/`**, not
 * deleted: the panel's whole model is recoverable, and an agent that could
 * destroy a task outright was the one irreversible path in it. The removal
 * reason and stamp are written into a `Removal` section so the trash entry
 * explains itself, and `cmdRestore` puts it back.
 */
export function cmdRemove(L, { slug, reason }) {
  if (!validSlugLike(slug)) throw new Error('invalid task slug');
  const why = typeof reason === 'string' ? reason.trim() : '';
  if (!why) throw new Error('remove requires reason (why the task entry is deleted)');
  const active = taskPath(L, slug);
  const archived = taskPath(L, slug, 'archived');
  const hasActive = existsSync(active);
  const hasArchived = existsSync(archived);
  if (!hasActive && !hasArchived) throw new Error(`Task not found: ${slug}`);
  const { indexItems } = loadState(L);
  const dependents = indexItems
    .filter((item) => item.slug !== slug)
    .filter((item) => {
      const task = readTask(L, item.slug);
      return Array.isArray(task?.meta?.depends_on) && task.meta.depends_on.includes(slug);
    })
    .map((item) => item.slug);
  const stamp = localStamp();
  mkdirSync(L.trash, { recursive: true });
  const moved = [];
  const move = (from, to) => {
    const { meta, body } = readFrontmatter(readFileSync(from, 'utf8'));
    const noted = replaceSection(body, 'removal', `- removed: ${stamp}\n- reason: ${oneLine(why)}`, ledgerLang(L));
    writeTaskAt(L, to, meta, noted);
    unlinkSync(from);
    moved.push(to);
  };
  // Unlink the files first, then regenerate the indexes — otherwise the derived
  // saveState would still see the file and keep it registered.
  if (hasActive) move(active, join(L.trash, `${slug}.md`));
  if (hasArchived) move(archived, join(L.trash, `${slug}.archived.md`));
  saveState(L);
  const removed = [hasActive ? `tasks/${slug}.md` : undefined, hasArchived ? `archived/${slug}.md` : undefined].filter(Boolean).join(' + ');
  appendLog(L, `todo_remove ${slug} — ${why}`);
  const note = dependents.length ? `; still referenced by depends_on: ${dependents.join(', ')}` : '';
  return `moved ${slug} to ${L.dir}/trash/ (${removed}): ${why}${note}. Recoverable with todo_restore or the panel's History.`;
}

export function appendTaskProgress(L, slug, note) {
  const task = readTask(L, slug);
  if (!task) return false;
  const text = readFileSync(task.path, 'utf8');
  // Collapse to a single line so a note cannot inject a `## Blocker` heading
  // into the progress section.
  const line = '- ' + localDay() + ' ' + oneLine(note);
  const marker = new RegExp(`^## (?:${SECTION_ALIASES.progress.join('|')})\\s*$`, 'm');
  const match = marker.exec(text);
  let next;
  if (!match) {
    next = text.trimEnd() + `\n\n${heading('progress', ledgerLang(L))}\n\n` + line + '\n';
  } else {
    const start = match.index + match[0].length;
    const rest = text.slice(start);
    const found = rest.search(/^## /m);
    const end = found < 0 ? text.length : start + found;
    const section = text
      .slice(start, end)
      .split(/\r?\n/)
      .filter((l) => !/^\s*[（(].*[）)]\s*$/.test(l))
      .join('\n')
      .replace(/\s+$/, '');
    next = text.slice(0, start) + (section ? section + '\n' : '\n') + line + '\n\n' + text.slice(end);
  }
  writeFileSync(task.path, next, 'utf8');
  return true;
}

/** Write one body section of a task. Progress stays append-only; milestones are separate. */
export function cmdSetSection(L, { slug, section, text }) {
  const name = String(section ?? '');
  if (!WRITABLE_SECTIONS.includes(name)) throw new Error(`section must be one of ${WRITABLE_SECTIONS.join(' / ')}`);
  const t = readTask(L, slug);
  if (!t) throw new Error(`Task not found: ${slug}`);
  const raw = String(text ?? '');
  const body = name === 'subtasks' ? (Array.isArray(text) ? renderChecklist(text) : sectionGuard(raw)) : sectionGuard(raw);
  const next = replaceSection(t.body, name, body, ledgerLang(L));
  if (next === t.body) return `${slug}: ${name} unchanged`;
  t.meta.updated = localDay();
  writeTaskAt(L, t.path, t.meta, next);
  appendLog(L, `todo_edit ${slug} — ${name} section rewritten`);
  return `${slug}: ${name} section saved`;
}

/**
 * Milestones are the nodes of a long task (a weekly lab report, a mock exam
 * series). They live inside the task file so one task stays one task: turning
 * every node into its own task would flood the queue and the no-judge cap.
 * The line format is `- [ ] YYYY-MM-DD title`, `[x]` meaning done.
 */
export function cmdSetMilestones(L, { slug, milestones }) {
  if (!Array.isArray(milestones)) throw new Error('milestones must be an array');
  const list = milestones.map((m, index) => {
    const date = String(m?.date ?? '').trim();
    const title = String(m?.title ?? '').trim();
    if (!isDayKey(date)) throw new Error(`milestone ${index + 1}: "${date}" is not a real date (expected YYYY-MM-DD)`);
    const [y, mo, d] = date.split('-').map(Number);
    const probe = new Date(y, mo - 1, d);
    if (probe.getFullYear() !== y || probe.getMonth() !== mo - 1 || probe.getDate() !== d) throw new Error(`milestone ${index + 1}: not a real date: ${date}`);
    if (!title) throw new Error(`milestone ${index + 1}: title must not be empty`);
    if (/[\r\n]/.test(title) || title.length > 200) throw new Error(`milestone ${index + 1}: title must be a single line of at most 200 characters`);
    return { done: m?.done === true, date, title };
  }).sort((a, b) => a.date.localeCompare(b.date));
  const t = readTask(L, slug);
  if (!t) throw new Error(`Task not found: ${slug}`);
  const next = replaceSection(t.body, 'milestones', renderMilestones(list), ledgerLang(L));
  t.meta.updated = localDay();
  writeTaskAt(L, t.path, t.meta, next);
  appendLog(L, `todo_edit ${slug} — milestones ${list.length} (${list.filter((m) => m.done).length} done)`);
  return `${slug}: ${list.length} milestone(s) saved`;
}

/**
 * A task's resources are pointers, never copies: a URL, a file/image/folder
 * path (ledger-relative or absolute), or a DSH session id. Only the pointer is
 * stored — the file stays where it is, so a moved file shows up as a path the
 * user can fix rather than stale copied content.
 */
export function cmdSetResources(L, { slug, resources }) {
  if (!Array.isArray(resources)) throw new Error('resources must be an array');
  const clean = [];
  const seen = new Set();
  resources.forEach((item, index) => {
    const kind = String(item?.kind ?? '').trim();
    const target = String(item?.target ?? '').trim();
    const title = String(item?.title ?? '').trim();
    if (!RESOURCE_KINDS.includes(kind)) throw new Error(`resource ${index + 1}: kind must be ${RESOURCE_KINDS.join(' / ')}`);
    if (!target || /[\r\n]/.test(target) || target.length > 500) throw new Error(`resource ${index + 1}: target must be one line of at most 500 characters`);
    // The title is rendered into the task body, so it must not carry a newline
    // (which would forge a heading) or exceed the same bound as the target.
    if (title && (/[\r\n]/.test(title) || title.length > 500)) throw new Error(`resource ${index + 1}: title must be one line of at most 500 characters`);
    if (kind === 'link' && !/^https?:\/\//i.test(target)) throw new Error(`resource ${index + 1}: a link must start with http:// or https://`);
    // Paths accept both ledger-relative and absolute forms. Relative is
    // preferred (it survives a machine change), but paths harvested from a
    // conversation are often absolute — record them as the user gave them.
    const key = `${kind}\u0000${kind === 'link' ? target.toLowerCase() : target.replace(/\\/g, '/')}`;
    if (seen.has(key)) return; // dedupe: one pointer, once
    seen.add(key);
    clean.push({ kind, target, title: title || undefined });
  });
  const t = readTask(L, slug);
  if (!t) throw new Error(`Task not found: ${slug}`);
  // Resources is the single source of truth: render the new rows and drop the
  // retired `## Related files` body section so readTask cannot lift it back
  // into meta.files on the next write (cmdStatus/cmdEdit/completion).
  const withoutLegacy = removeSection(t.body, 'files');
  const next = replaceSection(withoutLegacy, 'resources', renderResources(clean), ledgerLang(L));
  t.meta.updated = localDay();
  // meta.files is a read-time projection; writeTaskAt would fold whatever it
  // finds there back into Resources. Clear it so stale pointers cannot return.
  delete t.meta.files;
  writeTaskAt(L, t.path, t.meta, next);
  appendLog(L, `todo_edit ${slug} — resources ${clean.length}`);
  return `${slug}: ${clean.length} resource(s) saved`;
}
