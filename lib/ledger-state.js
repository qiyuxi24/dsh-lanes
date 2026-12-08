/**
 * Ledger state — the layer every command sits on: scaffold the tree, derive the
 * task list from the task files, rewrite the generated indexes, and the
 * `context/now.md` accessors.
 *
 * This is what used to be the first third of the old single-file writer. It owns no command and
 * no validation; it answers "what is in this ledger right now" and "rebuild the
 * indexes". Commands (`task-repo.js`, `completion.js`) compose it.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { DEFAULT_LANG, TEMPLATE, heading, placeholder, resolveLang } from './format.js';
import { localDay, localStamp } from './dates.js';
import { oneLine, renderFrontmatter } from './frontmatter.js';
import { findRoot, layout, STATES } from './ledger-paths.js';
import { INDEX_HEAD, QUEUE_HEAD, renderIndex, renderQueue, renderResources } from './ledger-markdown.js';
import { ledgerLang } from './language.js';
import { displayText, readTask } from './task-io.js';
import { writeProfile } from './profile.js';

const nowHead = (lang) =>
  `# Current context\n\n> \`todo_checkpoint\` overwrites this file; \`todo_note\` only appends to \`context/log.md\`. Written for the next session, or for yourself after compaction.\n\n## ${TEMPLATE[lang].currentGoal}\n\n${TEMPLATE[lang].nothing}\n`;

/** Create the directory skeleton and the fixed scaffold files. Never overwrites. */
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
export function saveState(L) {
  const { indexItems, queueRefs } = deriveState(L);
  writeFileSync(L.index, renderIndex(indexItems, ledgerLang(L)), 'utf8');
  writeFileSync(L.queue, renderQueue(queueRefs), 'utf8');
}

/** The body a fresh task file starts with: the five empty sections. */
export function template(slug, title, status, files, dependency = {}, lang = DEFAULT_LANG, description = '', extra = {}) {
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

const NOW_HEAD = '';

export function readNow(L) {
  if (!existsSync(L.now)) return '';
  return readFileSync(L.now, 'utf8').trim();
}

export function writeNow(L, body) {
  ensureLayout(L);
  writeFileSync(L.now, `${NOW_HEAD}${body.trim()}\n`, 'utf8');
}
