#!/usr/bin/env node
// Runs every host-free test file in this directory and fails the run if any of them exits non-zero.
//
// The tests are plain `node` scripts (no framework) that print nothing on success, so this runner only
// needs to report per-file timing and propagate the failure. It stays dependency-free on purpose: the
// package ships no dev dependencies, and `npm test` must work on a clean clone.
import { spawnSync } from 'node:child_process';
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const runner = fileURLToPath(import.meta.url);
// Never let a test fire a real Windows toast (the reminder timer is opt-out via
// this env var; it is inherited by every child test process).
process.env.LANES_REMINDERS = 'off';
const files = readdirSync(here)
  // `_`-prefixed files are shared helpers, not tests (`_fixture.mjs`).
  .filter((name) => name.endsWith('.mjs') && !name.startsWith('_') && join(here, name) !== runner)
  .sort();

if (files.length === 0) {
  console.error('no test files found next to ' + runner);
  process.exit(1);
}

const failed = [];
for (const file of files) {
  const started = Date.now();
  const result = spawnSync(process.execPath, [join(here, file)], { cwd: here, stdio: 'inherit' });
  const ms = Date.now() - started;
  if (result.status === 0) {
    console.log(`ok   ${file} (${ms} ms)`);
  } else {
    failed.push(file);
    console.log(`FAIL ${file} (exit ${result.status ?? 'signal ' + result.signal}, ${ms} ms)`);
  }
}

if (failed.length > 0) {
  console.error(`\n${failed.length}/${files.length} test files failed: ${failed.join(', ')}`);
  process.exit(1);
}
console.log(`\n${files.length}/${files.length} test files passed`);
