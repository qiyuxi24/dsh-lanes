#!/usr/bin/env node
// The `engines.dsh` gate: DSH refuses to mount a plugin whose range the running
// host does not satisfy, and the refusal is total — no tools, no prompt section,
// no routes, and a `404` in the panel. `0.3.0-rc.1` was rejected by this
// plugin's own `<0.3.0-0` upper bound, so the bound was wrong, not the code.
//
// The range is one line, so the thing worth testing is the comparison itself:
// the prerelease ordering that broke it, the boundaries on either side, and the
// ranges a bundle would plausibly declare. `scripts/host-doctor.mjs` applies the
// same comparison to the host installed on this machine; this file keeps the
// logic honest without needing a host at all.
import assert from 'node:assert/strict';

// Import the helpers from the doctor so there is exactly one implementation.
const { satisfies, parseVersion, compareVersions, unmetRequirements } = await import('../scripts/host-doctor.mjs?test');

// --- prerelease ordering, the thing that broke -----------------------------

assert.equal(compareVersions(parseVersion('0.3.0-rc.1'), parseVersion('0.3.0')), -1, 'a prerelease sorts before its release');
assert.equal(compareVersions(parseVersion('0.3.0'), parseVersion('0.3.0-rc.1')), 1);
assert.equal(compareVersions(parseVersion('0.3.0-rc.1'), parseVersion('0.3.0-rc.2')), -1, 'rc.1 < rc.2');
assert.equal(compareVersions(parseVersion('0.3.0-rc.10'), parseVersion('0.3.0-rc.9')), 1, 'numeric identifiers compare as numbers, not strings');
assert.equal(compareVersions(parseVersion('0.3.0-alpha'), parseVersion('0.3.0-beta')), -1, 'alphanumeric identifiers compare lexically');
assert.equal(compareVersions(parseVersion('0.3.0-alpha'), parseVersion('0.3.0-alpha.1')), -1, 'a shorter prerelease sorts first');
assert.equal(compareVersions(parseVersion('0.3.0-1'), parseVersion('0.3.0-alpha')), -1, 'numeric identifiers sort before alphanumeric');
assert.equal(compareVersions(parseVersion('1.2.3'), parseVersion('1.2.3')), 0);

// --- the range this plugin declares, against every host it must accept -----
//
// The lower bound is `0.2.3-0`, not `0.1.0-0`, and that is a security boundary
// rather than a compatibility guess: `@deepseek-ai/dsh-host-webserver` gained
// its admission step in `0.2.3-alpha.1`. Before that the server has no `auth`
// field at all and applies no Host/Origin/`sec-fetch-site` fence, so a plugin
// registering `/lanes/*` there is reachable from any page via DNS rebinding.
// `0.1.x` and `0.2.0`–`0.2.2` are therefore refused, not merely untested.

const RANGE = '>=0.2.3-0 <0.4.0-0';
for (const version of ['0.2.3-alpha.1', '0.2.3', '0.2.5', '0.3.0-rc.1', '0.3.0', '0.3.5', '0.3.99-rc.7']) {
  assert.equal(satisfies(version, RANGE), true, `${RANGE} must accept ${version}`);
}
for (const version of ['0.1.0', '0.1.7-rc.2', '0.2.0-rc.1', '0.2.2', '0.2.2-rc.5', '0.4.0-rc.0', '0.4.0', '0.5.0', '1.0.0']) {
  assert.equal(satisfies(version, RANGE), false, `${RANGE} must refuse ${version}`);
}
assert.equal(
  satisfies('0.2.2-rc.5', RANGE),
  false,
  '0.2.2 has no route admission, so admitting it would be a hole, not a convenience',
);

// --- the bound that was actually wrong ------------------------------------

assert.equal(
  satisfies('0.3.0-rc.1', '>=0.1.0-0 <0.3.0-0'),
  false,
  'the old upper bound rejected 0.3.0-rc.1 — this is the regression the range test exists for',
);
assert.equal(satisfies('0.2.9', '>=0.1.0-0 <0.3.0-0'), true, 'the old bound did accept 0.2.x, which is why only 0.3 broke');

// --- a bare version means equality, and `^`/`~` mean what npm says --------

assert.equal(satisfies('0.3.0', '0.3.0'), true, 'a bare version is an exact match');
assert.equal(satisfies('0.3.1', '0.3.0'), false);
assert.equal(satisfies('0.3.7', '^0.3.0'), true, '^0.x allows patch bumps');
assert.equal(satisfies('0.4.0', '^0.3.0'), false, '^0.x does not cross the minor');
assert.equal(satisfies('0.3.7', '~0.3.5'), true, '~0.3.5 allows patches within 0.3');
assert.equal(satisfies('0.4.0', '~0.3.5'), false);
assert.equal(satisfies('0.3.0', '*'), true, 'a wildcard accepts anything');

// --- an unparseable range must throw, not silently pass -------------------

assert.throws(() => satisfies('0.3.0', '>=not-a-version'), /unsupported range token|not a version/);
assert.equal(parseVersion('not-a-version'), undefined, 'a non-version parses to undefined, and satisfies() refuses it');
assert.equal(parseVersion('1.2').minor, 2, 'a partial version reads as npm reads it: 1.2 is 1.2.0');
assert.equal(parseVersion('1').patch, 0, '1 is 1.0.0');

// --- the doctor must not be able to run in a way that ignores a failure ---

// --- a profile-wide sweep owes the host's own precedence -------------------
//
// `dsh-app-boot` decides a plugin's admissibility like this: an own
// `engines.dsh` decides *alone* and `peerDependencies` are not consulted;
// only without one does every `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` peer
// have to match, with prereleases participating in the range.
//
// This is not a detail. A sweep that checked `engines.dsh` only — the obvious
// thing to write — reported `dsh-notify-me` as fine on 0.3.0-rc.1, because it
// declares no `engines.dsh` and confines the mismatch to a
// `@deepseek-ai/dsh-client-locale` peer. The host refuses it; the naive sweep
// says it loads. Both directions of that error are in the assertions below.

const RUNTIME = '0.3.0-rc.1';

// An own engines.dsh decides alone: a peer that would fail is not consulted.
assert.equal(
  unmetRequirements({ name: 'ok', version: '1.0.0', engines: { dsh: '>=0.1.0-0 <0.4.0-0' }, peerDependencies: { '@deepseek-ai/dsh': '^0.2.0-rc.2' } }, RUNTIME),
  undefined,
  'engines.dsh decides alone — a failing peer beside a satisfying engines.dsh must not refuse the plugin',
);

// The same plugin without engines.dsh falls back to its peers, and fails.
const peerOnly = unmetRequirements(
  { name: 'peer-only', version: '1.0.0', peerDependencies: { '@deepseek-ai/dsh': '^0.2.0-rc.2' } },
  RUNTIME,
);
assert.deepEqual(peerOnly, { '@deepseek-ai/dsh': '^0.2.0-rc.2' }, 'without engines.dsh, a failing dsh peer must refuse it');

// This is the real shape of `dsh-notify-me`: no engines.dsh, one tight peer.
assert.deepEqual(
  unmetRequirements({
    name: 'dsh-notify-me',
    version: '1.21.3',
    peerDependencies: { '@deepseek-ai/dsh-client-locale': '>=0.2.0-rc.1 <0.3.0-0' },
  }, RUNTIME),
  { '@deepseek-ai/dsh-client-locale': '>=0.2.0-rc.1 <0.3.0-0' },
  'a refused peer is how a plugin with no engines.dsh is refused',
);

// Only `@deepseek-ai/dsh` and its packages count; others are ignored, or every
// plugin with a normally-pinned peer would look refused.
assert.equal(
  unmetRequirements({ name: 'other', version: '1.0.0', peerDependencies: { react: '^18.0.0', zod: '^4' } }, RUNTIME),
  undefined,
  'a non-DSH peer must be ignored: the host only evaluates @deepseek-ai/dsh packages',
);
assert.deepEqual(
  unmetRequirements({ name: 'scoped', version: '1.0.0', peerDependencies: { '@deepseek-ai/dsh-tools': '>=0.1.0-0 <0.2.0-0' } }, RUNTIME),
  { '@deepseek-ai/dsh-tools': '>=0.1.0-0 <0.2.0-0' },
  '@deepseek-ai/dsh-* peers count, not just @deepseek-ai/dsh',
);

// The workspace forms mean "this runtime" — a package built in the monorepo
// declares them, and reading them as literal ranges would refuse a plugin the
// host mounts.
for (const form of ['workspace:^', 'workspace:~', 'workspace:*']) {
  assert.equal(
    unmetRequirements({ name: 'ws', version: '1.0.0', peerDependencies: { '@deepseek-ai/dsh': form } }, RUNTIME),
    undefined,
    `${form} must resolve to the running runtime, not be parsed as a range`,
  );
}

// A default this plugin relies on: its own range admits the host it ships
// against, through the same function the sweep uses.
assert.equal(unmetRequirements({ name: 'dsh-lanes', version: '0.0.0', engines: { dsh: '>=0.2.3-0 <0.4.0-0' } }, RUNTIME), undefined);
assert.deepEqual(
  unmetRequirements({ name: 'stale', version: '0.0.0', engines: { dsh: '>=0.2.0-rc.0 <0.3.0-0' } }, RUNTIME),
  { 'engines.dsh': '>=0.2.0-rc.0 <0.3.0-0' },
  'the common stale declaration must be caught',
);

// A malformed manifest is reported, never silently passed.
assert.throws(() => unmetRequirements({ name: 'bad', version: '1', engines: { dsh: 42 } }, RUNTIME), /non-string engines\.dsh/);
assert.throws(() => unmetRequirements({ name: 'bad', version: '1', peerDependencies: { '@deepseek-ai/dsh': 42 } }, RUNTIME), /non-string peer range/);

// `report()` collects failures and the exit code is derived from them; a script
// that printed FAIL but exited 0 would be worse than no script. The check lives
// here as a source assertion because spawning the real doctor would need a host.
const { readFileSync } = await import('node:fs');
const { dirname, resolve } = await import('node:path');
const { fileURLToPath } = await import('node:url');
const source = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../scripts/host-doctor.mjs'), 'utf8');
assert.match(
  source,
  /process\.exit\(problems\.length === 0 \? 0 : 1\);/,
  'host-doctor must exit non-zero when a check fails',
);
assert.match(source, /if \(!ok\) problems\.push\(label\);/, 'report() must record every failure');

console.log('host-doctor: ok — prerelease ordering, the declared range on both sides, and the failure path');
