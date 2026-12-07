import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DEFAULT_BEHAVIOR, D_LANE_CAP, PRIORITY_LADDER, TEXT_BUDGET } from './defaults.js';
import { readProfile, writeProfile } from './profile.js';
import { reminderCandidates } from './reminders.js';
// L0 pure primitives live in dates.js now; store re-exports them so every
// existing caller keeps working while the implementation moves down a layer.
import {
  PRIORITIES,
  REPEAT_RULES,
  addRepeat,
  localDay,
  localStamp,
  parseDeadline,
  dueDateOf,
  dueTimeOf,
  deadlineAt,
  daysUntil,
  daysSince,
  priorityFor,
  humanAge,
} from './dates.js';
export {
  PRIORITIES,
  REPEAT_RULES,
  addRepeat,
  localDay,
  localStamp,
  parseDeadline,
  dueDateOf,
  dueTimeOf,
  deadlineAt,
  daysUntil,
  daysSince,
  priorityFor,
  humanAge,
} from './dates.js';
// L1 frontmatter (pure) — store re-exports so callers are unaffected.
import { readFrontmatter, renderFrontmatter, oneLine } from './frontmatter.js';
export { readFrontmatter, renderFrontmatter, oneLine } from './frontmatter.js';
// L2 milestone/checklist primitives (pure).
import { parseMilestones, renderMilestones, parseChecklist, renderChecklist, nextMilestone } from './milestones.js';
export { parseMilestones, renderMilestones, parseChecklist, renderChecklist, nextMilestone } from './milestones.js';
import {
  DEFAULT_LANG,
  SECTION_ALIASES,
  TEMPLATE,
  detailLabel,
  fieldLine,
  fieldPattern,
  fieldValue,
  heading,
  placeholder,
  resolveLang,
  sectionText,
} from './format.js';

/** Display/validation order of task states — the single copy every layer uses. */
export const STATES = ['doing', 'todo', 'review', 'blocked'];

/** Lane D's concurrency cap and the deadline ladder come from `defaults.js`. */
export { D_LANE_CAP };

/** Priority ladder, most urgent first. Derived from the deadline, never picked by the model. */
// (PRIORITIES is defined in dates.js and re-exported above.)

export const LEDGER_DIRS = ['_todo', 'todo'];

export const LANGUAGE_FILE = 'language';

export function ledgerLang(L) {
  try {
    const stored = resolveLang(readFileSync(join(L.context, LANGUAGE_FILE), 'utf8'));
    return stored || DEFAULT_LANG;
  } catch {
    return DEFAULT_LANG;
  }
}

export function setLedgerLang(L, value) {
  const lang = resolveLang(value);
  if (!lang) return ledgerLang(L);
  mkdirSync(L.context, { recursive: true });
  writeFileSync(join(L.context, LANGUAGE_FILE), `${lang}\n`, 'utf8');
  return lang;
}

export function ledgerDirName(root) {
  for (const name of LEDGER_DIRS) if (existsSync(join(root, name))) return name;
  return LEDGER_DIRS[0];
}

export function findRoot(startDir, maxDepth = 12) {
  let dir = resolve(startDir);
  for (let i = 0; i < maxDepth; i++) {
    for (const name of LEDGER_DIRS) if (existsSync(join(dir, name, 'tasks.md'))) return dir;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return undefined;
}

export function layout(root) {
  const base = join(root, ledgerDirName(resolve(root)));
  return {
    root: resolve(root),
    base,
    dir: ledgerDirName(resolve(root)),
    queue: join(base, 'todo.md'),
    index: join(base, 'tasks.md'),
    tasks: join(base, 'tasks'),
    archived: join(base, 'archived'),
    trash: join(base, 'trash'),
    materials: join(base, 'materials'),
    context: join(base, 'context'),
    now: join(base, 'context', 'now.md'),
    log: join(base, 'context', 'log.md'),
    profile: join(base, 'profile.md'),
  };
}

const QUEUE_HEAD =
  '# Queue\n\n> Maintained by dsh-lanes; never edit by hand. Only work in progress is referenced here; details live in `tasks.md`.\n\n';
const INDEX_HEAD =
  '# Task index\n\n> Maintained by dsh-lanes; never edit by hand. A closed task leaves this table and moves to `archived/`.\n\nStates: `todo` / `doing` / `blocked` / `review` (`review` = finished, awaiting the owner sign-off)\n\n';
const nowHead = (lang) =>
  `# Current context\n\n> \`todo_checkpoint\` overwrites this file; \`todo_note\` only appends to \`context/log.md\`. Written for the next session, or for yourself after compaction.\n\n## ${TEMPLATE[lang].currentGoal}\n\n${TEMPLATE[lang].nothing}\n`;

export function ensureLayout(L, { scaffold = false, lang } = {}) {
  for (const dir of [L.base, L.tasks, L.archived, L.materials, L.context]) mkdirSync(dir, { recursive: true });
  const target = resolveLang(lang) || ledgerLang(L);
  if (!existsSync(L.index)) writeFileSync(L.index, INDEX_HEAD, 'utf8');
  if (!existsSync(L.queue)) writeFileSync(L.queue, QUEUE_HEAD, 'utf8');
  if (!existsSync(L.now)) writeFileSync(L.now, nowHead(target), 'utf8');
  if (!existsSync(L.log)) writeFileSync(L.log, '# Context log\n\n', 'utf8');
  if (scaffold && !existsSync(L.profile)) writeProfile(L, { about: '', goals: [], creed: [] });
  if (scaffold && !existsSync(join(L.base, 'AGENTS.md'))) {
    writeFileSync(
      join(L.base, 'AGENTS.md'),
      [
        `# ${L.dir}/AGENTS.md`,
        '',
        'Task ledger. The only write path is the dsh-lanes `todo_*` tools; never edit the status lines in `todo.md` / `tasks.md` / `tasks/*.md` by hand, or the index desyncs.',
        '',
        '```',
        'lanes-context --action overview --root <ledger-root>',
        '```',
        '',
        'States: `todo` / `doing` / `blocked` / `review`. There is no `done`; `review` = finished, awaiting the owner sign-off.',
        '',
        'Closure: `todo_complete` with `evidence` and the owner\'s own `signoff`; without the sign-off a task cannot close.',
        '',
        '`context/now.md` holds the current goal / progress / next step; `context/log.md` is an append-only log.',
        '',
      ].join('\n'),
      'utf8',
    );
  }
}

function renderIndex(items, lang = DEFAULT_LANG) {
  const sorted = [...items].sort((a, b) => STATES.indexOf(a.status) - STATES.indexOf(b.status) || a.slug.localeCompare(b.slug));
  const lines = INDEX_HEAD.trimEnd().split('\n').concat(['']);
  for (const it of sorted) lines.push(`- [${it.status}] **${it.slug}** — ${oneLine(it.title)} → [${detailLabel(lang)}](${it.link})`);
  if (!sorted.length) lines.push('_(no tasks)_');
  lines.push('');
  return lines.join('\n');
}

function renderQueue(refs) {
  const lines = QUEUE_HEAD.trimEnd().split('\n').concat(['']);
  for (const r of refs) lines.push(`- [${r.status}] ${r.slug}`);
  if (!refs.length) lines.push('_(queue empty)_');
  lines.push('');
  return lines.join('\n');
}

function safeTaskNames(L) {
  try {
    return readdirSync(L.tasks).filter((name) => name.endsWith('.md'));
  } catch {
    return [];
  }
}

/**
 * The single source of truth is each task's own `tasks/<slug>.md` frontmatter.
 * `tasks.md` and `todo.md` are generated indexes: rebuilt from these files on
 * every write and never parsed as truth. This retires the old three-way
 * bookkeeping where a status lived in the queue, the index and the detail at
 * once and could disagree.
 */
export function deriveState(L) {
  const items = [];
  const problems = [];
  for (const name of safeTaskNames(L)) {
    const slug = name.slice(0, -3);
    const task = readTask(L, slug);
    if (!task) continue;
    const status = task.meta.status;
    if (!STATES.includes(status)) {
      problems.push(`tasks/${slug}.md has invalid or missing status: ${status ?? '(none)'}`);
      continue;
    }
    const label = displayText(task.meta) || task.meta.title || slug;
    items.push({ status, slug, title: oneLine(String(label)), link: `tasks/${slug}.md` });
  }
  const sorted = items.sort((a, b) => STATES.indexOf(a.status) - STATES.indexOf(b.status) || a.slug.localeCompare(b.slug));
  return { indexItems: sorted, queueRefs: sorted.map(({ status, slug }) => ({ status, slug })), problems };
}

export function readState(L) {
  return deriveState(L);
}

export function loadState(L) {
  ensureLayout(L);
  return readState(L);
}

export function langFor(L) {
  return ledgerLang(L);
}

export function ledgerPresent(L) {
  return existsSync(L.index) && existsSync(L.queue);
}

export function discover(startDir, explicitRoot) {
  const root = typeof explicitRoot === 'string' && explicitRoot.trim() ? layout(explicitRoot.trim()).root : findRoot(startDir);
  if (!root) return { root: undefined, layout: undefined, present: false };
  const L = layout(root);
  return { root, layout: L, present: ledgerPresent(L) };
}

/** Rewrite both generated indexes from the task files. The passed arrays (old
 *  call sites) are ignored: the task files are the only input that matters. */
function saveState(L) {
  const { indexItems, queueRefs } = deriveState(L);
  writeFileSync(L.index, renderIndex(indexItems, ledgerLang(L)), 'utf8');
  writeFileSync(L.queue, renderQueue(queueRefs), 'utf8');
}

const taskPath = (L, slug, where = 'tasks') => join(L[where], `${slug}.md`);

/** Read the legacy `## Related files` body list, used only to migrate old ledgers. */
function parseLegacyFiles(body) {
  return sectionText(body, 'files')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.startsWith('- '))
    .map((line) => line.slice(2).trim().replace(/^`|`$/g, ''))
    .filter(Boolean);
}

/**
 * The one writer for a task file. `files` is no longer stored in the
 * frontmatter: a task's file list is the `file` subset of its `## Resources`
 * section. `meta.files` stays a read-time convenience, so it is stripped here,
 * and any legacy frontmatter `files:` entries are folded back into Resources
 * on the way out so an old task migrates instead of silently dropping them.
 */
function writeTaskAt(L, path, meta, body) {
  const clean = { ...meta };
  const files = Array.isArray(clean.files) ? clean.files.map((f) => String(f).trim()).filter(Boolean) : [];
  delete clean.files;
  let outBody = String(body ?? '');
  if (files.length) {
    const resources = parseResources(outBody);
    const have = new Set(resources.filter((r) => r.kind === 'file').map((r) => r.target));
    const missing = files.filter((f) => !have.has(f));
    if (missing.length) {
      const merged = [...resources, ...missing.map((f) => ({ kind: 'file', target: f, title: f }))];
      outBody = replaceSection(outBody, 'resources', renderResources(merged), ledgerLang(L));
    }
  }
  writeFileSync(path, renderFrontmatter(clean) + outBody, 'utf8');
}

export function readTask(L, slug) {
  const p = taskPath(L, slug);
  if (!existsSync(p)) return null;
  const { meta, body } = readFrontmatter(readFileSync(p, 'utf8'));
  // A task's file list is the `file` subset of its `## Resources` section; the
  // frontmatter no longer stores `files`. Lift the two legacy shapes — a
  // frontmatter `files:` array and a `## Related files` body list — into
  // `meta.files` for reading; the next write folds them into Resources and
  // drops the legacy body section (see writeTaskAt / cmdEdit).
  const legacyFront = Array.isArray(meta.files) ? meta.files.map((f) => String(f).trim()).filter(Boolean) : [];
  const legacyBody = parseLegacyFiles(body);
  delete meta.files;
  const files = [];
  const sources = [
    parseResources(body).filter((r) => r.kind === 'file').map((r) => r.target),
    legacyFront,
    legacyBody,
  ];
  for (const list of sources) for (const f of list) if (!files.includes(f)) files.push(f);
  meta.files = files;
  return { path: p, meta, body };
}

/** Every task file currently on the board (not archived), with its metadata. */
export function activeTasks(L) {
  const tasks = [];
  let names = [];
  try {
    names = readdirSync(L.tasks).filter((name) => name.endsWith('.md'));
  } catch {
    return tasks;
  }
  for (const name of names) {
    const task = readTask(L, name.slice(0, -3));
    if (task) tasks.push(task);
  }
  return tasks;
}


const displayText = (meta) =>
  typeof meta.description === 'string' && meta.description.trim() ? meta.description.trim() : meta.title;

function template(slug, title, status, files, dependency = {}, lang = DEFAULT_LANG, description = '', extra = {}) {
  return (
    renderFrontmatter({
      slug,
      title,
      ...(description ? { description } : {}),
      status,
      ...extra,
      updated: localDay(),
      ...dependency,
    }) +
    `# ${title}

${heading('goal', lang)}

${placeholder('goal', lang)}

${heading('subtasks', lang)}

- [ ] 

${heading('acceptance', lang)}

- 

${heading('progress', lang)}

${placeholder('progress', lang)}

${heading('blocker', lang)}

${placeholder('blocker', lang)}

${heading('resources', lang)}

${renderResources((Array.isArray(files) ? files : []).map((file) => String(file).trim()).filter(Boolean).map((file) => ({ kind: 'file', target: file, title: file })))}
`
  );
}

const stamp = () => localStamp();

const LOG_LINE = /^- (\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2})(?: \[#(\d+)\])? ([\s\S]*)$/;

export function parseLog(text) {
  const entries = [];
  for (const line of String(text ?? '').split(/\r?\n/)) {
    const m = LOG_LINE.exec(line);
    if (!m) continue;
    const index = entries.length + 1;
    const id = m[2] === undefined ? null : Number(m[2]);
    entries.push({
      index,
      id,
      ref: id === null ? `L${index}` : `#${id}`,
      legacy: id === null,
      time: m[1],
      text: m[3],
      raw: line,
    });
  }
  return entries;
}

export function readLog(L) {
  if (!existsSync(L.log)) return [];
  return parseLog(readFileSync(L.log, 'utf8'));
}

export function nextLogId(entries) {
  let max = 0;
  for (const entry of entries) if (entry.id !== null && entry.id > max) max = entry.id;
  return max + 1;
}

export function appendLog(L, line) {
  ensureLayout(L);
  const text = readFileSync(L.log, 'utf8');
  const id = nextLogId(parseLog(text));
  // One log entry is one line: a note carrying a newline (or a forged
  // `- <stamp> [#n] …` line) must not inject a second entry.
  const next = `${text.trimEnd()}\n- ${stamp()} [#${id}] ${oneLine(line)}\n`;
  writeFileSync(L.log, next, 'utf8');
  return id;
}

export function resolveLogRef(entries, ref) {
  const m = String(ref ?? '').trim().match(/^(#|l)?(\d+)$/i);
  if (!m) return undefined;
  const n = Number(m[2]);
  const marker = (m[1] || '').toLowerCase();
  if (marker === '#') return entries.find((entry) => entry.id === n);
  if (marker === 'l') return entries.find((entry) => entry.index === n);
  return entries.find((entry) => entry.index === n) || entries.find((entry) => entry.id === n);
}

export function logEntry(L, ref) {
  const entries = readLog(L);
  const hit = resolveLogRef(entries, ref);
  if (!hit) return undefined;
  return {
    ref: hit.ref,
    id: hit.id,
    legacy: hit.legacy,
    index: hit.index,
    total: entries.length,
    time: hit.time,
    text: hit.text,
    raw: hit.raw,
  };
}

export function logDirectory(L, { limit = 10, before, maxChars = TEXT_BUDGET.logSummary } = {}) {
  const entries = readLog(L);
  const total = entries.length;
  const end = Number.isFinite(before) ? Math.max(0, Math.min(total, before)) : total;
  const start = Math.max(0, end - Math.max(1, limit));
  const rows = entries.slice(start, end).map((entry) => ({
    ref: entry.ref,
    id: entry.id,
    legacy: entry.legacy,
    time: entry.time,
    chars: entry.text.length,
    summary: entry.text.length > maxChars ? entry.text.slice(0, maxChars) + '…' : entry.text,
  }));
  return { total, rows, cursor: start > 0 ? start : undefined };
}

const NOW_HEAD = '';

export function readNow(L) {
  if (!existsSync(L.now)) return '';
  return readFileSync(L.now, 'utf8').trim();
}

export function writeNow(L, body) {
  ensureLayout(L);
  writeFileSync(L.now, `${NOW_HEAD}${body.trim()}\n`, 'utf8');
}

// One rule for every entry point: starts with a letter/digit, then letters,
// digits and hyphens only, and short enough to be a real file name (a bare
// `-lead` or a 300-char slug used to create a task that could never be renamed
// or would blow up with a raw ENOENT).
const validSlug = (slug) => typeof slug === 'string' && slug.length <= 100 && /^[a-z0-9][a-z0-9-]*$/.test(slug);

/** Normalise a repeat rule: `none`/empty → undefined (omitted), else a known rule. */
function repeatValue(value) {
  if (value === undefined || value === null) return undefined;
  const rule = String(value).trim().toLowerCase();
  if (!rule || rule === 'none') return undefined;
  if (!REPEAT_RULES.includes(rule)) throw new Error(`repeat must be one of none / ${REPEAT_RULES.join(' / ')}`);
  return rule;
}

function archivedOutcome(L, slug) {
  const path = taskPath(L, slug, 'archived');
  if (!existsSync(path)) return null;
  const text = readFileSync(path, 'utf8');
  const outcome = fieldValue(text, 'outcome');
  const signoff = fieldValue(text, 'signoff');
  const evidence = fieldValue(text, 'evidence');
  return outcome === 'completed' && signoff && evidence ? 'completed' : 'dropped';
}

function validateDependency(L, slug, dependsOn, cause) {
  if (cause !== undefined && !['dependency', 'manual'].includes(cause)) throw new Error(`Invalid blocker cause: ${cause}`);
  if (dependsOn === undefined) {
    if (cause === 'dependency') throw new Error('A dependency blocker requires at least one predecessor');
    return cause === undefined ? {} : { blocker_cause: cause };
  }
  if (!Array.isArray(dependsOn) || !dependsOn.length || dependsOn.some((s) => !validSlug(s)) || new Set(dependsOn).size !== dependsOn.length) throw new Error('Invalid predecessor list');
  if (cause === undefined) throw new Error('Predecessors require an explicit blocker cause');
  if (dependsOn.includes(slug)) throw new Error(`Self-dependency: ${slug}`);
  for (const predecessor of dependsOn) {
    if (archivedOutcome(L, predecessor) === 'dropped') throw new Error(`Dropped predecessor: ${predecessor}`);
    if (!readTask(L, predecessor) && archivedOutcome(L, predecessor) !== 'completed') throw new Error(`Unknown predecessor: ${predecessor}`);
  }
  const visiting = new Set();
  const visited = new Set();
  function visit(node) {
    if (visiting.has(node)) throw new Error(`Dependency cycle: ${node}`);
    if (visited.has(node)) return;
    visiting.add(node);
    for (const predecessor of node === slug ? dependsOn : readTask(L, node)?.meta.depends_on || []) visit(predecessor);
    visiting.delete(node);
    visited.add(node);
  }
  visit(slug);
  return { depends_on: dependsOn, blocker_cause: cause };
}

/**
 * A 0–100 score for the Eisenhower axes. Floats are fine (the panel plots a
 * scatter), but anything outside the range is clamped and non-numbers are
 * rejected so a bad value never silently becomes 0.
 */
function scoreValue(value, label) {
  if (value === undefined || value === null || value === '') return undefined;
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(n)) throw new Error(`${label} must be a number from 0 to 100`);
  return Math.round(Math.max(0, Math.min(100, n)) * 10) / 10;
}

/** Effort is a duration in focus hours: positive, one decimal, sane ceiling. */
function hoursValue(value, label) {
  if (value === undefined || value === null || value === '') return undefined;
  const n = typeof value === 'number' ? value : Number(String(value).trim());
  if (!Number.isFinite(n) || n <= 0) throw new Error(`${label} must be a positive number of hours`);
  return Math.round(Math.min(100000, n) * 10) / 10;
}

/**
 * Goal tags are ids from `profile.md`. When that table already has goals, an
 * unknown id is rejected — a typo must not silently make a task unimportant.
 */
function goalTagsValue(L, goals) {
  if (goals === undefined) return undefined;
  if (goals === null) return null;
  if (!Array.isArray(goals)) throw new Error('goals must be an array of goal ids');
  const ids = goals.map((g) => String(g).trim()).filter(Boolean);
  if (new Set(ids).size !== ids.length) throw new Error('goals must not repeat an id');
  for (const id of ids) {
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error(`invalid goal id: ${id}`);
  }
  const table = readProfile(L).goals;
  if (table.length) {
    const known = new Set(table.map((goal) => goal.id));
    const unknown = ids.filter((id) => !known.has(id));
    if (unknown.length) throw new Error(`unknown goal id(s): ${unknown.join(', ')} (profile.md has: ${[...known].join(', ')})`);
  }
  return ids;
}

export function cmdAdd(L, { slug, title, description, status, files = [], depends_on, blocker_cause, language, line, deadline, judge, priority, sourceSession, urgency, importance, effortHuman, effortAi, aiDoable, goals, repeat }) {
  if (!validSlug(slug)) throw new Error('slug must be kebab-case, e.g. rebuild-store');
  const statusProvided = status !== undefined && status !== null && status !== '';
  const baseStatus = statusProvided ? status : 'todo';
  if (!STATES.includes(baseStatus)) throw new Error(`Invalid state: ${baseStatus}`);
  ensureLayout(L);
  if (resolveLang(language)) setLedgerLang(L, language);
  if (existsSync(taskPath(L, slug)) || existsSync(taskPath(L, slug, 'archived'))) throw new Error(`Task already exists: ${slug}`);
  const extra = {};
  const lane = typeof line === 'string' ? line.trim().toUpperCase() : '';
  if (lane) {
    if (!['A', 'B', 'C', 'D'].includes(lane)) throw new Error('line must be one of A / B / C / D');
    if (lane === 'D') {
      const running = activeTasks(L).filter((t) => String(t.meta.line ?? '').toUpperCase() === 'D');
      if (running.length >= D_LANE_CAP) {
        throw new Error(`Lane D is full (cap ${D_LANE_CAP}): ${running.map((t) => t.meta.slug).join(', ')}. Close one, or move this task to A/B/C.`);
      }
    }
    extra.line = lane;
  }
  if (typeof deadline === 'string' && deadline.trim()) {
    const parsed = parseDeadline(deadline);
    if (!parsed) throw new Error('deadline must be YYYY-MM-DD or YYYY-MM-DD HH:mm');
    extra.deadline = parsed.text;
  }
  if (typeof judge === 'string' && judge.trim()) extra.judge = judge.trim();
  if (lane === 'D' && !extra.judge) extra.judge = 'none';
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
  writeFileSync(taskPath(L, slug), template(slug, t, state, cleanFiles, dependency, ledgerLang(L), note, extra), 'utf8');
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
 * Edit the scheduling metadata of an existing task in place.
 *
 * This is the write path for everything that is fixed at creation time but
 * changes over a task's life: the lane, the deadline, who judges it, the file
 * list, and the human priority override. Before this existed the only way to
 * move a deadline was to hand-edit the frontmatter, which is exactly the kind
 * of write the ledger is supposed to keep away from the agent.
 *
 * Pass `undefined` to leave a field alone, `null` to clear it.
 */
export function cmdEdit(L, { slug, title, description, line, deadline, repeat, judge, files, priority, urgency, importance, effortHuman, effortAi, aiDoable, goals, matrixHidden }) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(String(slug ?? ''))) throw new Error('invalid task slug');
  const t = readTask(L, slug);
  if (!t) throw new Error(`Task not found: ${slug}`);
  const meta = t.meta;
  const changes = [];

  if (title !== undefined) {
    const next = typeof title === 'string' ? title.trim() : '';
    if (!next) throw new Error('title must be a non-empty string');
    if (next !== meta.title) {
      meta.title = next;
      // Keep the body's `# heading` in step with the frontmatter title.
      t.body = t.body.replace(/^#\s+.*$/m, () => `# ${next}`);
      changes.push(`title → ${next}`);
    }
  }

  if (description !== undefined) {
    if (description !== null) {
      const next = typeof description === 'string' ? description.trim() : '';
      if (!next) throw new Error('description must be a non-empty string (pass null to clear it)');
      if (next !== meta.description) {
        meta.description = next;
        changes.push(`description → ${next}`);
      }
    } else if (meta.description !== undefined) {
      delete meta.description;
      changes.push('description cleared');
    }
  }

  if (line !== undefined) {
    if (line === null) {
      if (meta.line !== undefined) {
        delete meta.line;
        changes.push('line cleared');
      }
    } else {
      const lane = String(line).trim().toUpperCase();
      if (!['A', 'B', 'C', 'D'].includes(lane)) throw new Error('line must be one of A / B / C / D');
      if (lane === 'D' && meta.line !== 'D') {
        const running = activeTasks(L).filter(
          (other) => other.meta.slug !== slug && String(other.meta.line ?? '').toUpperCase() === 'D',
        );
        if (running.length >= D_LANE_CAP) {
          throw new Error(
            `Lane D is full (cap ${D_LANE_CAP}): ${running.map((o) => o.meta.slug).join(', ')}. Close one, or move this task to A/B/C.`,
          );
        }
      }
      // Leaving the no-judge lane clears the placeholder judge unless one is set explicitly.
      if (lane !== 'D' && meta.judge === 'none' && judge === undefined) {
        delete meta.judge;
        changes.push('judge cleared (left the no-judge lane)');
      }
      if (lane !== meta.line) {
        meta.line = lane;
        changes.push(`line → ${lane}`);
      }
      if (lane === 'D' && !meta.judge) {
        meta.judge = 'none';
        changes.push('judge → none (no-judge lane default)');
      }
    }
  }

  if (deadline !== undefined) {
    if (deadline === null) {
      if (meta.deadline !== undefined) {
        delete meta.deadline;
        changes.push('deadline cleared');
      }
    } else {
      const parsed = parseDeadline(deadline);
      if (!parsed) throw new Error('deadline must be YYYY-MM-DD or YYYY-MM-DD HH:mm (pass null to clear it)');
      if (parsed.text !== meta.deadline) {
        meta.deadline = parsed.text;
        const left = daysUntil({ deadline: parsed.text });
        changes.push(`deadline → ${parsed.text} (${left < 0 ? `overdue ${-left}d` : left === 0 ? 'due today' : `in ${left}d`})`);
      }
    }
  }

  if (repeat !== undefined) {
    if (repeat === null) {
      if (meta.repeat !== undefined) {
        delete meta.repeat;
        changes.push('repeat cleared');
      }
    } else {
      const rule = repeatValue(repeat);
      if (!rule) {
        if (meta.repeat !== undefined) {
          delete meta.repeat;
          changes.push('repeat cleared');
        }
      } else if (rule !== meta.repeat) {
        meta.repeat = rule;
        changes.push(`repeat → ${rule}`);
      }
    }
  }

  if (judge !== undefined) {
    if (judge === null) {
      if (meta.judge !== undefined) {
        delete meta.judge;
        changes.push('judge cleared');
      }
    } else {
      const next = String(judge).trim();
      if (!next) throw new Error('judge must be a non-empty string (pass null to clear it)');
      if (next !== meta.judge) {
        meta.judge = next;
        changes.push(`judge → ${next}`);
      }
    }
  }

  for (const [key, raw, label] of [['urgency', urgency, 'urgency'], ['importance', importance, 'importance']]) {
    if (raw === undefined) continue;
    if (raw === null) {
      if (meta[key] !== undefined) {
        delete meta[key];
        changes.push(`${label} cleared`);
      }
      continue;
    }
    const next = scoreValue(raw, label);
    if (String(next) !== String(meta[key])) {
      meta[key] = next;
      changes.push(`${label} → ${next}`);
    }
  }

  for (const [key, raw, label] of [['effortHuman', effortHuman, 'effortHuman'], ['effortAi', effortAi, 'effortAi']]) {
    if (raw === undefined) continue;
    if (raw === null) {
      if (meta[key] !== undefined) {
        delete meta[key];
        changes.push(`${label} cleared`);
      }
      continue;
    }
    const next = hoursValue(raw, label);
    if (String(next) !== String(meta[key])) {
      meta[key] = next;
      changes.push(`${label} → ${next}h`);
    }
  }

  if (goals !== undefined) {
    const nextTags = goalTagsValue(L, goals);
    if (nextTags === null) {
      if (Array.isArray(meta.goals) && meta.goals.length) {
        delete meta.goals;
        changes.push('goals cleared');
      }
    } else if (JSON.stringify(nextTags) !== JSON.stringify(meta.goals ?? [])) {
      meta.goals = nextTags;
      changes.push(nextTags.length ? `goals → ${nextTags.join(', ')}` : 'goals cleared');
    }
  }

  if (aiDoable !== undefined) {
    if (aiDoable === null) {
      if (meta.aiDoable !== undefined) {
        delete meta.aiDoable;
        changes.push('aiDoable cleared');
      }
    } else if (typeof aiDoable !== 'boolean') {
      throw new Error('aiDoable must be true or false (pass null to clear it)');
    } else if (meta.aiDoable !== aiDoable && String(meta.aiDoable) !== String(aiDoable)) {
      meta.aiDoable = aiDoable;
      changes.push(`aiDoable → ${aiDoable}`);
    }
  }

  // A task can be kept off the Eisenhower matrix without leaving the ledger.
  if (matrixHidden !== undefined) {
    if (matrixHidden === null) {
      if (meta.matrixHidden !== undefined) {
        delete meta.matrixHidden;
        changes.push('matrixHidden cleared');
      }
    } else if (typeof matrixHidden !== 'boolean') {
      throw new Error('matrixHidden must be true or false (pass null to clear it)');
    } else if (meta.matrixHidden !== matrixHidden && String(meta.matrixHidden) !== String(matrixHidden)) {
      meta.matrixHidden = matrixHidden;
      changes.push(`matrixHidden → ${matrixHidden}`);
    }
  }

  if (files !== undefined) {
    const next = files === null ? [] : Array.isArray(files) ? files.map((f) => String(f).trim()).filter(Boolean) : null;
    if (next === null) throw new Error('files must be an array of paths');
    const resources = parseResources(t.body);
    const current = resources.filter((r) => r.kind === 'file').map((r) => r.target);
    if (JSON.stringify(next) !== JSON.stringify(current)) {
      const others = resources.filter((r) => r.kind !== 'file');
      const merged = [...others, ...next.map((f) => ({ kind: 'file', target: f, title: f }))];
      t.body = replaceSection(t.body, 'resources', renderResources(merged), ledgerLang(L));
      meta.files = next;
      changes.push(next.length ? `files → ${next.join(', ')}` : 'files cleared');
    }
    // The legacy `## Related files` body section is retired so the two can never drift.
    const stripped = removeSection(t.body, 'files');
    if (stripped !== t.body) {
      t.body = stripped;
      if (!changes.length) changes.push('legacy Related-files body section dropped');
    }
  }

  if (priority !== undefined) {
    if (priority === null || String(priority).trim().toLowerCase() === 'derived') {
      if (meta.priority !== undefined || meta.prioritySource !== undefined) {
        delete meta.priority;
        delete meta.prioritySource;
        changes.push('priority override cleared (back to the deadline-derived ladder)');
      }
    } else {
      const level = String(priority).trim().toUpperCase();
      if (!PRIORITIES.includes(level)) throw new Error(`priority must be one of ${PRIORITIES.join(' / ')} or "derived"`);
      if (meta.priority !== level || meta.prioritySource !== 'human') {
        meta.priority = level;
        meta.prioritySource = 'human';
        changes.push(`priority → ${level} (human override)`);
      }
    }
  }

  if (!changes.length) return `${slug}: nothing to change`;

  meta.updated = localDay();
  writeTaskAt(L, t.path, meta, t.body);

  const { indexItems, queueRefs } = loadState(L);
  const idx = indexItems.find((i) => i.slug === slug);
  const shown = displayText(meta) || meta.title || slug;
  if (idx) idx.title = shown;
  else indexItems.push({ status: meta.status, slug, title: shown, link: `tasks/${slug}.md` });
  saveState(L, { indexItems, queueRefs });
  appendLog(L, `todo_edit ${slug} — ${changes.join('; ')}`);
  return `${slug}: ${changes.join('; ')}`;
}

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

function finalize(L, args, { conclusion }) {  if (typeof args.evidence !== 'string' || !args.evidence.trim()) throw new Error('Missing evidence (acceptance proof)');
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

/**
 * Remove one entry from the board. The files are **moved to `trash/`**, not
 * deleted: the panel's whole model is recoverable, and an agent that could
 * destroy a task outright was the one irreversible path in it. The removal
 * reason and stamp are written into a `Removal` section so the trash entry
 * explains itself, and `cmdRestore` puts it back.
 */
export function cmdRemove(L, { slug, reason }) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(String(slug ?? ''))) throw new Error('invalid task slug');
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

function lastRealLine(body, name, maxChars = TEXT_BUDGET.progressLine) {
  const m = body.match(new RegExp(`## (?:${SECTION_ALIASES[name].join('|')})\\s*\\n+([\\s\\S]*?)(?=\\n## |$)`));
  if (!m) return '';
  const lines = m[1]
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^[（(].*[）)]$/.test(l));
  const raw = lines.length ? lines[lines.length - 1] : '';
  const line = raw.replace(/^[-*]\s*/, '');
  return line.length > maxChars ? line.slice(0, maxChars) + '…' : line;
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

/**
 * Milestones are the nodes of a long task (a weekly lab report, a mock exam
 * series). They live inside the task file so one task stays one task: turning
 * every node into its own task would flood the queue and the no-judge cap.
 * The line format is `- [ ] YYYY-MM-DD title`, `[x]` meaning done.
 */

function sectionBounds(text, name) {
  const match = new RegExp(`^## (?:${SECTION_ALIASES[name].join('|')})\\s*$`, 'm').exec(text);
  if (!match) return undefined;
  const afterHead = match.index + match[0].length;
  const found = text.slice(afterHead).search(/^## /m);
  return { start: match.index, end: found < 0 ? text.length : afterHead + found };
}

/** Replace a section's body in place, or append it when the task never had one. */
function replaceSection(text, name, content, lang) {
  const block = `${String(content ?? '').trim()}\n`;
  const bounds = sectionBounds(text, name);
  if (!bounds) return `${text.trimEnd()}\n\n${heading(name, lang)}\n\n${block}`;
  const before = text.slice(0, bounds.start);
  const tail = text.slice(bounds.end).replace(/^\r?\n+/, '');
  return `${before}${heading(name, lang)}\n\n${block}${tail ? `\n${tail}` : ''}`;
}

/** Remove a section entirely (heading + body), used to retire the legacy file list. */
function removeSection(text, name) {
  const bounds = sectionBounds(text, name);
  if (!bounds) return text;
  const before = text.slice(0, bounds.start).replace(/\s+$/, '');
  const tail = text.slice(bounds.end).replace(/^\r?\n+/, '');
  return tail ? `${before}\n\n${tail}` : `${before}\n`;
}

const sectionGuard = (text) => {
  const bad = String(text ?? '').split(/\r?\n/).find((line) => /^\s*##\s/.test(line));
  if (bad) throw new Error('section text must not contain a level-2 heading');
  return String(text ?? '').trim();
};

const WRITABLE_SECTIONS = ['goal', 'subtasks', 'acceptance', 'blocker', 'review'];

/**
 * Deadline-alarm acknowledgements — plugin-owned state, like `reminders.json`.
 *
 * The prompt rule says the agent must raise a `[Deadline board]` in its reply, and
 * nothing told it how to stop. An acknowledged task drops out of the board until
 * its `until` day passes, so "stop reminding me about X" is a ledger fact rather
 * than a promise the agent has to remember.
 */
const ALARM_FILE = 'alarm.json';

export function readAlarmAcks(L) {
  try {
    const raw = JSON.parse(readFileSync(join(L.context, ALARM_FILE), 'utf8'));
    const acks = raw && typeof raw === 'object' && raw.acks && typeof raw.acks === 'object' ? raw.acks : {};
    const out = {};
    for (const [slug, until] of Object.entries(acks)) {
      if (typeof slug === 'string' && slug && typeof until === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(until)) out[slug] = until;
    }
    return out;
  } catch {
    return {};
  }
}

export function writeAlarmAcks(L, acks) {
  try {
    mkdirSync(L.context, { recursive: true });
    writeFileSync(join(L.context, ALARM_FILE), JSON.stringify({ acks: acks ?? {} }, null, 2), 'utf8');
  } catch {
    // a read-only ledger must not crash the turn
  }
}

/** Is this slug's alarm suppressed today? */
export function alarmAcked(acks, slug, today = localDay()) {
  const until = acks?.[slug];
  return typeof until === 'string' && until >= today;
}

/**
 * Acknowledge the alarm for one slug, or for every task currently inside the
 * alarm window when `slug` is `all`. `days` is how long the silence lasts
 * (default 1 day). Expired acknowledgements are pruned on write.
 */
export function cmdAlarmAck(L, { slug, days = 1, alarmDays = DEFAULT_BEHAVIOR.alarmDays } = {}) {
  if (slug !== 'all' && !validSlug(String(slug ?? ''))) throw new Error('invalid task slug (or "all")');
  const span = Number.isFinite(Number(days)) ? Math.max(0, Math.min(90, Math.round(Number(days)))) : 1;
  const today = localDay();
  const until = localDay(new Date(Date.parse(`${today}T00:00:00Z`) + span * 86400000));
  const acks = readAlarmAcks(L);
  for (const [key, value] of Object.entries(acks)) if (value < today) delete acks[key];
  const targets = slug === 'all'
    ? reminderCandidates(activeTasks(L), { alarmDays }).map((candidate) => candidate.slug)
    : [String(slug)];
  if (slug !== 'all' && !readTask(L, String(slug))) throw new Error(`Task not found: ${slug}`);
  for (const target of targets) acks[target] = until;
  writeAlarmAcks(L, acks);
  appendLog(L, `todo_alarm ack ${slug === 'all' ? `all (${targets.length})` : slug} until ${until}`);
  return { acked: targets, until };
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

/** Replace the whole milestone list of a task. */
export function cmdSetMilestones(L, { slug, milestones }) {
  if (!Array.isArray(milestones)) throw new Error('milestones must be an array');
  const list = milestones.map((m, index) => {
    const date = String(m?.date ?? '').trim();
    const title = String(m?.title ?? '').trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error(`milestone ${index + 1}: date must be YYYY-MM-DD`);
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

const RESOURCE_KINDS = ['link', 'file', 'session'];

/**
 * A task's resources are pointers, never copies: a URL, a ledger-relative
 * path, or a DSH session id. The route-only rule keeps the ledger diff small
 * and means a moved file shows up as a broken link rather than stale content.
 */
export function parseResources(body) {
  const out = [];
  for (const line of sectionText(String(body ?? ''), 'resources').split(/\r?\n/)) {
    const raw = line.trim();
    if (!raw.startsWith('- ')) continue;
    const text = raw.slice(2).trim();
    let hit = text.match(/^\[([^\]]*)\]\((https?:\/\/.+)\)\s*$/);
    if (hit) {
      out.push({ kind: 'link', title: hit[1] || hit[2], target: hit[2] });
      continue;
    }
    hit = text.match(/^file:\s*(.+?)\s*$/);
    if (hit) {
      out.push({ kind: 'file', title: hit[1], target: hit[1] });
      continue;
    }
    hit = text.match(/^session:\s*(\S+)\s*(?:\((.*)\))?$/);
    if (hit) {
      out.push({ kind: 'session', title: hit[2] || hit[1], target: hit[1] });
      continue;
    }
    hit = text.match(/^(https?:\/\/\S+)\s*$/);
    if (hit) out.push({ kind: 'link', title: hit[1], target: hit[1] });
  }
  return out;
}

export function renderResources(list) {
  const rows = (Array.isArray(list) ? list : []).map((item) => {
    const kind = String(item?.kind ?? '');
    const target = String(item?.target ?? '').trim();
    const title = String(item?.title ?? '').trim();
    if (kind === 'link') return `- [${title || target}](${target})`;
    if (kind === 'file') return `- file: ${target}`;
    if (kind === 'session') return `- session: ${target}${title && title !== target ? ` (${title})` : ''}`;
    throw new Error(`resource: kind must be ${RESOURCE_KINDS.join(' / ')}`);
  });
  return rows.length ? rows.join('\n') : '- ';
}

export function cmdSetResources(L, { slug, resources }) {
  if (!Array.isArray(resources)) throw new Error('resources must be an array');
  const clean = resources.map((item, index) => {
    const kind = String(item?.kind ?? '').trim();
    const target = String(item?.target ?? '').trim();
    const title = String(item?.title ?? '').trim();
    if (!RESOURCE_KINDS.includes(kind)) throw new Error(`resource ${index + 1}: kind must be ${RESOURCE_KINDS.join(' / ')}`);
    if (!target || /[\r\n]/.test(target) || target.length > 500) throw new Error(`resource ${index + 1}: target must be one line of at most 500 characters`);
    if (kind === 'link' && !/^https?:\/\//i.test(target)) throw new Error(`resource ${index + 1}: a link must start with http:// or https://`);
    if (kind === 'file' && (/^([a-zA-Z]:[\\/]|[\\/])/.test(target) || target.split(/[\\/]/).includes('..'))) {
      throw new Error(`resource ${index + 1}: a file must be ledger-relative and must not traverse outside the ledger`);
    }
    return { kind, target, title: title || undefined };
  });
  const t = readTask(L, slug);
  if (!t) throw new Error(`Task not found: ${slug}`);
  const next = replaceSection(t.body, 'resources', renderResources(clean), ledgerLang(L));
  t.meta.updated = localDay();
  t.meta.files = clean.filter((item) => item.kind === 'file').map((item) => item.target);
  writeTaskAt(L, t.path, t.meta, next);
  appendLog(L, `todo_edit ${slug} — resources ${clean.length}`);
  return `${slug}: ${clean.length} resource(s) saved`;
}

/** One task as the editor needs it: metadata, derived values, and every body section. */
export function taskDetail(L, slug) {
  const t = readTask(L, slug);
  if (!t) throw new Error(`Task not found: ${slug}`);
  const derivedPriority = priorityFor(t.meta);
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
    },
    sections: {
      goal: sectionText(t.body, 'goal').trim(),
      subtasks: parseChecklist(t.body, 'subtasks'),
      acceptance: sectionText(t.body, 'acceptance').trim(),
      progress: sectionText(t.body, 'progress').trim(),
      blocker: sectionText(t.body, 'blocker').trim(),
      // What the owner is being asked to accept. The panel shows it next to the
      // accept action, so a sign-off is never a blind click.
      review: sectionText(t.body, 'review').trim(),
      files: Array.isArray(t.meta.files) ? t.meta.files.join('\n') : '',
      milestones: parseMilestones(t.body),
      resources: parseResources(t.body),
    },
  };
}

export function snapshot(L, { maxChars = DEFAULT_BEHAVIOR.maxSnapshotChars, stats, alarm = true, alarmDays = DEFAULT_BEHAVIOR.alarmDays, sessionId } = {}) {
  if (!existsSync(L.index)) return '';
  const { indexItems, queueRefs } = loadState(L);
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
  const dated = live
    .map((t) => ({ task: t, days: daysUntil(t.meta) }))
    .filter((entry) => typeof entry.days === 'number')
    .sort((a, b) => a.days - b.days);
  const overdue = dated.filter((entry) => entry.days < 0);
  const windowDays = Number.isFinite(Number(alarmDays)) ? Math.max(0, Math.min(30, Number(alarmDays))) : DEFAULT_BEHAVIOR.alarmDays;
  const soon = dated.filter((entry) => entry.days >= 0 && entry.days <= windowDays);
  // Acknowledged tasks stay out of the board, so "stop reminding me" is a ledger
  // fact and the prompt rule stops firing for them.
  const acks = alarm ? readAlarmAcks(L) : {};
  const live_ = (entry) => !alarmAcked(acks, entry.task.meta.slug);
  const overdueLive = overdue.filter(live_);
  const soonLive = soon.filter(live_);
  if (alarm && (overdueLive.length || soonLive.length)) {
    const rows = [];
    for (const { task, days } of [...overdueLive, ...soonLive].slice(0, 8)) {
      const lane = task.meta.line ? `[${String(task.meta.line).toUpperCase()}] ` : '';
      const when = days < 0 ? `overdue ${-days}d` : days === 0 ? 'due today' : `in ${days}d`;
      rows.push(`- ${task.meta.deadline} ${lane}${task.meta.slug} — ${task.meta.title} · ${when}`);
    }
    const flag = overdueLive.length ? `⚠ ${overdueLive.length} overdue` : `${soonLive.length} due within ${windowDays}d`;
    parts.push(`\n[Deadline board] ${flag} (raise this in your reply; todo_alarm ack silences one):\n${rows.join('\n')}`);
  }
  // Milestones stay out of the deadline board (one long task would otherwise
  // flood it every week); the nearest node of each task is a single line here.
  if (alarm) {
    const horizon = Math.max(windowDays, 14);
    const upcoming = [];
    for (const t of live) {
      const next = nextMilestone(parseMilestones(t.body));
      if (!next || typeof next.daysLeft !== 'number') continue;
      if (next.daysLeft <= horizon) upcoming.push({ task: t, next });
    }
    upcoming.sort((a, b) => a.next.daysLeft - b.next.daysLeft);
    if (upcoming.length) {
      const rows = upcoming.slice(0, 3).map(({ task, next }) => {
        const when = next.daysLeft < 0 ? `overdue ${-next.daysLeft}d` : next.daysLeft === 0 ? 'today' : `in ${next.daysLeft}d`;
        return `- ${next.date} ${next.title} · ${task.meta.slug} (${when})`;
      });
      parts.push(`\n[Next milestone] ${upcoming.length} pending, nearest first:\n${rows.join('\n')}`);
    }
  }
  const noJudge = live.filter((t) => String(t.meta.line ?? '').toUpperCase() === 'D');
  if (noJudge.length) {
    parts.push(
      `\n[Lane D] ${noJudge.length}/${D_LANE_CAP} (${noJudge.length >= D_LANE_CAP ? '🔴 full — do not start another' : 'room left'}): ` +
        noJudge.map((t) => t.meta.slug).join(', '),
    );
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
  let chars = text.length;
  try { age = humanAge(Date.now() - statSync(L.now).mtimeMs); } catch { age = undefined; }
  return {
    path: L.now,
    age,
    chars,
    goal: nowSection(text, [TEMPLATE.en.currentGoal, TEMPLATE.zh.currentGoal, 'Goal', '目标'], maxChars),
    next: nowSection(text, ['Next step', 'Next', '下一步', '接下来'], maxChars),
    done: nowSection(text, ['Done', '已完成', '进度'], maxChars),
  };
}

export function taskDirectory(L, { status } = {}) {
  const { indexItems } = readState(L);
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
  const { indexItems } = readState(L);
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

/** Read one archived record (frontmatter + body), or null when it is not there. */
export function readArchived(L, slug) {
  if (!validSlug(slug)) return null;
  const path = taskPath(L, slug, 'archived');
  if (!existsSync(path)) return null;
  return { path, ...readFrontmatter(readFileSync(path, 'utf8')) };
}

/**
 * Undo a close: move an archived record back onto the active board. This is the
 * recovery path for a mis-clicked accept or drop — the panel's single-level undo
 * — so it must be exact: the delivery record is stripped, `archived` cleared, and
 * the status restored to `review` for a completed task or `todo` for a dropped
 * one (or to an explicit `state`).
 */
export function cmdRestore(L, { slug, state }) {
  if (!validSlug(slug)) throw new Error('invalid task slug');
  const record = readArchived(L, slug);
  const trashed = record ? null : readTrashed(L, slug);
  if (!record && !trashed) throw new Error(`No archived or removed task: ${slug}`);
  if (existsSync(taskPath(L, slug))) throw new Error(`A live task already uses this slug: ${slug}`);
  const source = record ?? trashed;
  const meta = source.meta;
  delete meta.archived;
  const outcome = record ? String(fieldValue(readFileSync(record.path, 'utf8'), 'outcome') || '').toLowerCase() : '';
  const requested = state === undefined || state === null ? null : String(state).trim();
  if (requested && !STATES.includes(requested)) throw new Error(`State must be one of ${STATES.join(' / ')}`);
  // An archived record comes back to `review` (undo of a close); a removed entry
  // comes back to `todo`, because nothing about it says the work was finished.
  meta.status = requested || (record ? (outcome.startsWith('completed') ? 'review' : 'todo') : 'todo');
  meta.updated = localDay();
  let body = removeSection(source.body, 'delivery');
  body = removeSection(body, 'removal');
  writeTaskAt(L, taskPath(L, slug), meta, body);
  unlinkSync(source.path);
  saveState(L);
  appendLog(L, record ? `todo_restore ${slug} → ${meta.status} (undo of archive)` : `todo_restore ${slug} → ${meta.status} (undo of remove)`);
  return `restored ${slug} [${meta.status}] → ${L.dir}/tasks/${slug}.md`;
}

/** Read a removed entry from `trash/`, preferring the active detail over the archived record. */
export function readTrashed(L, slug) {
  if (!validSlug(slug)) return null;
  for (const name of [`${slug}.md`, `${slug}.archived.md`]) {
    const path = join(L.trash, name);
    if (!existsSync(path)) continue;
    const { meta, body } = readFrontmatter(readFileSync(path, 'utf8'));
    return { path, meta, body, was: name.endsWith('.archived.md') ? 'archived' : 'active' };
  }
  return null;
}

/** Every removed entry, newest first, for the panel's History. Nothing here writes. */
export function listTrash(L) {
  if (!existsSync(L.trash)) return [];
  const out = [];
  for (const name of readdirSync(L.trash)) {
    if (!name.endsWith('.md')) continue;
    const was = name.endsWith('.archived.md') ? 'archived' : 'active';
    const slug = name.slice(0, was === 'archived' ? -'.archived.md'.length : -3);
    if (!validSlug(slug)) continue;
    let text = '';
    try {
      text = readFileSync(join(L.trash, name), 'utf8');
    } catch {
      continue;
    }
    const { meta, body } = readFrontmatter(text);
    const removal = sectionText(body, 'removal');
    const field = (label) => (removal.match(new RegExp(`^- ${label}: (.*)$`, 'm')) || [])[1]?.trim() ?? '';
    out.push({
      slug,
      title: typeof meta.title === 'string' && meta.title ? meta.title : slug,
      line: typeof meta.line === 'string' ? meta.line : '',
      was,
      removed: field('removed') || (typeof meta.updated === 'string' ? meta.updated : ''),
      reason: field('reason') || '',
    });
  }
  out.sort((a, b) => String(b.removed).localeCompare(String(a.removed)) || a.slug.localeCompare(b.slug));
  return out;
}

/**
 * Every archived record, newest first, carrying the delivery fields the active
 * board deliberately hides (completedOn / outcome / evidence / signoff). The
 * panel's History view reads this; nothing here writes.
 */
export function listArchived(L) {
  if (!existsSync(L.archived)) return [];
  const out = [];
  for (const name of readdirSync(L.archived)) {
    if (!name.endsWith('.md')) continue;
    const slug = name.slice(0, -3);
    if (!validSlug(slug)) continue;
    let text = '';
    try {
      text = readFileSync(join(L.archived, name), 'utf8');
    } catch {
      continue;
    }
    const { meta } = readFrontmatter(text);
    out.push({
      slug,
      title: typeof meta.title === 'string' && meta.title ? meta.title : slug,
      line: typeof meta.line === 'string' ? meta.line : '',
      goals: Array.isArray(meta.goals) ? meta.goals : [],
      archived: typeof meta.archived === 'string' ? meta.archived : typeof meta.updated === 'string' ? meta.updated : '',
      outcome: fieldValue(text, 'outcome') || '',
      completedOn: fieldValue(text, 'completedOn') || '',
      evidence: fieldValue(text, 'evidence') || '',
      signoff: fieldValue(text, 'signoff') || '',
      leftover: fieldValue(text, 'leftover') || '',
    });
  }
  out.sort((a, b) => String(b.archived).localeCompare(String(a.archived)) || a.slug.localeCompare(b.slug));
  return out;
}

/** The whole ledger as a portable JSON bundle: every text file under the ledger dir. */
export function exportBundle(L) {
  const files = {};
  const walk = (dir, rel) => {
    if (!existsSync(dir)) return;
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const abs = join(dir, entry.name);
      const relPath = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) {
        if (relPath.endsWith('context/backups')) continue; // never nest old backups into a new one
        walk(abs, relPath);
      } else if (entry.isFile()) {
        try {
          files[relPath] = readFileSync(abs, 'utf8');
        } catch {
          // ignore an unreadable file rather than fail the whole export
        }
      }
    }
  };
  walk(L.base, L.dir);
  return { kind: 'export', root: L.root, exportedAt: localStamp(), fileCount: Object.keys(files).length, files };
}

/** Write a timestamped JSON backup under `context/backups/`, next to the ledger. */
export function backupLedger(L) {
  const bundle = exportBundle(L);
  const dir = join(L.context, 'backups');
  mkdirSync(dir, { recursive: true });
  const stamp = bundle.exportedAt.replace(/[: ]/g, '-');
  const path = join(dir, `ledger-${stamp}.json`);
  writeFileSync(path, JSON.stringify(bundle, null, 2), 'utf8');
  return { kind: 'backup', root: L.root, path, fileCount: bundle.fileCount, backedUpAt: bundle.exportedAt };
}
