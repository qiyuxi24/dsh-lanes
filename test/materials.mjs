import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { addMaterial, parseMaterialDay, readMaterialDay, readMaterials, removeMaterial } from '../lib/domain/materials.js';
import { readProjection } from '../lib/state/projection.js';
import { layout } from '../lib/foundation/ledger-paths.js';
import { readTask } from '../lib/primitives/task-io.js';
import { cmdAdd } from '../lib/state/task-repo.js';

const fixture = mkdtempSync(join(tmpdir(), 'lanes-materials-'));
try {
  const L = layout(fixture);
  cmdAdd(L, { slug: 'plan-item', title: 'Plan item', deadline: '2026-12-05', sourceSession: 'session-plan' });
  assert.equal(readTask(L, 'plan-item').meta.sourceSession, 'session-plan');

  const first = addMaterial(L, {
    date: '2026-12-02',
    title: 'Design “draft”',
    target: 'docs\\design.md',
    note: 'Created while planning',
    slug: 'plan-item',
    sourceSession: 'session-plan',
  });
  assert.equal(first.id, 'M1');
  assert.equal(first.target, 'docs/design.md');
  assert.equal(first.sourceSession, 'session-plan');

  const second = addMaterial(L, {
    date: '2026-12-02',
    title: 'Reference',
    target: 'https://example.com/spec?q=1',
  });
  assert.equal(second.id, 'M2');
  addMaterial(L, { date: '2026-12-01', title: 'Earlier', target: 'notes/earlier.md' });

  assert.deepEqual(readMaterialDay(L, '2026-12-02').map(({ id }) => id), ['M1', 'M2']);
  assert.deepEqual(readMaterials(L).map(({ date, id }) => `${date}/${id}`), ['2026-12-01/M1', '2026-12-02/M1', '2026-12-02/M2']);
  assert.match(readFileSync(join(L.materials, '2026-12-02.md'), 'utf8'), /sourceSession: "session-plan"/);
  assert.match(readFileSync(L.log, 'utf8'), /todo_material add 2026-12-02 M1/);

  const projection = readProjection(fixture);
  assert.equal(projection.kind, 'ready');
  assert.equal(projection.tasks[0].sourceSession, 'session-plan');
  assert.equal(projection.materials.length, 3);

  const reparsed = parseMaterialDay(readFileSync(join(L.materials, '2026-12-02.md'), 'utf8'), '2026-12-02');
  assert.equal(reparsed[0].title, 'Design “draft”');
  assert.equal(reparsed[0].note, 'Created while planning');

  for (const invalid of ['2026-2-02', '2026-02-30', 'not-a-date']) {
    assert.throws(() => addMaterial(L, { date: invalid, title: 'Bad', target: 'bad.md' }), /date/);
  }
  for (const unsafe of ['C:\\secret.txt', '/etc/passwd', '..\\outside.md', 'javascript:alert(1)']) {
    assert.throws(() => addMaterial(L, { date: '2026-12-03', title: 'Bad', target: unsafe }));
  }
  assert.throws(() => addMaterial(L, { title: 'Missing task', target: 'a.md', slug: 'missing' }), /Task not found/);
  assert.throws(() => addMaterial(L, { title: 'Multiline', target: 'a.md', note: 'no\nnewlines' }), /single line/);
  assert.equal(existsSync(join(L.materials, '2026-12-03.md')), false);

  assert.equal(removeMaterial(L, { date: '2026-12-02', id: 'M1' }).title, 'Design “draft”');
  assert.deepEqual(readMaterialDay(L, '2026-12-02').map(({ id }) => id), ['M2']);
  assert.throws(() => removeMaterial(L, { date: '2026-12-02', id: 'M9' }), /not found/);
  removeMaterial(L, { date: '2026-12-02', id: 'M2' });
  assert.equal(existsSync(join(L.materials, '2026-12-02.md')), false);
} finally {
  rmSync(fixture, { recursive: true, force: true });
}

console.log('materials: ok');
