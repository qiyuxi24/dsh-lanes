#!/usr/bin/env node
// Dead code: an import nothing uses, or an export nothing reaches.
//
// Both accumulated silently during the split — a mechanical rewire leaves
// imports behind, and a deleted caller leaves an export that looks alive because
// the name still compiles. Neither breaks a test, which is exactly why they need
// one.
//
// Two details that made earlier attempts at this scan lie:
//   1. `stripNoise` blanks string literals, including a module specifier, so an
//      import regex over the cleaned text never matches and every imported name
//      looks used. Specifiers are read from the RAW source.
//   2. Removing import statements by regex can delete code that shares a line
//      with one. Statements are removed line by line instead.
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { stripNoise } from './_strip.mjs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** Every module the plugin ships, as a repo-relative path. */
function libModules() {
  const out = [];
  const walk = (dir, prefix) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) walk(join(dir, entry.name), `${prefix}${entry.name}/`);
      else if (entry.name.endsWith('.js')) out.push(`lib/${prefix}${entry.name}`);
    }
  };
  walk(join(repo, 'lib'), '');
  return out.sort();
}

/** Remove every import statement, line by line, keeping everything else. */
function withoutImports(source) {
  const out = [];
  let inImport = false;
  for (const line of source.split('\n')) {
    if (!inImport && /^\s*import\b/.test(line)) {
      if (/from\s*'[^']*'/.test(line)) continue; // complete on one line
      inImport = true;
      continue;
    }
    if (inImport) {
      if (/from\s*'[^']*'/.test(line)) inImport = false;
      continue;
    }
    out.push(line);
  }
  return out.join('\n');
}

/**
 * Remove the spread operator before scanning identifiers.
 *
 * `...name` is a real reference, but the look-behind that excludes member
 * access (`object.name`) sees the preceding `.` and drops it — which is how
 * `...searchLedger(...)` looked unused. Blanking the three dots keeps the
 * offsets and leaves a plain identifier behind.
 */
function despread(source) {
  return source.replace(/\.\.\./g, '   ');
}

const modules = libModules();

// 1. No unused import.
const unused = [];
for (const file of modules) {
  const raw = readFileSync(join(repo, file), 'utf8');
  const body = despread(stripNoise(withoutImports(raw)));
  for (const match of raw.matchAll(/import\s*\{([\s\S]*?)\}\s*from\s*'([^']+)'/g)) {
    for (const part of match[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/).pop().trim();
      if (!name) continue;
      if (!new RegExp(`(?<![.\\w$])${name}(?![\\w$])`).test(body)) {
        unused.push(`${file}: ${name} (from ${match[2]})`);
      }
    }
  }
}
assert.deepEqual(unused, [], `unused imports:\n  ${unused.join('\n  ')}`);

// 2. No export that nothing reaches. A name counts as reached if any other
//    module, the CLI, the panel or a test mentions it; an export used only
//    inside its own module is not dead, merely over-exported.
const consumers = [];
for (const file of modules) consumers.push(file);
consumers.push('bin/lanes-context.mjs', 'client.js');
for (const dir of ['test', 'scripts']) {
  for (const entry of readdirSync(join(repo, dir))) {
    if (entry.endsWith('.mjs') || entry.endsWith('.js')) consumers.push(`${dir}/${entry}`);
  }
}

const corpus = new Map();
for (const file of consumers) corpus.set(file, despread(stripNoise(readFileSync(join(repo, file), 'utf8'))));

const dead = [];
for (const file of modules) {
  const clean = stripNoise(readFileSync(join(repo, file), 'utf8'));
  const names = new Set();
  for (const match of clean.matchAll(/^export\s+(?:async\s+)?function\s+(\w+)/gm)) names.add(match[1]);
  for (const match of clean.matchAll(/^export\s+const\s+(\w+)/gm)) names.add(match[1]);

  for (const name of names) {
    const pattern = new RegExp(`(?<![.\\w$])${name}(?![\\w$])`);
    let reached = false;
    for (const [other, text] of corpus) {
      if (other !== file && pattern.test(text)) { reached = true; break; }
    }
    if (reached) continue;
    const own = despread(clean).split('\n').filter((line) => !/^export\s/.test(line)).join('\n');
    if (!pattern.test(own)) dead.push(`${file}: ${name}`);
  }
}
assert.deepEqual(dead, [], `exports nothing reaches:\n  ${dead.join('\n  ')}`);

// The scan must actually be able to fail: plant a violation and re-check the
// same code path, so a broken regex cannot pass this file silently.
const probe = "import { readFileSync, writeFileSync } from 'node:fs';\nconst x = readFileSync('a', 'utf8');\n";
const probeBody = stripNoise(withoutImports(probe));
const probeMissed = ['readFileSync', 'writeFileSync']
  .filter((name) => !new RegExp(`(?<![.\\w$])${name}(?![\\w$])`).test(probeBody));
assert.deepEqual(probeMissed, ['writeFileSync'], 'the unused-import scan cannot detect a violation');

// stripNoise must be offset-preserving, or every finding above points at the
// wrong place. A regex literal holding a backtick once blanked whole files, so
// this is checked against every shipped module rather than assumed.
for (const file of [...modules, 'client.js']) {
  const raw = readFileSync(join(repo, file), 'utf8');
  const clean = stripNoise(raw);
  assert.equal(clean.length, raw.length, `stripNoise changed the length of ${file}`);
  assert.equal(
    clean.split('\n').length,
    raw.split('\n').length,
    `stripNoise changed the line count of ${file}`,
  );
}
