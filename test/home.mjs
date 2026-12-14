import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LEGACY_ROOT_ENV, ROOT_ENV, globalRoot } from '../lib/foundation/home.js';
import { findRoot, layout } from '../lib/foundation/ledger-paths.js';

// The plugin was renamed from `dsh-rails` to `dsh-lanes`, and so was the
// directory it keeps its ledger in. These checks pin the promise made to an
// existing install: a ledger written under the old directory is still found,
// and a fresh install never inherits a stray one.
const saved = { DSH_HOME: process.env.DSH_HOME, [ROOT_ENV]: process.env[ROOT_ENV], [LEGACY_ROOT_ENV]: process.env[LEGACY_ROOT_ENV] };

function withEnv(vars, run) {
  process.env.DSH_HOME = vars.DSH_HOME;
  for (const name of [ROOT_ENV, LEGACY_ROOT_ENV]) {
    if (vars[name] === undefined) delete process.env[name];
    else process.env[name] = vars[name];
  }
  try {
    return run();
  } finally {
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  }
}

const scratch = mkdtempSync(join(tmpdir(), 'lanes-home-'));
try {
  // 1. An explicit override wins, current spelling first.
  const homes = join(scratch, 'homes');
  mkdirSync(join(homes, 'rails', '_todo'), { recursive: true });
  assert.equal(
    withEnv({ DSH_HOME: homes, [ROOT_ENV]: join(scratch, 'pinned'), [LEGACY_ROOT_ENV]: join(scratch, 'old') }, globalRoot),
    join(scratch, 'pinned'),
  );

  // 2. The pre-rename env var still works when the new one is unset.
  assert.equal(
    withEnv({ DSH_HOME: homes, [LEGACY_ROOT_ENV]: join(scratch, 'old') }, globalRoot),
    join(scratch, 'old'),
    'a script written against $RAILS_ROOT must keep working',
  );

  // 3. Nothing there yet: a fresh install gets the new directory, not the old one.
  const empty = join(scratch, 'empty');
  mkdirSync(empty);
  assert.equal(withEnv({ DSH_HOME: empty }, globalRoot), join(empty, 'lanes'));

  // 4. A real ledger in the old directory is reused instead of being orphaned.
  const legacy = join(scratch, 'legacy');
  mkdirSync(join(legacy, 'rails', '_todo'), { recursive: true });
  assert.equal(withEnv({ DSH_HOME: legacy }, globalRoot), join(legacy, 'rails'));

  // 4b. The other directory name a ledger may use counts as a ledger too.
  const legacyTodo = join(scratch, 'legacy-todo');
  mkdirSync(join(legacyTodo, 'rails', 'todo'), { recursive: true });
  assert.equal(withEnv({ DSH_HOME: legacyTodo }, globalRoot), join(legacyTodo, 'rails'));

  // 5. A stray empty `rails/` is not a ledger: do not adopt it.
  const stray = join(scratch, 'stray');
  mkdirSync(join(stray, 'rails'), { recursive: true });
  assert.equal(withEnv({ DSH_HOME: stray }, globalRoot), join(stray, 'lanes'));

  // 6. Once the new directory holds a ledger it wins over the old one.
  const both = join(scratch, 'both');
  mkdirSync(join(both, 'lanes', '_todo'), { recursive: true });
  mkdirSync(join(both, 'rails', '_todo'), { recursive: true });
  assert.equal(withEnv({ DSH_HOME: both }, globalRoot), join(both, 'lanes'));

  // 7. `_todo/` and `todo/` can both exist under one root. The directory that
  //    actually holds a ledger wins, even when the other name exists too —
  //    otherwise a stray empty `_todo/` (an aborted init) shadows a populated
  //    `todo/`, and `findRoot`, which looks for `tasks.md`, disagrees with
  //    `layout` about which tree is the ledger.
  const shadowed = join(scratch, 'shadowed');
  mkdirSync(join(shadowed, '_todo'), { recursive: true }); // exists, empty
  mkdirSync(join(shadowed, 'todo', 'tasks'), { recursive: true });
  writeFileSync(join(shadowed, 'todo', 'tasks.md'), '| slug | status |\n', 'utf8');
  assert.equal(layout(shadowed).dir, 'todo', 'a stray empty _todo/ must not shadow a real todo/');
  assert.equal(findRoot(shadowed), shadowed);

  // 8. Neither name holds a ledger yet: the preferred name wins, so a fresh
  //    scaffold and a later read agree before anything is written.
  const neither = join(scratch, 'neither');
  mkdirSync(join(neither, '_todo'), { recursive: true });
  mkdirSync(join(neither, 'todo'), { recursive: true });
  assert.equal(layout(neither).dir, '_todo');

  console.log('home: ok');
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
