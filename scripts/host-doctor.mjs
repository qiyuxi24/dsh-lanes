#!/usr/bin/env node
// Host doctor: does this plugin still fit the DSH that is installed here?
//
// `engines.dsh` is a one-line range that DSH either satisfies or refuses, and a
// refusal is total — no tools, no prompt section, no routes. The 0.3.0-rc.1
// release proved that a stale upper bound looks exactly like a broken plugin, so
// the range is not the thing to check *after* something breaks.
//
// This script reads the host that is actually installed and checks the four
// surfaces this plugin depends on, then says what to do about a mismatch. It is
// read-only, it needs no dependency, and it is not part of `npm test` because it
// describes one machine, not the repository.
//
// `--profile` is the second half of the same concern, turned around: instead of
// asking "does this plugin fit the host", it asks "which plugins in this profile
// does the host refuse". A refused row is silent — `plugin_manager` keeps the
// saved `enabled: true` beside an `error` nothing on screen surfaces — so a
// profile can carry features that stopped existing weeks ago.
//
// Usage:
//   node scripts/host-doctor.mjs                       # find the installed host
//   node scripts/host-doctor.mjs --app "<path>/app.asar"  # or $DSH_APP_PATH
//   node scripts/host-doctor.mjs --profile <dir>       # check every plugin in a profile
//   node scripts/host-doctor.mjs --json
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// --- an asar reader, just enough to list files and read one ----------------

/**
 * Read an Electron `app.asar`: a pickle holding a JSON directory, then the
 * packed file data. Every file entry carries a byte offset into that data.
 */
function openAsar(path) {
  const buffer = readFileSync(path);
  const jsonLength = buffer.readUInt32LE(12);
  const header = JSON.parse(buffer.subarray(16, 16 + jsonLength).toString('utf8'));
  // The packed data begins right after the header JSON, aligned to 4 bytes.
  const payloadStart = 16 + jsonLength + ((4 - (jsonLength % 4)) % 4);
  const walk = (node, prefix, out) => {
    for (const [name, entry] of Object.entries(node.files ?? {})) {
      const full = prefix ? `${prefix}/${name}` : name;
      if (entry.files) walk(entry, full, out);
      else out.set(full, { offset: Number(entry.offset), size: Number(entry.size) });
    }
    return out;
  };
  const files = walk(header, '', new Map());
  return {
    path,
    files,
    read(name) {
      const entry = files.get(name);
      if (!entry) return undefined;
      return buffer.subarray(payloadStart + entry.offset, payloadStart + entry.offset + entry.size);
    },
    text(name) {
      const bytes = this.read(name);
      return bytes ? bytes.toString('utf8') : undefined;
    },
  };
}

// --- semver, the subset a range here needs --------------------------------

/**
 * Parse a version into comparable parts. A prerelease sorts *before* its release
 * (`0.3.0-rc.1` < `0.3.0`), which is exactly the ordering that made
 * `>=0.1.0-0 <0.3.0-0` reject `0.3.0-rc.1` itself. A partial version is read the
 * way npm reads it: `1.2` is `1.2.0` and `1` is `1.0.0`.
 */
function parseVersion(text) {
  const match = /^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?$/.exec(text.trim());
  if (!match) return undefined;
  const pre = match[4] ? match[4].split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part)) : [];
  return {
    major: Number(match[1]),
    minor: Number(match[2] ?? 0),
    patch: Number(match[3] ?? 0),
    pre,
    raw: text.trim(),
  };
}

const cmpIdent = (a, b) => {
  const aNum = typeof a === 'number';
  const bNum = typeof b === 'number';
  if (aNum && bNum) return a === b ? 0 : a < b ? -1 : 1;
  if (aNum) return -1; // numeric identifiers sort before alphanumeric
  if (bNum) return 1;
  return a === b ? 0 : a < b ? -1 : 1;
};

function compareVersions(a, b) {
  for (const key of ['major', 'minor', 'patch']) {
    if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1;
  }
  // A version with a prerelease is lower than the same version without one.
  if (a.pre.length === 0 && b.pre.length === 0) return 0;
  if (a.pre.length === 0) return 1;
  if (b.pre.length === 0) return -1;
  const length = Math.max(a.pre.length, b.pre.length);
  for (let i = 0; i < length; i += 1) {
    if (a.pre[i] === undefined) return -1;
    if (b.pre[i] === undefined) return 1;
    const order = cmpIdent(a.pre[i], b.pre[i]);
    if (order !== 0) return order;
  }
  return 0;
}

/**
 * Does `version` satisfy `range`? Supports the comparators a bundle here would
 * realistically declare: `>=`, `>`, `<`, `<=`, `=`, `^`, `~`, and space-joined
 * conjunctions. Anything outside that subset throws, so an unsupported range is
 * reported rather than silently "passing".
 */
function satisfies(version, range) {
  const target = parseVersion(version);
  if (!target) throw new Error(`not a version: ${version}`);
  const trim = range.trim();
  if (['*', ''].includes(trim)) return true;
  if (trim.includes('||')) {
    return trim.split('||').some((branch) => satisfies(version, branch));
  }
  for (const comparator of trim.split(/\s+/)) {
    const match = /^(>=|<=|>|<|=|\^|~)?(.+)$/.exec(comparator);
    const operator = match[1] ?? '=';
    const bound = parseVersion(match[2]);
    if (!bound) throw new Error(`unsupported range token: ${comparator}`);
    const order = compareVersions(target, bound);
    let ok;
    switch (operator) {
      case '>=': ok = order >= 0; break;
      case '>': ok = order > 0; break;
      case '<=': ok = order <= 0; break;
      case '<': ok = order < 0; break;
      case '=': ok = order === 0; break;
      // npm's caret: the leftmost non-zero part may not change, so `^0.3.0` stays
      // below `0.4.0` and `^0.0.3` below `0.0.4`. Getting this wrong is how a
      // range quietly admits a host generation the plugin was never tested on.
      case '^':
        ok = order >= 0 && (bound.major > 0
          ? target.major === bound.major
          : bound.minor > 0
            ? target.major === 0 && target.minor === bound.minor
            : target.major === 0 && target.minor === 0 && target.patch === bound.patch);
        break;
      // npm's tilde: the minor may not change.
      case '~':
        ok = order >= 0 && target.major === bound.major && target.minor === bound.minor;
        break;
      default:
        throw new Error(`unsupported range operator: ${operator}`);
    }
    if (!ok) return false;
  }
  return true;
}

/**
 * Do a plugin's own DSH requirements accept `runtimeVersion`?
 *
 * This mirrors the host's rule rather than inventing one. `dsh-app-boot` reads
 * a plugin's manifest like this: an own `engines.dsh` **decides alone**, and
 * `peerDependencies` are not consulted at all; only when there is no
 * `engines.dsh` does it require every `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*`
 * peer to match. Ranges are evaluated with prereleases included, which is why
 * `<0.3.0-0` refuses `0.3.0-rc.1` itself.
 *
 * Getting the precedence wrong is not a cosmetic bug: it would report a plugin
 * as refused when the host mounts it, or the reverse — and the reverse is the
 * failure this whole feature exists to catch.
 *
 * @param manifest - a parsed plugin `package.json`; inherited fields are ignored.
 * @param runtimeVersion - the running DSH version.
 * @returns `undefined` when the plugin is admissible, else the unmet
 *   requirements as `{ field: range }` — the same shape the host reports.
 */
function unmetRequirements(manifest, runtimeVersion) {
  const engines = Object.hasOwn(manifest, 'engines') && typeof manifest.engines === 'object' && manifest.engines !== null
    ? manifest.engines
    : {};
  if (Object.hasOwn(engines, 'dsh')) {
    const range = engines.dsh;
    if (typeof range !== 'string') throw new Error(`${manifest.name ?? 'plugin'} declares a non-string engines.dsh`);
    return satisfies(runtimeVersion, range) ? undefined : { 'engines.dsh': range };
  }
  if (!Object.hasOwn(manifest, 'peerDependencies') || typeof manifest.peerDependencies !== 'object' || manifest.peerDependencies === null) {
    return undefined;
  }
  const unmet = {};
  for (const [name, range] of Object.entries(manifest.peerDependencies)) {
    if (typeof range !== 'string') throw new Error(`${manifest.name ?? 'plugin'} declares a non-string peer range for ${name}`);
    if (name !== '@deepseek-ai/dsh' && !name.startsWith('@deepseek-ai/dsh-')) continue;
    // The three workspace forms refer to the runtime itself for peers — they are
    // what a package built from the DSH monorepo declares, and treating them as
    // literal ranges would refuse a plugin the host accepts.
    const effective = ['workspace:^', 'workspace:~', 'workspace:*'].includes(range) ? runtimeVersion : range;
    if (!satisfies(runtimeVersion, effective)) unmet[name] = range;
  }
  return Object.keys(unmet).length === 0 ? undefined : unmet;
}

export { parseVersion, compareVersions, satisfies, unmetRequirements };

// Everything below runs the checks against this machine's installed host. It is
// skipped when the file is imported, so `test/host-doctor.mjs` can use the
// comparison above without needing a DSH installation — and without the import
// silently exiting the test process.
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2);
  const asJson = args.includes('--json');
  const flag = (name) => {
    const index = args.indexOf(name);
    return index >= 0 ? args[index + 1] : undefined;
  };
  // `--profile` without a value means "the desktop profile", which is the only
  // one a normal install runs; a value points at any profile directory. The
  // flag is also allowed to sit directly before another flag (`--profile
  // --json`), so a value that looks like a flag is not taken as one.
  const wantsProfile = args.includes('--profile');
  const profileArgRaw = flag('--profile');
  const profileArg = profileArgRaw && !profileArgRaw.startsWith('--') ? profileArgRaw : undefined;
  if (wantsProfile) {
    runProfile({ asJson, profile: profileArg || defaultProfile(), hostApp: flag('--app') });
  } else {
    run({ asJson, flag });
  }
}

/** The profile a normal desktop install runs: `$DSH_HOME/profiles/desktop`. */
function defaultProfile() {
  const home = process.env.DSH_HOME
    || (process.env.USERPROFILE && join(process.env.USERPROFILE, '.dsh'))
    || (process.env.HOME && join(process.env.HOME, '.dsh'));
  return home ? join(home, 'profiles', 'desktop') : undefined;
}

function run({ asJson, flag }) {

  // --- find the installed host ---------------------------------------------

  /** Candidate `app.asar` paths, most specific first. No personal path is baked in. */
  function candidates() {
    const out = [flag('--app'), process.env.DSH_APP_PATH].filter(Boolean);
    const roots = [process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs'), process.env.PROGRAMFILES].filter(Boolean);
    for (const root of roots) {
      if (!existsSync(root)) continue;
      for (const entry of readdirSync(root, { withFileTypes: true })) {
        if (!entry.isDirectory() || !/deepseek.?harness/i.test(entry.name)) continue;
        out.push(join(root, entry.name, 'resources', 'app.asar'));
      }
    }
    return out;
  }

  const found = candidates().find((path) => path && existsSync(path));
  const problems = [];
  const notes = [];
  const report = (ok, label, detail = '') => {
    if (!ok) problems.push(label);
    if (!asJson) console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}${detail ? ` — ${detail}` : ''}`);
  };

  if (!found) {
    console.error('No DSH installation found. Pass --app "<path>/resources/app.asar" or set $DSH_APP_PATH.');
    process.exit(2);
  }

  const asar = openAsar(found);
  const appPkg = JSON.parse(asar.text('package.json'));
  const hostVersion = appPkg.version;
  const pkg = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'));

  report(true, 'host located', `${appPkg.name} ${hostVersion}`);
  report(true, 'plugin version', pkg.version);

  // 1. The range check the host itself performs.
  const range = pkg.engines?.dsh;
  if (!range) {
    report(false, 'engines.dsh is declared');
  } else {
    let accepted;
    try {
      accepted = satisfies(hostVersion, range);
    } catch (error) {
      report(false, 'engines.dsh can be evaluated', error.message);
    }
    if (accepted !== undefined) {
      report(
        accepted,
        `engines.dsh accepts ${hostVersion}`,
        accepted ? range : `declared "${range}" refuses it — the host would mount nothing (incompatible-version)`,
      );
    }
  }

  // 2. Every service the host-side half injects still exists in the host.
  const hostSources = [...asar.files.keys()].filter(
    (name) => name.startsWith('dsh/') && name.endsWith('.js'),
  );
  const corpus = hostSources
    .filter((name) => (asar.files.get(name)?.size ?? 0) < 4_000_000)
    .map((name) => asar.text(name) ?? '')
    .join('\n');
  report(hostSources.length > 0, 'host package sources readable', `${hostSources.length} files`);

  const indexSource = readFileSync(join(repo, 'lib/index.js'), 'utf8');
  const injectMatch = /export const inject = \[([^\]]*)\]/.exec(indexSource);
  const injected = injectMatch ? [...injectMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
  for (const service of injected) {
    // The host provides a service by name; the string appears in its registry.
    const present = corpus.includes(`"${service}"`) || corpus.includes(`'${service}'`);
    report(present, `injected service exists: ${service}`);
  }

  // 3. Every theme token the panel uses must be one the host defines. A custom
  //    property nobody defines does not throw: it silently resolves to nothing.
  const defined = new Set();
  for (const match of corpus.matchAll(/(--dsw-[a-z0-9-]+)\s*:/g)) defined.add(match[1]);
  const client = readFileSync(join(repo, 'client.js'), 'utf8');
  const used = new Set([...client.matchAll(/var\((--dsw-[a-z0-9-]+)/g)].map((m) => m[1]));
  const missing = [...used].filter((token) => !defined.has(token));
  report(defined.size > 0, 'host theme tokens readable', `${defined.size} defined`);
  report(
    missing.length === 0,
    'every theme token the panel uses is defined by the host',
    missing.length === 0 ? `${used.size} checked` : `undefined here: ${missing.join(', ')}`,
  );

  // 4. The client-side navigation call: 0.3 replaced `sessions.open` with
  //    `uiWorkspace.openSession`, and the panel probes both. The client packages
  //    are packed as `<package>/lib/client.js` inside the same asar as the host
  //    services, so the corpus above already contains them.
  const hasUiWorkspace = corpus.includes('uiWorkspace');
  const hasSessionsOpen = corpus.includes('openSession');
  const navDetail = hasUiWorkspace
    ? (hasSessionsOpen ? 'uiWorkspace.openSession (0.3+)' : 'uiWorkspace found but no openSession — check the panel degrades')
    : (hasSessionsOpen ? 'sessions.open (older host)' : 'neither — the Source action degrades to disabled');
  report(hasUiWorkspace || hasSessionsOpen, 'the panel has a session-navigation path into this host', navDetail);

  // --- the advice ----------------------------------------------------------

  const hostTokenProblems = [];
  for (const match of corpus.matchAll(/var\((--dsw-[a-z0-9-]+)\)/g)) {
    if (!defined.has(match[1])) hostTokenProblems.push(match[1]);
  }
  if (hostTokenProblems.length > 0) {
    notes.push(
      `the host's own styles reference ${hostTokenProblems.length} token(s) it never defines (${[...new Set(hostTokenProblems)].slice(0, 5).join(', ')}). That is the host's bug, not this plugin's, and one more reason not to copy a token from its source without checking.`,
    );
  }

  if (asJson) {
    console.log(JSON.stringify({
      host: { name: appPkg.name, version: hostVersion, path: found },
      plugin: { version: pkg.version, enginesDsh: range },
      accepted: range ? satisfies(hostVersion, range) : false,
      injected,
      themeTokens: { used: used.size, definedByHost: defined.size, missing },
      problems,
      notes,
    }, null, 2));
  } else {
    for (const note of notes) console.log(`\nnote: ${note}`);
    console.log(
      problems.length === 0
        ? '\nthis plugin fits the installed host.'
        : `\n${problems.length} check(s) failed. A failed engines.dsh refuses the plugin entirely; fix package.json and restart DSH, then re-run this.`,
    );
  }
  process.exit(problems.length === 0 ? 0 : 1);

}

// --- a profile-wide compatibility sweep ----------------------------------

/**
 * Check **every plugin in a profile**, not just this one.
 *
 * Why this exists: a refused plugin is silent. `plugin_manager` keeps
 * `enabled: true` — that field records the owner's saved selection, not the
 * compatibility verdict — and adds an `error` object beside it that nothing on
 * screen draws attention to. A profile can therefore carry three plugins that
 * have not mounted since the last host upgrade, and the only visible symptom is
 * a feature quietly not being there. This walks the profile's own declarations
 * and applies the host's real rule to each.
 *
 * Each package is resolved where it is actually loaded from: a profile
 * dependency from the profile's `node_modules`, a host bundle from inside the
 * installed `app.asar`. Both are what the loader sees, so the answer matches
 * the host's own.
 *
 * @param options.asJson - emit machine-readable JSON instead of the report.
 * @param options.profile - the profile directory.
 * @param options.hostApp - an explicit `app.asar`, or undefined to find one.
 */
function runProfile({ asJson, profile, hostApp }) {
  if (!profile) {
    console.error('No profile found. Pass --profile "<dir>" (or set $DSH_HOME) and try again.');
    process.exit(2);
  }
  const manifestPath = join(profile, 'package.json');
  if (!existsSync(manifestPath)) {
    console.error(`Not a profile: ${manifestPath} does not exist.`);
    process.exit(2);
  }

  const local = [hostApp, process.env.DSH_APP_PATH].filter(Boolean);
  const roots = [process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA, 'Programs'), process.env.PROGRAMFILES].filter(Boolean);
  for (const root of roots) {
    if (!existsSync(root)) continue;
    for (const entry of readdirSync(root, { withFileTypes: true })) {
      if (entry.isDirectory() && /deepseek.?harness/i.test(entry.name)) local.push(join(root, entry.name, 'resources', 'app.asar'));
    }
  }
  const found = local.find((path) => path && existsSync(path));
  if (!found) {
    console.error('No DSH installation found. Pass --app "<path>/resources/app.asar" or set $DSH_APP_PATH.');
    process.exit(2);
  }

  const asar = openAsar(found);
  const hostVersion = JSON.parse(asar.text('package.json')).version;
  const profilePkg = JSON.parse(readFileSync(manifestPath, 'utf8'));

  /**
   * A package's manifest, read from wherever this profile loads it.
   * @returns `{ manifest }`, `{ missing: reason }`, or `{ unreadable: reason }`.
   */
  const readPlugin = (name) => {
    const disk = join(profile, 'node_modules', ...name.split('/'), 'package.json');
    if (existsSync(disk)) {
      try {
        return { manifest: JSON.parse(readFileSync(disk, 'utf8')), origin: 'profile' };
      } catch (error) {
        return { unreadable: error.message, origin: 'profile' };
      }
    }
    const packed = `dsh/node_modules/${name}/package.json`;
    const text = asar.text(packed);
    if (text !== undefined) {
      try {
        return { manifest: JSON.parse(text), origin: 'asar' };
      } catch (error) {
        return { unreadable: error.message, origin: 'asar' };
      }
    }
    return { missing: 'not installed in this profile and not packed in the host' };
  };

  const bundles = Array.isArray(profilePkg?.dsh?.profile?.bundles) ? profilePkg.dsh.profile.bundles : [];
  const dependencies = Object.keys(profilePkg?.dependencies ?? {});
  // A package can be both (a bundle listed as a dependency); report it once.
  const names = [...new Set([...bundles, ...dependencies])].sort();

  const rows = [];
  for (const name of names) {
    const read = readPlugin(name);
    const isBundle = bundles.includes(name);
    if (read.missing) {
      // A listed bundle nobody provides is the case `0.3.0-rc.2` creates: it
      // retires `@deepseek-ai/dsh-cua-bundle` and never publishes it again, so
      // the entry survives in the profile while the package does not.
      rows.push({ name, isBundle, state: 'missing', detail: read.missing });
      continue;
    }
    if (read.unreadable) {
      rows.push({ name, isBundle, state: 'unreadable', detail: read.unreadable });
      continue;
    }
    const { manifest, origin } = read;
    let unmet;
    try {
      unmet = unmetRequirements(manifest, hostVersion);
    } catch (error) {
      rows.push({ name, isBundle, version: manifest.version, origin, state: 'unreadable', detail: error.message });
      continue;
    }
    rows.push({
      name,
      isBundle,
      version: manifest.version,
      origin,
      state: unmet ? 'refused' : 'ok',
      // A dependency that is not also a bundle is resolved but never composed:
      // it can sit here refused for months without anything being missing.
      // Only a bundle's refusal actually costs a feature.
      detail: unmet
        ? `${isBundle ? '' : 'not a bundle, so nothing is mounted for it; '}${Object.entries(unmet)
            .map(([field, range]) => `${field} ${range} does not admit ${hostVersion}`)
            .join('; ')}`
        : '',
    });
  }

  const refused = rows.filter((row) => row.state === 'refused');
  // The distinction that changes what to do: a refused *bundle* is a feature
  // that is not there, while a refused dependency that is not also a bundle is
  // resolved but never composed, so its refusal costs nothing today.
  const refusedBundles = refused.filter((row) => row.isBundle);
  const missing = rows.filter((row) => row.state === 'missing');
  const unreadable = rows.filter((row) => row.state === 'unreadable');
  const problems = [...refused, ...missing, ...unreadable];

  if (asJson) {
    console.log(JSON.stringify({
      host: { version: hostVersion, path: found },
      profile: { path: profile, bundles: bundles.length, dependencies: dependencies.length },
      rows,
      refused: refused.length,
      refusedBundles: refusedBundles.length,
      missing: missing.length,
      unreadable: unreadable.length,
    }, null, 2));
    process.exit(problems.length === 0 ? 0 : 1);
  }

  console.log(`host    ${hostVersion}`);
  console.log(`profile ${profile}`);
  console.log(`${rows.length} package(s): ${bundles.length} bundle(s), ${dependencies.length} dependency(ies)\n`);
  for (const row of rows) {
    if (row.state === 'ok') continue;
    const mark = row.state === 'refused' ? 'REFUSED ' : row.state === 'missing' ? 'MISSING ' : 'UNREADABLE';
    const what = `${row.name}${row.version ? `@${row.version}` : ''}${row.isBundle ? ' (bundle)' : ''}`;
    console.log(`${mark} ${what}`);
    console.log(`         ${row.detail}`);
  }
  console.log(
    `\n${rows.length - problems.length} mounted, ${refusedBundles.length} refused bundle(s), `
    + `${refused.length - refusedBundles.length} refused non-bundle(s), ${missing.length} missing, ${unreadable.length} unreadable.`,
  );
  if (refusedBundles.length > 0) {
    console.log(
      '\nA refused bundle is the one that hurts: it is listed as a bundle, it carries `enabled: true`,'
      + '\nand it never mounts — so the feature it provides is simply absent, with no error on screen.',
    );
  }
  if (problems.length > 0) {
    console.log(
      '\nA refused row is silent: `plugin_manager` still reports the saved `enabled: true` beside an\n'
      + '`error.code` nothing on screen surfaces. Fix by installing a release whose requirements accept\n'
      + `this host — or, only with an exemption you have deliberately accepted, by widening a \`link:\` source.\n`
      + 'Never patch a registry-installed copy under the profile\'s node_modules: the next install replaces it.',
    );
  }
  process.exit(problems.length === 0 ? 0 : 1);
}
