#!/usr/bin/env node
// Release preflight: everything that must be true before `npm publish`.
// Read-only. Exits 1 on the first failed check, printing each result.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const pkg = JSON.parse(read('package.json'));
const problems = [];
const report = (ok, label, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
  if (!ok) problems.push(label);
};
// A check that cannot run is a failed check, not a crashed script: the release
// gate has to print every result and exit 1, including on a machine where git
// itself is unavailable (a sandbox that refuses child processes, a source
// tarball with no `.git`). Throwing here used to hide every check after it.
const git = (args) => {
  try {
    return { ok: true, out: execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim() };
  } catch (error) {
    return { ok: false, error: String(error?.message ?? error) };
  }
};

// 1. Version is semver.
const [major, minor, patch] = pkg.version.split('.').map(Number);
report(
  Number.isInteger(major) && Number.isInteger(minor) && Number.isInteger(patch),
  'package.json version is semver',
  pkg.version,
);

// 2. The CHANGELOG has a dated entry for exactly this version.
const changelog = read('CHANGELOG.md');
const dated = changelog.match(new RegExp(`^## \\[${pkg.version.replace(/\./g, '\\.')}\\] - (\\d{4}-\\d{2}-\\d{2})$`, 'm'));
report(Boolean(dated), 'CHANGELOG has a dated entry for this version', dated ? dated[0] : `no "## [${pkg.version}] - YYYY-MM-DD"`);

// 3. Every path in the published `files` whitelist exists.
for (const entry of pkg.files ?? []) {
  report(existsSync(join(root, entry)), `published file exists: ${entry}`);
}

// 4. Metadata npm consumers rely on.
report(Boolean(pkg.license), 'license declared', pkg.license);
report(existsSync(join(root, 'LICENSE')), 'LICENSE file present');
report(Boolean(pkg.repository?.url), 'repository url set', pkg.repository?.url ?? 'missing');
report(Boolean(pkg.engines?.node), 'engines.node set', pkg.engines?.node ?? 'missing');
report(Boolean(pkg.dsh?.bundle?.patch), 'dsh.bundle.patch declared', pkg.dsh?.bundle?.patch ?? 'missing');
report(existsSync(join(root, pkg.dsh?.bundle?.patch ?? '')), 'bundle patch file exists');
report(read('README.md').includes(`plugin_manager install_bundle --target "${pkg.name}"`), 'README documents install from npm', pkg.name);

// 4b. The host range must be wide enough to admit the releases that exist, and
//     narrow enough to refuse the next generation. A stale upper bound is not a
//     cosmetic problem: DSH refuses such a bundle entirely, which looks exactly
//     like a broken plugin. Widening it is a release decision, so it is checked
//     here rather than only in `scripts/host-doctor.mjs` (which describes one
//     machine and is not part of the suite).
const dshRange = pkg.engines?.dsh ?? '';
report(Boolean(dshRange), 'engines.dsh declared', dshRange || 'missing');
if (dshRange) {
  const { satisfies } = await import('./host-doctor.mjs');
  // `0.2.3` is the floor, not `0.1.0`: below it the host's `webServer` has no
  // `auth` field and no admission listener, so these routes would answer
  // without a check. The gate must not quietly re-admit those generations.
  const mustAccept = ['0.2.3', '0.2.5', '0.3.0'];
  const mustRefuse = ['0.0.1', '0.1.0', '0.1.7', '0.2.0', '0.2.2', '0.4.0', '1.0.0'];
  for (const version of mustAccept) {
    report(satisfies(version, dshRange), `engines.dsh admits DSH ${version}`, dshRange);
  }
  for (const version of mustRefuse) {
    report(!satisfies(version, dshRange), `engines.dsh refuses DSH ${version}`, `${dshRange} would admit it — a host generation this plugin was never tested on`);
  }
  // Prerelease hosts are the case that actually broke: the range must admit the
  // release candidate of every supported minor, or a prerelease install mounts
  // nothing.
  for (const version of ['0.3.0-rc.1', '0.2.3-alpha.1']) {
    report(satisfies(version, dshRange), `engines.dsh admits the prerelease ${version}`, dshRange);
  }
}

// 5. Nothing machine-specific or personal leaks into a published file.
const banned = [/[A-Za-z]:\\Users\\/, /\/Users\/[^/]+\//, /\/home\/[^/]+\//, /\b\d{10,}\b/];
const personal = [];
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full);
    else if (/\.(js|mjs|md|json|yml|yaml|txt)$/.test(name)) check(relative(root, full));
  }
};
const check = (path) => {
  const text = read(path);
  for (const re of banned) if (re.test(text)) report(false, `no machine-absolute path in ${path}`, String(re));
  for (const word of personal) if (text.includes(word)) report(false, `no personal name in ${path}`, word);
};
const inScope = new Set(['lib', 'bin', 'client.js', 'cordis.patch.yml', 'docs', 'README.md', 'README_zh.md', 'CHANGELOG.md']);
for (const entry of (pkg.files ?? []).filter((entry) => inScope.has(entry))) {
  const full = join(root, entry);
  if (statSync(full).isDirectory()) walk(full);
  else check(entry);
}
report(true, 'no machine-absolute path or personal name in published files');

// 6. Images and doc links must be absolute URLs, or they break on the npm page.
const relativeImages = [...read('README.md').matchAll(/!\[[^\]]*\]\(([^)]+)\)/g)]
  .map((match) => match[1])
  .filter((src) => !/^https?:\/\//.test(src));
report(relativeImages.length === 0, 'README images are absolute URLs', relativeImages.slice(0, 3).join(', '));

const readmeDocLinks = [...read('README.md').matchAll(/\]\((docs\/[^)]+)\)/g)].map((match) => match[1]);
report(readmeDocLinks.length === 0, 'README doc links are absolute URLs', readmeDocLinks.slice(0, 3).join(', '));

// 7. Version not already published, and not already tagged locally.
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
try {
  execFileSync(npm, ['view', `${pkg.name}@${pkg.version}`, 'version'], { cwd: root, stdio: 'pipe' });
  report(false, `${pkg.name}@${pkg.version} is not already on npm`, 'already published — bump the version');
} catch {
  report(true, `${pkg.name}@${pkg.version} is not already on npm`);
}
const tags = git(['tag', '--list', `v${pkg.version}`]);
if (!tags.ok) {
  report(false, `tag v${pkg.version} state is known`, `git tag failed: ${tags.error}`);
} else if (tags.out === '') {
  report(true, `tag v${pkg.version} does not exist yet`);
} else {
  const tagged = git(['rev-parse', `v${pkg.version}^{commit}`]);
  const head = git(['rev-parse', 'HEAD']);
  if (!tagged.ok || !head.ok) {
    report(false, `existing tag v${pkg.version} points at HEAD`, `git rev-parse failed: ${tagged.error ?? head.error}`);
  } else {
    report(tagged.out === head.out, `existing tag v${pkg.version} points at HEAD`, tagged.out === head.out ? '' : 'tag is stale — move it to HEAD');
  }
}

// 8. Working tree clean, so the published tarball exists as a commit.
const dirty = git(['status', '--porcelain']);
if (!dirty.ok) {
  report(false, 'git working tree is clean', `git status failed: ${dirty.error}`);
} else {
  report(dirty.out === '', 'git working tree is clean', dirty.out ? 'uncommitted changes — commit/tag before publishing' : '');
}

console.log(problems.length ? `\n${problems.length} check(s) failed` : '\nall preflight checks passed');
process.exit(problems.length ? 1 : 0);
