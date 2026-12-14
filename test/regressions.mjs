#!/usr/bin/env node
// Regression suite for the audit fixes. Host-free: drives the plugin tools
// through a fake ctx and calls the store directly, never the global ledger.
//
// Each block pins one defect that shipped in 0.7.3 and is now fixed:
//   P0-1 frontmatter JSON escaping, P0-3 slug traversal, P0-4 tool forwards
//   effort/goals, P0-5 schedule list with no window, P1-6 newline descriptions,
//   P1-7 blank closure gate, P1-8 resources round-trip, P1-10 depends_on auto
//   block, and the P2 array/comma, slug, doctor-summary and idempotency fixes.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import plugin from '../lib/index.js';
import { cmdComplete } from '../lib/state/completion.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { appendLog } from '../lib/primitives/log.js';
import { cmdDoctor, taskDetail } from '../lib/state/snapshot.js';
import { readTask } from '../lib/primitives/task-io.js';
import { appendTaskProgress, cmdAdd, cmdDescribe, cmdList, cmdSetResources, cmdStatus } from '../lib/state/task-repo.js';
import { cmdEdit } from '../lib/state/task-edit.js';
import { fieldValue } from '../lib/foundation/format.js';

const root = mkdtempSync(join(tmpdir(), 'lanes-regress-'));
process.env.LANES_ROOT = root;
mkdirSync(root, { recursive: true });

const tools = new Map();
const services = {
  workingDirectory: { get: () => root },
  sessions: { list: () => [], get: () => undefined },
  tools: { register: (definition) => tools.set(definition.name, definition) },
  systemPrompt: { section: () => {} },
  webServer: { register: () => () => {} },
  on: () => {},
};
const ctx = new Proxy(services, {
  get(target, key) {
    if (typeof key === 'symbol' || key in target) return Reflect.get(target, key);
    throw new TypeError(`service ${String(key)} is not injected`);
  },
});
plugin.apply(ctx, {});
const exec = { agent: { session: { id: 'regress' } } };
const run = (name, args = {}) => tools.get(name).execute(args, exec);

try {
  const L = layout(root);
  await run('todo_init', { language: 'en' });

  // P0-1 — a quote or a Windows path must survive repeated writes unchanged.
  {
    const r = mkdtempSync(join(tmpdir(), 'lanes-regress-esc-'));
    const Lx = layout(r);
    cmdAdd(Lx, { slug: 'q', title: 'Fix the "login" bug', description: 'Path C:\\Users\\me\\x' });
    cmdEdit(Lx, { slug: 'q', deadline: '2026-12-20' });
    cmdStatus(Lx, { slug: 'q', state: 'doing' });
    cmdEdit(Lx, { slug: 'q', judge: 'owner' });
    const meta = readTask(Lx, 'q').meta;
    assert.equal(meta.title, 'Fix the "login" bug', 'title was re-escaped on write');
    assert.equal(meta.description, 'Path C:\\Users\\me\\x', 'description was re-escaped on write');
    rmSync(r, { recursive: true, force: true });
  }

  // P0-3 — a traversal slug must be rejected, not rewrite another ledger file.
  {
    const r = mkdtempSync(join(tmpdir(), 'lanes-regress-trav-'));
    const Lx = layout(r);
    cmdAdd(Lx, { slug: 'a', title: 'A' });
    const before = readFileSync(Lx.log, 'utf8');
    assert.throws(() => cmdStatus(Lx, { slug: '../context/log', state: 'doing' }), /invalid task slug/);
    assert.throws(() => cmdDescribe(Lx, { slug: '../profile', description: 'x' }), /invalid task slug/);
    assert.equal(readFileSync(Lx.log, 'utf8'), before, 'log.md was rewritten through a traversal slug');
    rmSync(r, { recursive: true, force: true });
  }

  // P0-4 — todo_add (the tool, not cmdAdd) must persist effort and goals.
  {
    await run('todo_profile', { goals: [{ id: 'g-x', title: 'X', weight: 50 }] });
    await run('todo_add', { slug: 'forward', title: 'Forward', effortHuman: 10, effortAi: 2, aiDoable: false, goals: ['g-x'], deadline: '2026-12-20' });
    const meta = readTask(L, 'forward').meta;
    assert.equal(String(meta.effortHuman), '10', 'todo_add dropped effortHuman');
    assert.equal(String(meta.effortAi), '2', 'todo_add dropped effortAi');
    assert.equal(String(meta.aiDoable), 'false', 'todo_add dropped aiDoable');
    assert.deepEqual(meta.goals, ['g-x'], 'todo_add dropped goals');
  }

  // P0-5 — todo_schedule list with no window must not throw.
  {
    await run('todo_schedule', { action: 'add', kind: 'course', title: 'Math', when: 'Mon 08:00-09:40', weeks: '1-16', termStart: '2026-09-07' });
    const out = await run('todo_schedule', { action: 'list' });
    assert.match(out.message, /schedule entr/, 'schedule list with no window failed');
    assert.match(out.message, /\d{4}-\d{2}-\d{2}\.\.\d{4}-\d{2}-\d{2}/, 'schedule list did not expand a default window');
  }

  // P1-6 — a newline in a description must not invent a task row.
  {
    const r = mkdtempSync(join(tmpdir(), 'lanes-regress-nl-'));
    const Lx = layout(r);
    cmdAdd(Lx, { slug: 'alpha', title: 'Alpha' });
    cmdDescribe(Lx, { slug: 'alpha', description: 'Investigate\n- [todo] **ghost** — fake → [Details](tasks/ghost.md)' });
    assert.doesNotMatch(cmdList(Lx), /\[todo\] ghost/, 'a newline description created a phantom task');
    cmdAdd(Lx, { slug: 'beta', title: 'Beta' });
    assert.deepEqual(cmdDoctor(Lx).errors, [], 'doctor reported a row the tool invented');
    rmSync(r, { recursive: true, force: true });
  }

  // P1-7 — whitespace-only evidence/signoff must not pass the closure gate.
  {
    const r = mkdtempSync(join(tmpdir(), 'lanes-regress-gate-'));
    const Lx = layout(r);
    cmdAdd(Lx, { slug: 'src', title: 'Src', status: 'review' });
    cmdAdd(Lx, { slug: 'dep', title: 'Dep', status: 'blocked', depends_on: ['src'], blocker_cause: 'dependency' });
    assert.throws(() => cmdComplete(Lx, { slug: 'src', evidence: '   ', signoff: 'ok', confirmedBy: 'human' }), /evidence/);
    assert.throws(() => cmdComplete(Lx, { slug: 'src', evidence: 'ok', signoff: '   ', confirmedBy: 'human' }), /signoff/);
    assert.equal(readTask(Lx, 'dep').meta.status, 'blocked', 'a blank closure released the dependent task');
    assert.equal(String(fieldValue('- Evidence:    \n- Sign-off:    \n- Left over: none', 'signoff') ?? '').trim(), '', 'a blank field read the next line');
    rmSync(r, { recursive: true, force: true });
  }

  // P1-8 — resources with spaces or parentheses must round-trip, not shrink.
  {
    const r = mkdtempSync(join(tmpdir(), 'lanes-regress-res-'));
    const Lx = layout(r);
    cmdAdd(Lx, { slug: 'a', title: 'A' });
    cmdSetResources(Lx, {
      slug: 'a',
      resources: [
        { kind: 'file', target: 'docs/my file.md' },
        { kind: 'link', target: 'https://x.test/a(b)', title: 'wiki' },
        { kind: 'file', target: 'docs/plain.md' },
      ],
    });
    const { sections } = (await import('../lib/state/snapshot.js')).taskDetail(Lx, 'a');
    assert.equal(sections.resources.length, 3, 'a panel load+save would drop resources');
    assert.ok(sections.resources.some((item) => item.target === 'https://x.test/a(b)'), 'a URL with parentheses was dropped');
    assert.ok(sections.resources.some((item) => item.target === 'docs/my file.md'), 'a file path with a space was dropped');
    rmSync(r, { recursive: true, force: true });
  }

  // P1-10 — depends_on auto-blocks until the predecessor is completed.
  {
    const r = mkdtempSync(join(tmpdir(), 'lanes-regress-dep-'));
    const Lx = layout(r);
    cmdAdd(Lx, { slug: 'pred', title: 'Pred' });
    cmdAdd(Lx, { slug: 'succ', title: 'Succ', depends_on: ['pred'] });
    assert.equal(readTask(Lx, 'succ').meta.status, 'blocked', 'a task with an open predecessor was not blocked');
    assert.equal(readTask(Lx, 'succ').meta.blocker_cause, 'dependency');
    cmdAdd(Lx, { slug: 'done-src', title: 'Done', status: 'review' });
    cmdComplete(Lx, { slug: 'done-src', evidence: 'e', signoff: 'ok', confirmedBy: 'human' });
    cmdAdd(Lx, { slug: 'ready', title: 'Ready', depends_on: ['done-src'] });
    assert.equal(readTask(Lx, 'ready').meta.status, 'todo', 'a task with all predecessors completed was not ready');
    rmSync(r, { recursive: true, force: true });
  }

  // P2 — an array element with a comma must not be split.
  {
    const r = mkdtempSync(join(tmpdir(), 'lanes-regress-arr-'));
    const Lx = layout(r);
    cmdAdd(Lx, { slug: 'a', title: 'A', files: ['docs/a,b.md', 'ok.md'] });
    assert.deepEqual(readTask(Lx, 'a').meta.files, ['docs/a,b.md', 'ok.md'], 'a comma inside a file split it');
    rmSync(r, { recursive: true, force: true });
  }

  // P2 — cmdAdd and cmdEdit/cmdRemove share one slug rule.
  assert.throws(() => cmdAdd(L, { slug: '-lead', title: 'x' }), /kebab-case/);

  // P2 — the doctor summary must not claim "no errors" when there are errors.
  {
    const r = mkdtempSync(join(tmpdir(), 'lanes-regress-doc-'));
    const Lx = layout(r);
    cmdAdd(Lx, { slug: 'a', title: 'A' });
    // A detail file with no valid status is a real inconsistency now that the
    // task files are the source of truth.
    writeFileSync(join(Lx.tasks, 'orphan.md'), '---\nslug: "orphan"\n---\n');
    const report = cmdDoctor(Lx);
    assert.ok(report.errors.length > 0);
    assert.doesNotMatch(report.okLine, /no errors/, 'the doctor summary hid its own errors');
    rmSync(r, { recursive: true, force: true });
  }

  // P2 — a title edit updates the body heading; booleans are idempotent.
  {
    const r = mkdtempSync(join(tmpdir(), 'lanes-regress-title-'));
    const Lx = layout(r);
    cmdAdd(Lx, { slug: 'a', title: 'Old Title' });
    cmdEdit(Lx, { slug: 'a', title: 'New Title' });
    assert.match(readFileSync(readTask(Lx, 'a').path, 'utf8'), /^# New Title$/m, 'the body heading kept the old title');
    cmdEdit(Lx, { slug: 'a', aiDoable: false });
    assert.match(cmdEdit(Lx, { slug: 'a', aiDoable: false }), /nothing to change/, 'a repeated boolean edit was not idempotent');
    rmSync(r, { recursive: true, force: true });
  }

  // P2 — files have ONE source of truth: the `file` entries of `## Resources`.
  // The frontmatter no longer stores `files`, and a legacy frontmatter `files:`
  // array or body `## Related files` list is folded into Resources on the next
  // edit (and the legacy body section dropped).
  {
    const r = mkdtempSync(join(tmpdir(), 'lanes-regress-files-'));
    const Lx = layout(r);
    cmdAdd(Lx, { slug: 'a', title: 'A', files: ['x.md', 'y.md'] });
    assert.deepEqual(readTask(Lx, 'a').meta.files, ['x.md', 'y.md'], 'cmdAdd did not expose the file list');
    let body = readFileSync(readTask(Lx, 'a').path, 'utf8');
    assert.doesNotMatch(body, /^files:/m, 'a new task must not store files in the frontmatter');
    assert.match(body, /## Resources[\s\S]*- file: x\.md/, 'a new task must put files in ## Resources');
    assert.doesNotMatch(body, /## Related files/, 'a new task must not write a body file mirror');
    cmdEdit(Lx, { slug: 'a', files: ['z.md'] });
    body = readFileSync(readTask(Lx, 'a').path, 'utf8');
    assert.deepEqual(readTask(Lx, 'a').meta.files, ['z.md']);
    assert.doesNotMatch(body, /file: x\.md/, 'a stale file survived the edit');
    // A legacy ledger that only has the body `## Related files` list still reads
    // correctly, and the next edit folds it into Resources and drops the section.
    const withoutResources = body.replace(/## Resources[\s\S]*$/, '');
    writeFileSync(readTask(Lx, 'a').path, `${withoutResources}\n## Related files\n\n- \`old.md\`\n`, 'utf8');
    assert.deepEqual(readTask(Lx, 'a').meta.files, ['old.md'], 'legacy body files were not lifted');
    cmdEdit(Lx, { slug: 'a', files: ['fresh.md'] });
    const migrated = readFileSync(readTask(Lx, 'a').path, 'utf8');
    assert.doesNotMatch(migrated, /## Related files/, 'the legacy body section was not dropped');
    assert.match(migrated, /- file: fresh\.md/, 'the legacy file was not folded into Resources');
    assert.deepEqual(readTask(Lx, 'a').meta.files, ['fresh.md']);
    // A legacy frontmatter `files:` array migrates the same way.
    const frontLegacy = migrated.replace(/## Resources[\s\S]*$/, '').replace(/^updated:/m, 'files: ["legacy.md"]\nupdated:');
    writeFileSync(readTask(Lx, 'a').path, frontLegacy, 'utf8');
    assert.deepEqual(readTask(Lx, 'a').meta.files, ['legacy.md'], 'legacy frontmatter files were not lifted');
    cmdEdit(Lx, { slug: 'a', judge: 'reader' });
    const afterLegacy = readFileSync(readTask(Lx, 'a').path, 'utf8');
    assert.doesNotMatch(afterLegacy, /^files:/m, 'the legacy frontmatter files field survived a write');
    assert.match(afterLegacy, /- file: legacy\.md/, 'legacy frontmatter files were not folded into Resources');
    rmSync(r, { recursive: true, force: true });
  }

  // P2 — a multi-line note must not forge a log entry or inject a heading.
  {
    const r = mkdtempSync(join(tmpdir(), 'lanes-regress-note-'));
    const Lx = layout(r);
    cmdAdd(Lx, { slug: 'a', title: 'A' });
    appendLog(Lx, 'one\n- 2026-12-06 00:00:00 [#99] forged');
    appendTaskProgress(Lx, 'a', 'progress\n## Blocker\nclobbered');
    assert.doesNotMatch(readFileSync(Lx.log, 'utf8'), /^- \d{4}-\d{2}-\d{2} 00:00:00 \[#99\]/m, 'a note forged a log entry');
    assert.doesNotMatch(taskDetail(Lx, 'a').sections.blocker, /clobbered/, 'a note injected a blocker heading');
    rmSync(r, { recursive: true, force: true });
  }

  console.log('regressions: ok');
} finally {
  rmSync(root, { recursive: true, force: true });
}
