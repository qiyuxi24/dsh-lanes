#!/usr/bin/env node
// Golden-behaviour lock for the panel routes.
//
// `bridge.js` is about to be split by route family. The risk in a split like
// that is not a syntax error — the tests catch those — but quiet behaviour
// drift: a status code that changes from 400 to 500, a body key that stops
// being returned, a GET that starts answering like a POST.
//
// So this file calls every exported `*Body` function and every
// `create*Handler()` against real `http` request/response objects, and compares
// the result to a checked-in snapshot (`test/bridge-golden.json`). The snapshot
// was captured BEFORE the split; an identical run afterwards is the proof the
// move was mechanical.
//
// Regenerate deliberately with `node test/bridge-golden.mjs --update`, and read
// the diff before committing it.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as panelRoutes from '../lib/adapters/routes/panel.js';
import * as profileRoutes from '../lib/adapters/routes/profile.js';
import * as recordRoutes from '../lib/adapters/routes/records.js';
import * as taskRoutes from '../lib/adapters/routes/tasks.js';

const bridge = { ...taskRoutes, ...recordRoutes, ...profileRoutes, ...panelRoutes };
import { makeLedger } from './_fixture.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const SNAPSHOT = join(here, 'bridge-golden.json');
const update = process.argv.includes('--update');

// ------------------------------------------------------------------ utilities

/** Replace the values that legitimately differ between runs. */
function normalise(value) {
  return JSON.parse(
    JSON.stringify(value, (_key, item) => {
      if (typeof item !== 'string') return item;
      // A wall-clock stamp, `YYYY-MM-DD HH:mm:ss`.
      return item.replace(/\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/g, '<STAMP>');
    }),
  );
}

/**
 * A value as JSON would store it: `undefined` keys dropped. Without this the
 * in-memory object and the snapshot on disk disagree only by the keys JSON
 * cannot represent, which reads as drift that is not there.
 */
const asStored = (value) => JSON.parse(JSON.stringify(value ?? null));

/** A `res` that records status, headers and body. */
function fakeRes() {
  const res = new EventEmitter();
  res.statusCode = undefined;
  res.headers = undefined;
  res.body = '';
  res.writeHead = (status, headers) => {
    res.statusCode = status;
    res.headers = headers;
    return res;
  };
  res.end = (chunk) => {
    if (chunk !== undefined) res.body += String(chunk);
    return res;
  };
  return res;
}

/** A `req` that emits a single JSON body when the handler subscribes. */
function fakeReq({ method = 'GET', url = '/lanes/x', body } = {}) {
  const req = new EventEmitter();
  req.method = method;
  req.url = url;
  if (body !== undefined) {
    const on = req.on.bind(req);
    req.on = (event, handler) => {
      if (event === 'data') handler(Buffer.from(JSON.stringify(body)));
      else if (event === 'end') handler();
      return on(event, handler);
    };
  }
  return req;
}

/** Run one handler and return the answer it wrote. */
function call(handler, options) {
  const res = fakeRes();
  handler(fakeReq(options), res);
  let parsed;
  try {
    parsed = JSON.parse(res.body);
  } catch {
    parsed = res.body;
  }
  return Promise.resolve({ status: res.statusCode, headers: res.headers, body: normalise(parsed) });
}

/** Only the discriminating parts of a handler answer, so the snapshot is stable. */
function shape(answer) {
  const body = answer?.body;
  return {
    status: answer?.status,
    hasJsonHeader: answer?.headers?.['content-type']?.startsWith('application/json') ?? false,
    keys: body && typeof body === 'object' ? Object.keys(body).sort() : typeof body,
    ok: typeof body === 'object' ? body?.ok : undefined,
    kind: typeof body === 'object' ? body?.kind : undefined,
    message: typeof body === 'object' && typeof body?.message === 'string' ? body.message : undefined,
  };
}

// ------------------------------------------------------------------- the dump

async function capture() {
  const dump = {};

  // 1. Every Body function with no root: the panel's first-run contract.
  dump.unbound = {
    projectionBody: bridge.projectionBody(undefined),
    profileBody: bridge.profileBody(undefined),
    archiveBody: bridge.archiveBody(undefined),
    exportBody: bridge.exportBody(undefined),
    backupBody: bridge.backupBody(undefined),
    initBody: bridge.initBody(undefined, {}),
    dropBody: bridge.dropBody(undefined, { slug: 'x' }),
    restoreBody: bridge.restoreBody(undefined, { slug: 'x' }),
    taskBody: bridge.taskBody(undefined, 'x'),
    saveTaskBody: bridge.saveTaskBody(undefined, {}),
    createTaskBody: bridge.createTaskBody(undefined, {}),
    completeBody: bridge.completeBody(undefined, { slug: 'x' }),
    saveProfileBody: bridge.saveProfileBody(undefined, {}),
  };

  const ledger = makeLedger('bridge-golden');
  const { root } = ledger;
  try {
    const base = join(root, ledger.L.dir);
    mkdirSync(join(base, 'tasks'), { recursive: true });
    mkdirSync(join(base, 'context'), { recursive: true });
    writeFileSync(join(base, 'tasks.md'), '# Tasks\n');
    writeFileSync(join(base, 'todo.md'), '# Queue\n');
    writeFileSync(join(base, 'context', 'now.md'), '# Current context\n');
    writeFileSync(join(base, 'context', 'log.md'), '# Context log\n\n');

    // 2. An initialised but empty ledger.
    dump.empty = {
      projectionKind: bridge.projectionBody(root)?.kind,
      projectionCounts: bridge.projectionBody(root)?.counts,
      profileOk: bridge.profileBody(root)?.ok,
      profileDefaults: bridge.profileBody(root)?.defaults,
      templates: bridge.templatesBody({})?.templates?.map((template) => template.id),
      templatesZh: bridge.templatesBody({ language: 'zh' })?.templates?.map((template) => template.id),
      archiveKeys: Object.keys(bridge.archiveBody(root) ?? {}).sort(),
      exportKeys: Object.keys(bridge.exportBody(root) ?? {}).sort(),
      backupKeys: Object.keys(bridge.backupBody(root) ?? {}).sort(),
    };

    // 3. Create a task through the route the panel uses, then read it back.
    const created = bridge.createTaskBody(root, {
      slug: 'golden-task',
      title: 'Golden task',
      description: 'Fixture for the bridge lock',
      line: 'graded',
      deadline: '2026-12-20',
      effortHuman: 4,
      effortAi: 1,
    });
    dump.created = { ok: created?.ok, kind: created?.kind, slug: created?.slug };

    // 4. Read paths over a ledger that has one task.
    const projection = normalise(bridge.projectionBody(root));
    const task = normalise(bridge.taskBody(root, 'golden-task'));
    dump.one = {
      projectionTaskSlugs: projection?.tasks?.map((item) => item.slug),
      projectionCounts: projection?.counts,
      projectionHasFocus: Array.isArray(projection?.focus),
      projectionHasCapacity: typeof projection?.capacity === 'object' && projection?.capacity !== null,
      taskKeys: Object.keys(task ?? {}).sort(),
      taskMetaKeys: Object.keys(task?.task?.meta ?? {}).sort(),
      taskSectionKeys: Object.keys(task?.task?.sections ?? {}).sort(),
      taskMissing: shape({ body: bridge.taskBody(root, 'nope') }),
      taskInvalid: shape({ body: bridge.taskBody(root, '../etc') }),
      archiveItemSlugs: normalise(bridge.archiveBody(root))?.items?.map((item) => item.slug),
      searchHits: normalise(bridge.searchBody(root, { q: 'golden' }))?.results?.map((m) => m.slug),
      searchTotal: bridge.searchBody(root, { q: 'golden' })?.total,
      searchMissKind: bridge.searchBody(root, { q: 'zzzznomatch' })?.kind,
      completeNotReview: shape({ body: bridge.completeBody(root, { slug: 'golden-task' }) }),
      restoreMissing: shape({ body: bridge.restoreBody(root, { slug: 'nope' }) }),
      dropInvalid: shape({ body: bridge.dropBody(root, { slug: '../etc' }) }),
    };

    // 5. A save round-trip through the editor's envelope.
    const saved = bridge.saveTaskBody(root, {
      slug: 'golden-task',
      meta: { title: 'Golden task (edited)', urgency: 40 },
      sections: { goal: 'Ship the split', blocker: '' },
    });
    const afterSave = normalise(bridge.taskBody(root, 'golden-task'));
    dump.saved = {
      ok: saved?.ok,
      kind: saved?.kind,
      appliedCount: saved?.applied?.length,
      title: afterSave?.task?.meta?.title,
      urgency: afterSave?.task?.meta?.urgency,
      goal: afterSave?.task?.sections?.goal,
    };

    // 6. Profile write then read back.
    const written = bridge.saveProfileBody(root, {
      about: 'fixture',
      goals: [{ id: 'g-test', title: 'Test goal', weight: 60 }],
      creed: ['keep it small'],
    });
    dump.profileSaved = { ok: written?.ok, kind: written?.kind, goalIds: written?.profile?.goals?.map((goal) => goal.id) };

    // 7. Every handler, over both methods, reduced to a shape.
    const rootFor = () => root;
    const handlers = {
      projection: bridge.createProjectionHandler,
      init: bridge.createInitHandler,
      task: bridge.createTaskHandler,
      taskCreate: bridge.createTaskCreateHandler,
      profile: bridge.createProfileHandler,
      complete: bridge.createCompleteHandler,
      archive: bridge.createArchiveHandler,
      restore: bridge.createRestoreHandler,
      drop: bridge.createDropHandler,
      templates: bridge.createTemplatesHandler,
      search: bridge.createSearchHandler,
      export: bridge.createExportHandler,
      ics: bridge.createIcsHandler,
      backup: bridge.createBackupHandler,
    };
    const requests = {
      projection: ['GET', undefined],
      init: ['POST', {}],
      task: ['GET', undefined],
      taskCreate: ['POST', {}],
      profile: ['GET', undefined],
      complete: ['POST', {}],
      archive: ['GET', undefined],
      restore: ['POST', {}],
      drop: ['POST', {}],
      templates: ['GET', undefined],
      search: ['GET', undefined],
      export: ['GET', undefined],
      ics: ['GET', undefined],
      backup: ['POST', {}],
    };

    dump.handlers = {};
    for (const [name, factory] of Object.entries(handlers)) {
      const [method, body] = requests[name];
      const handler = factory({ rootFor });
      dump.handlers[`${name}:${method}`] = shape(await call(handler, { method, body }));
      // The wrong method must be distinguishable from the right one.
      const otherMethod = method === 'GET' ? 'POST' : 'GET';
      dump.handlers[`${name}:${otherMethod}`] = shape(
        await call(factory({ rootFor }), { method: otherMethod, body: otherMethod === 'POST' ? {} : undefined }),
      );
    }

    // 8. A handler with no ledger root reports rather than throws.
    dump.unboundHandler = {
      projection: shape(await call(bridge.createProjectionHandler({ rootFor: () => undefined }), { method: 'GET' })),
      archive: shape(await call(bridge.createArchiveHandler({ rootFor: () => undefined }), { method: 'GET' })),
    };
  } finally {
    ledger.cleanup();
  }

  return dump;
}

const actual = await capture();

if (update) {
  writeFileSync(SNAPSHOT, `${JSON.stringify(actual, null, 2)}\n`, 'utf8');
  console.log(`bridge-golden: snapshot written (${Object.keys(actual).length} sections)`);
} else {
  const expected = JSON.parse(readFileSync(SNAPSHOT, 'utf8'));
  // Compare the JSON projection, not the live objects: `undefined` keys exist in
  // memory but not on disk, and that difference is not drift.
  assert.deepEqual(
    asStored(actual),
    expected,
    'the panel route behaviour drifted from test/bridge-golden.json — if the change is intended, rerun with --update and review the diff',
  );
}
