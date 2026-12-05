import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { DEFAULT_BEHAVIOR, D_LANE_CAP, PRIORITY_LADDER, TEXT_BUDGET } from './defaults.js';
import { readProfile, writeProfile } from './profile.js';
import {
  DEFAULT_LANG,
  SECTION_ALIASES,
  TEMPLATE,
  detailLabel,
  detailPattern,
  fieldLine,
  fieldPattern,
  fieldValue,
  heading,
  placeholder,
  resolveLang,
  sectionText,
} from './format.js';

export const STATES = ['todo', 'doing', 'blocked', 'review'];

/** Lane D's concurrency cap and the deadline ladder come from `defaults.js`. */
export { D_LANE_CAP };

/** Priority ladder, most urgent first. Derived from the deadline, never picked by the model. */
export const PRIORITIES = ['P0', 'P1', 'P2', 'P3', 'P4'];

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
    materials: join(base, 'materials'),
    context: join(base, 'context'),
    now: join(base, 'context', 'now.md'),
    log: join(base, 'context', 'log.md'),
    values: join(base, 'values.md'),
    profile: join(base, 'profile.md'),
  };
}

const QUEUE_HEAD =
  '# Queue\n\n> Maintained by the `todo` CLI / dsh-lanes; never edit by hand. Only work in progress is referenced here; details live in `tasks.md`.\n\n';
const INDEX_HEAD =
  '# Task index\n\n> Maintained by the `todo` CLI / dsh-lanes; never edit by hand. A closed task leaves this table and moves to `archived/`.\n\nStates: `todo` / `doing` / `blocked` / `review` (`review` = finished, awaiting the owner sign-off)\n\n';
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
        'Task ledger. The only write path is the `todo` CLI or the dsh-lanes tools; never edit the status lines in `todo.md` / `tasks.md` / `tasks/*.md` by hand, or the index desyncs.',
        '',
        '```',
        'node <external-todo-cli>/todo.js <cmd> --root <repo-root>',
        '```',
        '',
        'States: `todo` / `doing` / `blocked` / `review`. There is no `done`; `review` = finished, awaiting the owner sign-off.',
        '',
        'Closure: `todo complete <slug> --evidence "..." --signoff "<owner words>"`; without the sign-off quote a task cannot close.',
        '',
        '`context/now.md` holds the current goal / progress / next step; `context/log.md` is an append-only log.',
        '',
      ].join('\n'),
      'utf8',
    );
  }
}

function readFrontmatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  const meta = {};
  let body = text;
  if (m) {
    body = text.slice(m[0].length);
    for (const line of m[1].split(/\r?\n/)) {
      const kv = line.match(/^([a-z_-]+):\s*(.*)$/i);
      if (!kv) continue;
      let val = kv[2].trim();
      if (val.startsWith('[') && val.endsWith(']')) {
        val = val.slice(1, -1).split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
      } else {
        val = val.replace(/^["']|["']$/g, '');
      }
      meta[kv[1]] = val;
    }
  }
  return { meta, body };
}

/**
 * Canonical frontmatter key order. Everything that writes a task file goes
 * through this, so an edit never reshuffles a file's header just because the
 * mutated key happened to be assigned later.
 */
const META_ORDER = [
  'slug',
  'title',
  'description',
  'status',
  'line',
  'deadline',
  'judge',
  'urgency',
  'importance',
  'effortHuman',
  'effortAi',
  'aiDoable',
  'goals',
  'matrixHidden',
  'priority',
  'prioritySource',
  'suggestedPriority',
  'sourceSession',
  'updated',
  'files',
  'depends_on',
  'blocker_cause',
];

function orderMeta(meta) {
  const out = {};
  const put = (key, value) => {
    if (value === undefined || value === null || value === '') return;
    out[key] = value;
  };
  for (const key of META_ORDER) put(key, meta[key]);
  for (const [key, value] of Object.entries(meta)) {
    if (Object.prototype.hasOwnProperty.call(out, key)) continue;
    put(key, value);
  }
  return out;
}

function renderFrontmatter(meta) {
  const lines = ['---'];
  for (const [k, v] of Object.entries(orderMeta(meta))) {
    if (Array.isArray(v)) lines.push(`${k}: [${v.map((x) => JSON.stringify(x)).join(', ')}]`);
    else lines.push(`${k}: ${JSON.stringify(String(v ?? ''))}`);
  }
  lines.push('---', '');
  return lines.join('\n');
}

function parseIndex(text) {
  const items = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(new RegExp(`^-\\s*\\[(todo|doing|blocked|review)\\]\\s*\\*\\*([a-z0-9-]+)\\*\\*\\s*—\\s*(.*?)(?:\\s*→\\s*\\[${detailPattern()}\\]\\((.*?)\\))?\\s*$`));
    if (m) items.push({ status: m[1], slug: m[2], title: m[3], link: m[4] || `tasks/${m[2]}.md` });
  }
  return items;
}

function renderIndex(items, lang = DEFAULT_LANG) {
  const sorted = [...items].sort((a, b) => STATES.indexOf(a.status) - STATES.indexOf(b.status) || a.slug.localeCompare(b.slug));
  const lines = INDEX_HEAD.trimEnd().split('\n').concat(['']);
  for (const it of sorted) lines.push(`- [${it.status}] **${it.slug}** — ${it.title} → [${detailLabel(lang)}](${it.link})`);
  if (!sorted.length) lines.push('_(no tasks)_');
  lines.push('');
  return lines.join('\n');
}

function parseQueue(text) {
  const refs = [];
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^-\s*\[(todo|doing|blocked|review)\]\s*([a-z0-9-]+)\s*$/);
    if (m) refs.push({ status: m[1], slug: m[2] });
  }
  return refs;
}

function renderQueue(refs) {
  const lines = QUEUE_HEAD.trimEnd().split('\n').concat(['']);
  for (const r of refs) lines.push(`- [${r.status}] ${r.slug}`);
  if (!refs.length) lines.push('_(queue empty)_');
  lines.push('');
  return lines.join('\n');
}

export function readState(L) {
  const index = existsSync(L.index) ? readFileSync(L.index, 'utf8') : '';
  const queue = existsSync(L.queue) ? readFileSync(L.queue, 'utf8') : '';
  return { indexItems: parseIndex(index), queueRefs: parseQueue(queue) };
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

function saveState(L, { indexItems, queueRefs }) {
  writeFileSync(L.index, renderIndex(indexItems, ledgerLang(L)), 'utf8');
  writeFileSync(L.queue, renderQueue(queueRefs), 'utf8');
}

const taskPath = (L, slug, where = 'tasks') => join(L[where], `${slug}.md`);

export function readTask(L, slug) {
  const p = taskPath(L, slug);
  if (!existsSync(p)) return null;
  return { path: p, ...readFrontmatter(readFileSync(p, 'utf8')) };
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

const pad2 = (n) => String(n).padStart(2, '0');

/**
 * Local calendar day, `YYYY-MM-DD`.
 * Never use toISOString() for this: it reports UTC, so anything logged after
 * 16:00 in UTC+8 would land on the previous day — and a ledger whose
 * timestamps drift from the wall clock cannot be reviewed later.
 */
export function localDay(at = new Date()) {
  return `${at.getFullYear()}-${pad2(at.getMonth() + 1)}-${pad2(at.getDate())}`;
}

/** Local wall-clock stamp, `YYYY-MM-DD HH:mm:ss`. */
export function localStamp(at = new Date()) {
  return `${localDay(at)} ${pad2(at.getHours())}:${pad2(at.getMinutes())}:${pad2(at.getSeconds())}`;
}

/** A deadline is a day with an optional minute: `YYYY-MM-DD` or `YYYY-MM-DD HH:mm`. */
export function parseDeadline(value) {
  const raw = typeof value === 'string' ? value.trim() : '';
  const match = raw.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}):(\d{2}))?$/);
  if (!match) return undefined;
  const date = match[1];
  const [y, m, d] = date.split('-').map(Number);
  const probe = new Date(y, m - 1, d);
  if (probe.getFullYear() !== y || probe.getMonth() !== m - 1 || probe.getDate() !== d) return undefined;
  const time = match[2] === undefined ? undefined : `${match[2]}:${match[3]}`;
  if (time !== undefined && (Number(match[2]) > 23 || Number(match[3]) > 59)) return undefined;
  return { date, time, text: time ? `${date} ${time}` : date };
}

/** The calendar day of a deadline, `YYYY-MM-DD`, ignoring any minute. */
export function dueDateOf(meta) {
  return parseDeadline(meta?.deadline)?.date;
}

/** The minute of a deadline, `HH:mm`, or undefined for an all-day deadline. */
export function dueTimeOf(meta) {
  return parseDeadline(meta?.deadline)?.time;
}

/** Parsed deadline as a local midnight timestamp, or undefined. */
export function deadlineAt(meta) {
  const date = dueDateOf(meta);
  if (!date) return undefined;
  const [y, m, d] = date.split('-').map(Number);
  const at = new Date(y, m - 1, d);
  return Number.isNaN(at.getTime()) ? undefined : at;
}

/** Whole days from today to the deadline; negative means overdue. */
export function daysUntil(meta) {
  const at = deadlineAt(meta);
  if (at === undefined) return undefined;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((at.getTime() - today.getTime()) / 86400000);
}

/**
 * Priority is derived from the deadline, never picked by the model.
 * A human override is stored as priority + prioritySource: "human" and is honoured.
 */
export function priorityFor(meta) {
  const stored = typeof meta?.priority === 'string' ? meta.priority.trim().toUpperCase() : '';
  const source = typeof meta?.prioritySource === 'string' ? meta.prioritySource.trim() : '';
  if (source === 'human' && PRIORITIES.includes(stored)) return { priority: stored, source: 'human' };
  const days = daysUntil(meta);
  if (typeof days !== 'number') return { priority: 'P3', source: 'derived' };
  if (days < 0) return { priority: 'P0', source: 'derived' };
  if (days <= PRIORITY_LADDER.p1Days) return { priority: 'P1', source: 'derived' };
  if (days <= PRIORITY_LADDER.p2Days) return { priority: 'P2', source: 'derived' };
  return { priority: 'P3', source: 'derived' };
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
      files,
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

${heading('files', lang)}

${files.length ? files.map((f) => `- \`${f}\``).join('\n') : '- '}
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
  const next = `${text.trimEnd()}\n- ${stamp()} [#${id}] ${line}\n`;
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

const validSlug = (slug) => typeof slug === 'string' && /^[a-z0-9-]+$/.test(slug);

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

export function cmdAdd(L, { slug, title, description, status = 'todo', files = [], depends_on, blocker_cause, language, line, deadline, judge, priority, sourceSession, urgency, importance, effortHuman, effortAi, aiDoable, goals }) {  if (!validSlug(slug)) throw new Error('slug must be kebab-case, e.g. rebuild-store');
  if (!STATES.includes(status)) throw new Error(`Invalid state: ${status}`);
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
  if (typeof sourceSession === 'string' && sourceSession.trim()) {
    const source = sourceSession.trim();
    if (/\r|\n/.test(source) || source.length > 300) throw new Error('sourceSession must be a single line of at most 300 characters');
    extra.sourceSession = source;
  }
  // A model-supplied priority is only a suggestion; the ladder comes from the deadline.
  if (typeof priority === 'string' && priority.trim() && PRIORITIES.includes(priority.trim().toUpperCase())) {
    extra.suggestedPriority = priority.trim().toUpperCase();
  }
  const dependency = validateDependency(L, slug, depends_on, blocker_cause);
  const satisfied = status === 'blocked' && blocker_cause === 'dependency' && Array.isArray(depends_on) && depends_on.every((predecessor) => archivedOutcome(L, predecessor) === 'completed');
  const state = satisfied ? 'todo' : status;
  const t = title || slug;
  const note = typeof description === 'string' ? description.trim() : '';
  writeFileSync(taskPath(L, slug), template(slug, t, state, files, dependency, ledgerLang(L), note, extra), 'utf8');
  const { indexItems, queueRefs } = loadState(L);
  indexItems.push({ status: state, slug, title: note || t, link: `tasks/${slug}.md` });
  queueRefs.push({ status: state, slug });
  saveState(L, { indexItems, queueRefs });
  appendLog(L, `todo_add ${slug} [${state}] — ${note || t}`);
  return `added ${slug} [${state}] → ${L.dir}/tasks/${slug}.md`;
}

export function cmdList(L, { status } = {}) {
  const { indexItems } = loadState(L);
  const rows = status ? indexItems.filter((i) => i.status === status) : indexItems;
  if (!rows.length) return '(none)';
  return rows.map((r) => `[${r.status}] ${r.slug} — ${r.title}`).join('\n');
}

export function cmdShow(L, slug) {
  const t = readTask(L, slug);
  if (!t) throw new Error(`Task not found: ${slug}`);
  return readFileSync(t.path, 'utf8');
}

export function cmdStatus(L, { slug, state }) {
  if (!STATES.includes(state)) throw new Error(`State must be one of ${STATES.join(' / ')}`);
  const t = readTask(L, slug);
  if (!t) throw new Error(`Task not found: ${slug}`);
  if (state === 'blocked' && t.meta.status !== 'blocked' && t.meta.blocker_cause === 'dependency') t.meta.blocker_cause = 'manual';
  t.meta.status = state;
  t.meta.updated = localDay();
  writeFileSync(t.path, renderFrontmatter(t.meta) + t.body, 'utf8');
  const { indexItems, queueRefs } = loadState(L);
  const idx = indexItems.find((i) => i.slug === slug);
  if (idx) idx.status = state;
  else indexItems.push({ status: state, slug, title: t.meta.title || slug, link: `tasks/${slug}.md` });
  const q = queueRefs.find((r) => r.slug === slug);
  if (q) q.status = state;
  else queueRefs.push({ status: state, slug });
  saveState(L, { indexItems, queueRefs });
  appendLog(L, `todo_status ${slug} → ${state}`);
  return `${slug} → ${state}`;
}

export function cmdDescribe(L, { slug, description }) {
  const note = typeof description === 'string' ? description.trim() : '';
  if (!note) throw new Error('description must be a non-empty string');
  const t = readTask(L, slug);
  if (!t) throw new Error(`Task not found: ${slug}`);
  t.meta.description = note;
  t.meta.updated = localDay();
  writeFileSync(t.path, renderFrontmatter(t.meta) + t.body, 'utf8');
  const { indexItems, queueRefs } = loadState(L);
  const idx = indexItems.find((i) => i.slug === slug);
  if (idx) idx.title = note;
  else indexItems.push({ status: t.meta.status, slug, title: note, link: `tasks/${slug}.md` });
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
export function cmdEdit(L, { slug, title, description, line, deadline, judge, files, priority, urgency, importance, effortHuman, effortAi, aiDoable, goals, matrixHidden }) {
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
    } else if (meta.aiDoable !== aiDoable) {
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
    } else if (meta.matrixHidden !== matrixHidden) {
      meta.matrixHidden = matrixHidden;
      changes.push(`matrixHidden → ${matrixHidden}`);
    }
  }

  if (files !== undefined) {
    if (files === null) {
      if (Array.isArray(meta.files) && meta.files.length) {
        meta.files = [];
        changes.push('files cleared');
      }
    } else {
      if (!Array.isArray(files)) throw new Error('files must be an array of paths');
      const next = files.map((f) => String(f).trim()).filter(Boolean);
      if (JSON.stringify(next) !== JSON.stringify(meta.files ?? [])) {
        meta.files = next;
        changes.push(next.length ? `files → ${next.join(', ')}` : 'files cleared');
      }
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
  writeFileSync(t.path, renderFrontmatter(meta) + t.body, 'utf8');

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
      writeFileSync(task.path, renderFrontmatter(task.meta) + task.body, 'utf8');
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

function finalize(L, args, { conclusion }) {
  if (!args.evidence) throw new Error('Missing evidence (acceptance proof)');
  if (!args.signoff) throw new Error('Missing signoff (the owner words confirming closure)');
  const t = readTask(L, args.slug);
  if (!t) {
    if (conclusion === 'completed' && archivedOutcome(L, args.slug) === 'completed') {
      reconcileCompletion(L, args.slug);
      return `archived ${args.slug} → todo/archived/${args.slug}.md`;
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
  } else writeFileSync(dest, renderFrontmatter(t.meta) + t.body.trimEnd() + '\n' + record, 'utf8');
  unlinkSync(t.path);
  if (conclusion === 'completed') reconcileCompletion(L, args.slug);
  else {
    const { indexItems, queueRefs } = loadState(L);
    saveState(L, { indexItems: indexItems.filter((i) => i.slug !== args.slug), queueRefs: queueRefs.filter((r) => r.slug !== args.slug) });
  }
  const marker = `${args.slug} archived — ${conclusion}`;
  if (!readFileSync(L.log, 'utf8').includes(marker)) appendLog(L, marker);
  return `archived ${args.slug} → todo/archived/${args.slug}.md`;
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

export function cmdRemove(L, { slug, reason }) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(String(slug ?? ''))) throw new Error('invalid task slug');
  const why = typeof reason === 'string' ? reason.trim() : '';
  if (!why) throw new Error('remove requires reason (why the task entry is deleted)');
  const active = taskPath(L, slug);
  const archived = taskPath(L, slug, 'archived');
  const hasActive = existsSync(active);
  const hasArchived = existsSync(archived);
  if (!hasActive && !hasArchived) throw new Error(`Task not found: ${slug}`);
  const { indexItems, queueRefs } = loadState(L);
  saveState(L, {
    indexItems: indexItems.filter((item) => item.slug !== slug),
    queueRefs: queueRefs.filter((item) => item.slug !== slug),
  });
  if (hasActive) unlinkSync(active);
  if (hasArchived) unlinkSync(archived);
  const removed = [hasActive ? `tasks/${slug}.md` : undefined, hasArchived ? `archived/${slug}.md` : undefined].filter(Boolean).join(' + ');
  const dependents = indexItems
    .filter((item) => item.slug !== slug)
    .filter((item) => {
      const task = readTask(L, item.slug);
      return Array.isArray(task?.meta?.depends_on) && task.meta.depends_on.includes(slug);
    })
    .map((item) => item.slug);
  appendLog(L, `todo_remove ${slug} — ${why}`);
  const note = dependents.length ? `; still referenced by depends_on: ${dependents.join(', ')}` : '';
  return `removed ${slug} (${removed}): ${why}${note}`;
}

export function cmdDoctor(L) {
  ensureLayout(L);
  const errors = [];
  const warns = [];
  const { indexItems, queueRefs } = loadState(L);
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
    if (!fieldPattern('signoff').test(text)) errors.push(`archived/${f} delivery record has no sign-off quote`);
  }
  for (const s of onDisk) {
    const t = readTask(L, s);
    if (t && t.meta.status === 'review') warns.push(`${s} is in review, awaiting the owner sign-off`);
  }
  if (!existsSync(L.now)) warns.push('context/now.md does not exist (todo_checkpoint has not run yet)');
  const okLine = `OK  tasks=${onDisk.length} archived=${archivedFiles.length} queue=${queueRefs.length}, no errors`;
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
  const line = '- ' + localDay() + ' ' + String(note).trim();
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
export function parseMilestones(body) {
  const list = [];
  const text = sectionText(String(body ?? ''), 'milestones');
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*[-*]\s*\[( |x|X)\]\s*(\d{4}-\d{2}-\d{2})\s+(.+?)\s*$/);
    if (!m) continue;
    list.push({ done: m[1].toLowerCase() === 'x', date: m[2], title: m[3] });
  }
  return list;
}

const milestoneLine = (m) => `- [${m.done ? 'x' : ' '}] ${m.date} ${m.title}`;

export const renderMilestones = (list) => {
  const rows = (Array.isArray(list) ? list : []).map(milestoneLine);
  return rows.length ? rows.join('\n') : '- [ ] ';
};

/** Checkbox list sections (subtasks) share one shape: `- [x] text`. */
export function parseChecklist(body, name = 'subtasks') {
  const list = [];
  for (const line of sectionText(String(body ?? ''), name).split(/\r?\n/)) {
    const m = line.match(/^\s*[-*]\s*\[( |x|X)\]\s*(.*)$/);
    if (m) list.push({ done: m[1].toLowerCase() === 'x', text: m[2] });
  }
  return list;
}

export const renderChecklist = (list) => {
  const rows = (Array.isArray(list) ? list : []).filter((item) => String(item?.text ?? '').trim()).map((item) => `- [${item.done ? 'x' : ' '}] ${String(item.text).trim()}`);
  return rows.length ? rows.join('\n') : '- [ ] ';
};

/** The nearest unfinished milestone, with whole days left (negative = overdue). */
export function nextMilestone(list, today = localDay()) {
  const open = (Array.isArray(list) ? list : []).filter((m) => m && m.done !== true && /^\d{4}-\d{2}-\d{2}$/.test(String(m.date ?? '')));
  if (!open.length) return null;
  const soonest = open.slice().sort((a, b) => a.date.localeCompare(b.date))[0];
  const at = Date.parse(`${soonest.date}T00:00:00`);
  const now = Date.parse(`${today}T00:00:00`);
  const daysLeft = Number.isFinite(at) && Number.isFinite(now) ? Math.round((at - now) / 86400000) : undefined;
  return { date: soonest.date, title: soonest.title, done: false, daysLeft };
}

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

const sectionGuard = (text) => {
  const bad = String(text ?? '').split(/\r?\n/).find((line) => /^\s*##\s/.test(line));
  if (bad) throw new Error('section text must not contain a level-2 heading');
  return String(text ?? '').trim();
};

const WRITABLE_SECTIONS = ['goal', 'subtasks', 'acceptance', 'blocker'];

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
  writeFileSync(t.path, renderFrontmatter(t.meta) + next, 'utf8');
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
  writeFileSync(t.path, renderFrontmatter(t.meta) + next, 'utf8');
  appendLog(L, `todo_edit ${slug} — milestones ${list.length} (${list.filter((m) => m.done).length} done)`);
  return `${slug}: ${list.length} milestone(s) saved`;
}

const RESOURCE_KINDS = ['link', 'file', 'session'];

/**
 * A task's resources are pointers, never copies: a URL, a repository-relative
 * path, or a DSH session id. The route-only rule keeps the ledger diff small
 * and means a moved file shows up as a broken link rather than stale content.
 */
export function parseResources(body) {
  const out = [];
  for (const line of sectionText(String(body ?? ''), 'resources').split(/\r?\n/)) {
    const raw = line.trim();
    if (!raw.startsWith('- ')) continue;
    const text = raw.slice(2).trim();
    let hit = text.match(/^\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)\s*$/);
    if (hit) {
      out.push({ kind: 'link', title: hit[1] || hit[2], target: hit[2] });
      continue;
    }
    hit = text.match(/^file:\s*(\S+)\s*$/);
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
      throw new Error(`resource ${index + 1}: a file must be repository-relative and must not traverse outside the ledger`);
    }
    return { kind, target, title: title || undefined };
  });
  const t = readTask(L, slug);
  if (!t) throw new Error(`Task not found: ${slug}`);
  const next = replaceSection(t.body, 'resources', renderResources(clean), ledgerLang(L));
  t.meta.updated = localDay();
  writeFileSync(t.path, renderFrontmatter(t.meta) + next, 'utf8');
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
    },
    sections: {
      goal: sectionText(t.body, 'goal').trim(),
      subtasks: parseChecklist(t.body, 'subtasks'),
      acceptance: sectionText(t.body, 'acceptance').trim(),
      progress: sectionText(t.body, 'progress').trim(),
      blocker: sectionText(t.body, 'blocker').trim(),
      files: sectionText(t.body, 'files').trim(),
      milestones: parseMilestones(t.body),
      resources: parseResources(t.body),
    },
  };
}

function daysSince(isoDate) {
  if (typeof isoDate !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return undefined;
  const then = Date.parse(isoDate.slice(0, 10) + 'T00:00:00Z');
  if (!Number.isFinite(then)) return undefined;
  return Math.max(0, Math.floor((Date.now() - then) / 86400000));
}

function humanAge(ms) {
  if (!Number.isFinite(ms) || ms < 0) return 'unknown';
  const minutes = Math.round(ms / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return minutes + 'm ago';
  const hours = Math.round(minutes / 60);
  if (hours < 48) return hours + 'h ago';
  return Math.round(hours / 24) + 'd ago';
}

export function snapshot(L, { maxChars = DEFAULT_BEHAVIOR.maxSnapshotChars, stats, alarm = true, alarmDays = DEFAULT_BEHAVIOR.alarmDays } = {}) {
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
      parts.push('⚠ ' + stats.writesSince + ' write-class operations since the last ledger write: run todo_note / todo_checkpoint before doing more work.');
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
  if (alarm && (overdue.length || soon.length)) {
    const rows = [];
    for (const { task, days } of [...overdue, ...soon].slice(0, 8)) {
      const lane = task.meta.line ? `[${String(task.meta.line).toUpperCase()}] ` : '';
      const when = days < 0 ? `overdue ${-days}d` : days === 0 ? 'due today' : `in ${days}d`;
      rows.push(`- ${task.meta.deadline} ${lane}${task.meta.slug} — ${task.meta.title} · ${when}`);
    }
    const flag = overdue.length ? `⚠ ${overdue.length} overdue` : `${soon.length} due within ${windowDays}d`;
    parts.push(`\n[Deadline board] ${flag} (raise this in your reply):\n${rows.join('\n')}`);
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

  const review = indexItems.filter((i) => i.status === 'review');
  const blocked = indexItems.filter((i) => i.status === 'blocked');
  if (review.length) {
    const reviewTags = review.slice(0, 6).map((i) => {
      const t = readTask(L, i.slug);
      const days = daysSince(t?.meta?.updated);
      return i.slug + (days ? '(' + days + 'd)' : '');
    });
    parts.push('\nAwaiting review (' + review.length + '): ' + reviewTags.join(', ') + (review.length > 6 ? '…' : '') + ' (close with todo_complete plus the owner sign-off quote)');
  }
  if (blocked.length) {
    parts.push('Blocked (' + blocked.length + '): ' + blocked.slice(0, 6).map((i) => i.slug).join(', ') + (blocked.length > 6 ? '…' : ''));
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
        '- [doing] ' + it.slug + ' — ' + it.title +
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
