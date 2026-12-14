import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { getTemplate, listTemplates } from '../lib/domain/templates.js';
import { createTaskBody } from '../lib/adapters/routes/tasks.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { taskDetail } from '../lib/state/snapshot.js';

// Templates pre-fill a new task's goal / subtasks / acceptance; the create route
// applies them through the normal section writer, so the ledger stays the writer.
const catalogue = listTemplates('en');
assert.ok(catalogue.length >= 3, 'there are built-in templates');
assert.ok(catalogue.some((t) => t.id === 'weekly-report'));
assert.ok(catalogue.every((t) => t.name && Array.isArray(t.subtasks) && t.subtasks.length > 0));

const zh = listTemplates('zh');
assert.equal(zh.find((t) => t.id === 'lab-report').name, '实验报告', 'templates are localised');

assert.equal(getTemplate('nope'), null);
assert.equal(getTemplate('weekly-report', 'en').line, 'main');

const root = mkdtempSync(join(tmpdir(), 'lanes-templates-'));
try {
  const L = layout(root);
  const created = createTaskBody(root, { slug: 'tpl-task', meta: { title: 'Template task' }, template: 'lab-report', language: 'en', status: 'todo' });
  assert.equal(created.ok, true, created.message);
  const detail = taskDetail(L, 'tpl-task');
  assert.equal(detail.meta.line, 'A', 'the template sets the lane');
  assert.match(detail.sections.goal, /experiment/i, 'the goal is pre-filled');
  assert.equal(detail.sections.subtasks.length, 4, 'the subtask checklist is pre-filled');
  assert.ok(detail.sections.subtasks.every((item) => item.done === false));
  assert.match(detail.sections.acceptance, /submitted/i, 'the acceptance criteria is pre-filled');

  // An unknown template is ignored; the task is still created.
  const plain = createTaskBody(root, { slug: 'plain-task', meta: { title: 'Plain' }, template: 'does-not-exist', status: 'todo' });
  assert.equal(plain.ok, true);
  assert.doesNotMatch(taskDetail(L, 'plain-task').sections.goal, /experiment/i, 'an unknown template leaves the template content out');

  // Explicit sections override / supplement the template.
  createTaskBody(root, { slug: 'over', meta: { title: 'Over' }, template: 'weekly-report', sections: { goal: 'Custom goal' }, status: 'todo' });
  assert.equal(taskDetail(L, 'over').sections.goal.trim(), 'Custom goal', 'explicit sections win over the template');
} finally {
  rmSync(root, { recursive: true, force: true });
}

console.log('templates: ok');
