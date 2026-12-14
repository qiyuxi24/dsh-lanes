#!/usr/bin/env node
// Every colour in `client.js` must come from a host theme token that the host
// actually defines.
//
// DSH 0.3 renamed three of them (`state-warning-primary` → `state-warn-primary`,
// `alias-font-mono` → `font-markdown-code-font-family`) and one of them,
// `alias-label-quaternary`, was never defined by any release at all. A CSS
// custom property that nobody defines does not throw — it silently resolves to
// `inherited` / the empty string, so the review tone, the monospace slug and the
// dimmed weekend labels all went quietly wrong and no test noticed. Renaming the
// constants fixed the call sites; this file is what stops the next wrong token
// from getting in, because a host-free test cannot read the host's stylesheet.
//
// The allowlist below is the set of tokens this plugin is known to use. Adding a
// token to `client.js` means adding it here, on purpose, after checking that the
// target DSH release defines it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = readFileSync(resolve(repo, 'client.js'), 'utf8');

// Defined by DSH 0.2 and 0.3 alike, plus the two排版 tokens 0.3 introduced as
// the replacement for the removed `alias-font-mono`.
const DEFINED = new Set([
  '--dsw-alias-bg-layer-1',
  '--dsw-alias-bg-layer-2',
  '--dsw-alias-border-l1',
  '--dsw-alias-border-l2',
  '--dsw-alias-interactive-bg-hover',
  '--dsw-alias-label-caption',
  '--dsw-alias-label-on-color',
  '--dsw-alias-label-primary',
  '--dsw-alias-label-secondary',
  '--dsw-alias-label-tertiary',
  '--dsw-alias-state-business-primary',
  '--dsw-alias-state-business-tertiary',
  '--dsw-alias-state-done-primary',
  '--dsw-alias-state-error-primary',
  '--dsw-alias-state-idle-primary',
  '--dsw-alias-state-success-primary',
  '--dsw-alias-state-warn-primary',
  '--dsw-font-markdown-code-font-family',
]);

// Names a past version used and this one must never come back to. Keeping them
// listed separately means the failure message says *why* the token is wrong,
// instead of just "not in the allowlist".
const RETIRED = new Map([
  ['--dsw-alias-state-warning-primary', 'renamed to --dsw-alias-state-warn-primary in 0.3 (0.2 never defined it either)'],
  ['--dsw-alias-font-mono', 'removed; use --dsw-font-markdown-code-font-family'],
  ['--dsw-alias-label-quaternary', 'never defined by the theme; the dimmed-label token is --dsw-alias-label-caption'],
  ['--dsw-alias-label-dimmed', 'defined but unused by 0.3 chrome; caption is the documented dimmed label'],
]);

// Only `var(--dsw-…)` is a real lookup. A bare name in a comment, or the tail of
// the `tokenLabel` regex literal (`/^var\(--dsw-alias-(.+)\)$/`), is not a token;
// the lookahead is what keeps `--dsw-alias-(` from being read as one.
const used = new Set([...source.matchAll(/var\((--dsw-[a-z0-9-]+)(?=[,)\s])/g)].map((m) => m[1]));

for (const token of used) {
  const retired = RETIRED.get(token);
  assert.equal(retired, undefined, `client.js uses ${token}, which is retired: ${retired ?? ''}`);
  assert.ok(DEFINED.has(token), `client.js uses ${token}, which is not in the allowlist of tokens known to be defined by the target DSH release`);
}

// The allowlist must not keep tokens the source stopped using — otherwise it
// silently grows into a list of guesses instead of a list of facts.
for (const token of DEFINED) {
  assert.ok(used.has(token), `the token allowlist names ${token}, but client.js no longer uses it; drop it or the list stops describing reality`);
}

// No literal colour may sneak into a style map: every surface follows the host
// theme unless a profile override supplies the value at runtime.
const hardcoded = [...source.matchAll(/(?:color|background|borderColor|border|fill|stroke)\s*:\s*'(#[0-9a-fA-F]{3,8})'/g)].map((m) => m[1]);
assert.deepEqual(hardcoded, [], 'a style hardcodes a colour instead of using a host theme token');
