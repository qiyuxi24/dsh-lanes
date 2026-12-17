# Development

## Repository layout

```
package.json            bundle declaration: dsh.bundle.patch, dsh.client.inject, bin, engines
cordis.patch.yml        one insert: lanes -> ./lib/index.js (root optional, defaults to the global ledger)
client.js               browser half: thirteen `§` sections in dependency order, plain ESM; `test/client-sections.mjs` enforces the order and the no-forward-reference rule

lib/index.js            L5 composition root: root resolution, route mounting, turn log, the tool registry loop

lib/foundation/         L0 — pure, depend on nothing inside the plugin
  context-contract.js   envelope constants shared by the tool and the CLI
  defaults.js           every shipped default: behaviour, scoring, colour roles, priority ladder, lane cap, text budgets
  format.js             the EN/ZH template table and alias map, the single source of section headings
  holidays.js           Chinese public-holiday table
  home.js               dshHome() + globalRoot()
  ledger-paths.js       the ledger tree shape: layout / findRoot / ledgerDirName, LEDGER_DIRS, STATES
  slug.js               what a task slug may be — the one copy of the pattern
  tool-names.js         the canonical tool-name sets and TOOL_ORDER (the order the model reads tools in)

lib/primitives/         L1 — pure transforms over plain data
  accounting.js         tool-call accounting over a session's event stream (snapshot + turn log numbers)
  dates.js              pure date math: localDay/localStamp, deadline parse, priority ladder, DST-proof weekNumber
  frontmatter.js        task-header parse/render, the only place the frontmatter shape and JSON escaping live
  http.js               the panel routes' shared HTTP plumbing (method/query/JSON body/root getter)
  language.js           the scaffold language (`context/language`): ledgerLang / setLedgerLang
  ledger-markdown.js    pure markdown transforms: index/queue rendering, section replace/remove, resources
  log.js                the append-only context log: parseLog / appendLog / logEntry / logDirectory
  route-state.js        which host surfaces mounted, reported by todo_context action=doctor
  schedule-parse.js     the schedule's pure half: line grammar, `parseWhen`/`parseWeeks`, no I/O
  task-io.js            task-file I/O: readTask / writeTaskAt / activeTasks, the legacy-`files` migration

lib/domain/             L2 — one concern each, no I/O except its own file
  alarm.js              deadline-alarm acknowledgements (`context/alarm.json`)
  capacity.js           the weekly capacity check
  focus.js              the "do this next" ranking
  goal-progress.js      the per-goal completion rollup
  ics.js                the read-only iCalendar feed
  importance.js         derived importance
  materials.js          dated material references, validation, source-session metadata
  milestones.js         milestone/checklist parse+render, shared by the store and the projection
  notify-win.js         Windows toast channel (powershell.exe WinRT), best-effort, no-op off Windows
  profile.js            `profile.md`: about / goals / creed / scoring / colors
  readiness.js          SMART readiness of a task, derived from its own fields (never stored)
  reminders.js          off-conversation deadline reminders: candidate selection + context/reminders.json state
  resource-open.js      hand an approved resource path to the OS default app
  resource-probe.js     resolve a resource target and classify it for preview
  review.js             the periodic review aggregator
  schedule.js           the `_todo/schedule.md` model
  search.js             full-text search across active and archived tasks
  task-fields.js        field validation: repeat rule, dependency graph, 0–100 score, effort hours, goal tags
  task-schedule.js      a task's `## Schedule` section
  templates.js          built-in task templates
  timetable-csv.js      CSV/TSV timetable parsing
  urgency.js            derived urgency

lib/state/              L3 — ledger state and the command layer
  archive.js            archived records, the recoverable trash, and the restore path
  completion.js         the closure gate, the delivery record, dependency promotion, the repeat spawner
  export.js             the JSON bundle and the timestamped backup file
  ledger-state.js       scaffold the tree, derive the index from the task files, context/now.md
  projection.js         read-only task and material projection for the panel
  snapshot.js           read-only: the injected snapshot, task detail, overview, doctor, the task directory
  task-edit.js          the `todo_update` metadata command — one atomic frontmatter rewrite, field by field
  task-repo.js          task CRUD: add/list/show/status/describe/remove, sections, milestones, resources, progress
  timetable-import.js   plan/apply parsed timetable rows as task time rules

lib/adapters/           L4 — registers surfaces; shapes I/O, computes nothing
  context-reader.js     read-only reader over overview / tasks / task / checkpoint / logs / log
  prompt.js             the injected prompt section: the rules text and the snapshot that follows it
  routes/tasks.js       panel routes: task read / save / create; every handler takes one `rootFor` getter
  routes/records.js     panel routes: complete / restore / drop / archive / export / backup
  routes/profile.js     panel route: read and save `profile.md`
  routes/panel.js       panel routes: projection / init / templates / search / ics (the `/lanes/section` preview lives in index.js)
  tools/tasks-read.js   the 2 read tools (list/show) — what an agent calls before any write
  tools/tasks-write.js  the 8 write tools (add/describe/edit/status/complete/archive/remove/restore)
  tools/context.js      the 6 context tools (context/note/checkpoint/alarm/snapshot/doctor)
  tools/admin.js        the 2 admin tools (init/review)
  tools/profile.js      the todo_profile tool
  tools/schedule.js     the todo_schedule tool
  tools/materials.js    the todo_material tool

bin/lanes-context.mjs   the `lanes-context` executable
test/*.mjs              host-free checks; test/all.mjs runs them all
```

Node `>= 22` (developed on 24). No dependencies and no install step: `package.json` has no
`dependencies`, no `devDependencies`, and no script that fetches anything.

`client.js` has no build step. It is plain ESM shipped by the package and loaded by the host as-is;
keep it loadable without a bundler. A host-side change (`lib/`, `cordis.patch.yml`) needs a DSH
restart, and a `client.js` change needs a page refresh.

## Tests

The tests are host-free. They import the `lib/` modules directly and drive `client.js` against a minimal
React shim, so they run without DSH.

```powershell
npm test                                  # every test/*.mjs, fails on the first non-zero exit
node test/all.mjs                         # same, without npm
node test/smoke.mjs                       # one file
npm run preflight                         # release gate
node bin/lanes-context.mjs --action overview   # read-only CLI smoke
```

A test file exits non-zero on failure and prints nothing on success. `node bin/lanes-context.mjs
--action overview --json` must print a `ready` envelope and exit 0 (also 0 when the ledger is
missing, 1 on an inconsistent ledger, 2 on bad arguments).

Tests must never touch the real global ledger. Point them, or any CLI run, at a scratch ledger
instead:

```powershell
$env:LANES_ROOT = '<tmp-dir>'
```

| File | Covers |
|---|---|
| `smoke.mjs` | prompt-section registration and snapshot rendering, the 13 tool schemas, the full init to add to update to note to checkpoint to doctor to close flow, refusal to close without signoff, and interop with the `lanes-context` CLI when `LANES_CLI` points at it |
| `layering.mjs` | the one-way dependency rule from `docs/architecture.md`, derived from the directory: every module lives in a layer directory (`foundation/` `primitives/` `domain/` `state/` `adapters/`), no upward edge, no import cycle, and `client.js` staying HTTP-only. A file loose in `lib/` fails |
| `single-source.mjs` | the "one rule, one home" guards: the slug pattern, the week-number formula, the tool-name tables, milestone/frontmatter parsing, and the retired facade each appear in exactly one place; no module is a re-export barrel, in either the `export {...} from` form or the `export {...}` form that passes on a name it only imported |
| `client-parity.mjs` | the panel's `weekIndexOf` mirror agrees with `dates.weekNumber` across a 2,500-pair sweep, including leap days, a non-Monday term start and a term that crosses the new year |
| `client-sections.mjs` | `client.js`'s logical layering: the thirteen `§` sections exist once each in order, every top-level declaration sits under one, and no declaration references one from a later section — the panel is one file by choice, not by host limit, so until a chunk split is proven on a real host this is what keeps it layered |
| `client-vocabulary.mjs` | the panel's hand-mirrored vocabularies agree with the host: its task-state order matches `STATES`, its lane letter map matches `laneId`, and its status / lane / kind colour groups match `COLOR_ROLES` |
| `theme-tokens.mjs` | every `var(--dsw-*)` in `client.js` is in the allowlist of tokens the target host defines, a retired token cannot come back, the allowlist cannot keep a token the source stopped using, and no style hardcodes a colour |
| `host-compat.mjs` | one `client.js` across two host generations: the Source button opens through `uiWorkspace.openSession` on 0.3, falls back to `sessions.open` on 0.2, and is disabled with an explanatory title when neither exists |
| `meta-fields.mjs` | the writable metadata vocabulary: `WRITABLE_META` is derived from `META_ORDER` (never hand-listed), excludes the keys that have their own command, and every key on it round-trips through `cmdEdit` |
| `tool-names.mjs` | the tool registry: the registered order matches `TOOL_ORDER`, every name in `WRITE_TOOLS` / `STATUS_TOOLS` is a real tool, the count plus every name agrees with `docs/tools.md`, and the total stated in `AGENTS.md` agrees with what is registered |
| `dead-code.mjs` | nothing left unreachable: every import is used by the code after it, and every named export is reachable from outside its own module — no barrel re-exports, no orphaned helpers; the scan self-tests by planting one violation of each kind |
| `dependencies.mjs` | `depends_on`: promoted only by a real completion; `review` does not unblock |
| `edit.mjs` | `todo_edit`: deadline, lane, judge, files, priority override, and the derived priority ladder |
| `materials.mjs` | dated materials: ledger-relative targets, no traversal, removal leaves the target |
| `task-parent.mjs` | `parent` is membership, not a dependency: the link round-trips and clears through `cmdEdit`, an unknown parent and a self-parent are refused, and a timetable occurrence carries its origin task slug |
| `schedule.mjs` | weekly and one-off entries round-trip; summary keys absent for a one-off |
| `task-schedule.mjs` | the `## Schedule` body model: weekly, even-week and dated rules parse, `renderRules` → `rulesOf` round-trips, the Chinese heading is the same section, a task with no section has no rules, and a malformed line is ignored rather than invented |
| `schedule-rules.mjs` | a task's `## Schedule` rules through `cmdAdd` / `cmdEdit`: written and read back, an edit replaces the whole list, an empty array or null clears the section, and a malformed line is refused rather than dropped |
| `derived-schedule.mjs` | task time rules are the timetable's source: `entriesFromTasks` derives one entry per rule (a task with no `kind` renders as a block), `schedule.md` is only a cache, a legacy line mirroring a task rule does not double the event, and `rebuildSchedule` keeps `termStart` while preserving a legacy block whose task carries no rules |
| `timetable-csv.mjs` | timetable import parsing: a Chinese TSV header and a comma CSV whose quoted field contains a comma, header aliases and a one-off dated row, a row with no day reported as an error carrying its row number, and strict day / time / date normalisation |
| `timetable-import.mjs` | timetable import planning and applying: rows attach to an existing task of the same title or create a `course-NN` task, a repeated row is skipped, a re-run is a no-op, and an unpadded time dedupes against the canonical rule |
| `holidays.mjs` | the public-holiday table: rest days cancel recurring classes, make-up workdays keep them |
| `readiness.mjs` | SMART readiness derived from the task and never stored: the five criteria and their `missing` list, goal-table relevance vs the lane fallback, the explore lane's time-bound exemption, a blank scaffold not counting as specific or measurable, and a non-object input still returning a total |
| `accept.mjs` | accepting from the panel is the only path that archives without a quoted signoff |
| `projection.mjs` | panel projection: an absent ledger is reported, task files are the source of truth, and a stale index never breaks the view |
| `bridge.mjs` | panel routes read the ledger root, not a session working directory |
| `bridge-golden.mjs` | the panel routes' golden behaviour: every `*Body` and `create*Handler()` driven against real `http` request/response objects and compared to `test/bridge-golden.json` — status codes, body keys, a wrong method answering differently from the right one, and an unbound root reporting rather than throwing; regenerated only with `--update` |
| `client-log.mjs` | the client crash log: a posted message / stack / url is appended to `context/client-log.ndjson`, and an unbound root answers `unbound` instead of writing |
| `e2e.mjs` | the whole plugin mounted as the host mounts it: 13 tools plus 16 routes, then init → add → update → note → the closure gate refusing a sign-off-free close → list → snapshot, and projection / search / section / ics / backup driven over real `http` request and response objects |
| `route.mjs` | the `/lanes/*` handlers over real `http` request and response objects |
| `calendar.mjs` | headless calendar render: month grid, lunar date, lane-coloured deadline dots |
| `week.mjs` | the timetable week grid: seven columns, the adaptive hour axis, minute-accurate block geometry, the all-day strip, and week-number parity filtering |
| `matrix.mjs` | the Eisenhower matrix: float placement, the configurable quadrant split, four distinct colours, and the read-only dot detail |
| `urgency.mjs` | the focus-hour curve, the `aiDoable: false` penalty, missing inputs, and the effort estimates round-tripping through `todo_add` and `todo_update` |
| `focus.mjs` | the focus ranking: value-per-effort order, closed/hidden exclusion, manual-score fallback, deadline tie-break and empty inputs |
| `goal-progress.mjs` | per-goal completion rollup: review/archived count as done, unlinked goals read 0% not NaN, weight carried through |
| `capacity.mjs` | the weekly capacity check: available vs due effort, overload/overBy, per-day split, undated and closed tasks excluded |
| `profile.mjs` | `profile.md` round-trip and validation; derived importance is time-invariant and falls back to the lane without a table |
| `tabs.mjs` | the three views and range selection, through a React shim that re-renders on `setState` |
| `task.mjs` | task detail read/write: frontmatter, body sections, milestones and resources |
| `editor.mjs` | the task board, the timeline mode, and the editor's load/save/create round-trip |
| `panel-primitives.mjs` | the panel's four shared primitives — `Segmented`, `Chip`, `ViewHeader`, `TaskActions` — rendered through the real panel: one rail surface per choice group, a chip carrying its count, one header frame per full-page view, and every task state's legal next moves derived from one table (with `accept` routed to the closure path rather than the state mover) |
| `keyboard.mjs` | the grid's WAI-ARIA keyboard model, month picker, overflow marker and relative day label |
| `floating-panel.mjs` | the floating window: restore, drag and resize bounds, status groups |
| `home.mjs` | ledger root resolution, including the pre-rename directory and environment variable; and which directory is the ledger when both `_todo/` and `todo/` exist — one holding a `tasks.md` wins over an empty one |
| `dates.mjs` | the pure date layer: deadline parse/reject, the priority ladder, wall-clock local stamps, and a DST-proof `weekNumber` |
| `panel-ux.mjs` | the first-run create-ledger button (absent state → `/lanes/init`) and the board/matrix search + status filter wiring |
| `export.mjs` | history list/read, the JSON export bundle, the timestamped backup file, and the recoverable soft-drop path |
| `ics.mjs` | the iCalendar feed: all-day vs timed deadline VEVENTs, timetable occurrence expansion, TEXT escaping and 75-octet line folding |
| `restore.mjs` | single-level undo: a completed archive restores to review, a drop to todo, the delivery record stripped, explicit state honoured, and conflicting live slugs rejected |
| `search.mjs` | full-text search: title/slug outranks body, case-insensitive, scope narrows active vs archived, snippets carry the match, empty query and limits |
| `templates.mjs` | task templates: localised catalogue, unknown id ignored, create applies goal/subtasks/acceptance, explicit sections override the template |
| `reminders.mjs` | off-conversation reminders: in-window/overdue candidate selection, once-a-day announce state, pruning, and the Windows toast script escaping |
| `regressions.mjs` | the audit fixes: frontmatter JSON escaping, slug traversal, tool forwarding of effort/goals, schedule list with no window, newline descriptions, the blank closure gate, resources round-trip, depends_on auto-block, and the array/slug/doctor/idempotency fixes |
| `resources-paths.mjs` | resources are pointers: relative + absolute file/folder paths, dedupe, no copied content |
| `resource-probe.mjs` | resource probe / preview / open: path resolution, extension → preview kind, missing path reported, open approved only for a registered existing target |
| `repeat.mjs` | repeating tasks: `addRepeat` date math with month-end clamp, the `repeat` rule through `todo_add` / `todo_update`, and the next instance spawned on completion (never on a drop or a non-repeat task) |
| `handoff.mjs` | the handoff contract: `review_request` writes the review section and clears the snapshot's missing-request flag, the projection carries it, panel writes leave `panel:` log entries the snapshot reports as owner actions, and another session's task is marked |
| `alarm.mjs` | deadline-alarm acknowledgement: one slug leaves the board, `all` silences the window, an expired ack alarms again, and a bad slug is refused |
| `trash.mjs` | `todo_remove` moves to `trash/` with the reason, the ledger stays doctor-clean, `todo_restore` brings a removed entry back, and the panel's archive body carries the trash list |
| `accounting.mjs` | the write-class warning only fires while a task is `doing`, and names it |
| `review.mjs` | the periodic review aggregator: window bounds, completed/dropped/created counts, created de-dup from the log, overdue/dueSoon/stalled selection, per-day/per-lane/per-goal splits, and empty inputs staying total |

## Release

```powershell
npm run preflight
```

Checks that the version is semver, that `CHANGELOG.md` has a dated entry for exactly that version,
that every path in `files` exists, that the metadata npm consumers rely on is present, that no
machine-absolute path or personal name leaks into a published file, that README images are absolute
URLs, that the version is not already on npm, that the tag points at HEAD, and that the working tree
is clean.

`npm publish` runs `prepublishOnly` (`npm test && npm run preflight`), so any of those failures blocks
the release instead of shipping.

## Trying the real host

Install the bundle into a profile and restart DSH:

```powershell
plugin_manager install_bundle --target "<repo-root>"
```

A profile that mounts this checkout through a directory junction (`node_modules/dsh-lanes` pointing
at the repo) runs the working tree directly. Without that junction, an installed copy is what runs,
and edits here change nothing until the bundle is reinstalled.

The live ledger is the global one at `$DSH_HOME/lanes`. Do not develop against it; one bad write
follows you into every session.

## Keeping up with DSH releases

The bundle declares its host range in `package.json` under `engines.dsh`. DSH reads it with
`semver.satisfies(runtime, range, { includePrerelease: true })` and **refuses to load the plugin at
all** when it does not match: no tools, no prompt section, no `/lanes/*` routes, and the panel row
reports `incompatible-version`. A prerelease host such as `0.3.0-rc.1` therefore needs an upper bound
that does not sit on `0.3.0-0` — `<0.3.0-0` rejects its own release candidate, `<0.4.0-0` accepts the
`0.2.x` and `0.3.x` generations while still rejecting `0.4.0-rc.0`.

The lower bound is `>=0.2.3-0`, and it is a security boundary rather than a compatibility guess. This
plugin registers nineteen `/lanes/*` routes that write to the ledger, so the host must be one that
admits a request before dispatching it. `@deepseek-ai/dsh-host-webserver` gained that step in
`0.2.3-alpha.1`: `authPolicy(auth) { return typeof auth === 'function' ? auth(request) : auth ??
'required' }`, fed by the `webserver/authorize` listener that applies the Host/Origin/`sec-fetch-site`
fence. On `0.1.7-rc.2` and `0.2.2-rc.5` the string `auth` does not appear in `lib/index.js` at all and
no such listener exists, so a route registered there answers any page that can reach the loopback
port — DNS rebinding included. Those versions are refused. Every route also spells out
`auth: 'required'` instead of relying on the default, so the policy is visible in this repository's own
source; `test/route.mjs` and `test/e2e.mjs` fail if a route is registered without it.

Widening the range is only honest if the code still works there. These are the host surfaces this
plugin touches, and what moved between `0.2` and `0.3`. The first five are code-level: something this
repository's source names changed shape. The sixth is not — the package itself disappears from the
registry, so the break is in the profile's own `package.json` and no diff of this repository shows it:

| Surface | Shape | 0.3 change |
|---|---|---|
| `engines.dsh` | a semver range checked with prereleases included | raising the upper bound is the only way in |
| Route admission | `webServer.register({ kind, path, auth, handler })` | `auth` and the `webserver/authorize` fence arrive in `0.2.3-alpha.1`; below that the field does not exist |
| Session deep link | `uiWorkspace.openSession(id)` | `sessions.open(id)` no longer exists; both are probed at runtime, `uiWorkspace` wins |
| Theme tokens | `--dsw-alias-*` | `state-warning-primary` → `state-warn-primary`, `alias-font-mono` → `font-markdown-code-font-family`, `label-quaternary` (never defined) → `label-caption` |
| Sidebar tab | `sidebarRightTabs.register({ id, kind, title, guide })` | the tab strip is text-only in every published version (`titlesFor` → `fallback: tab.title`), and no version reads an `icon` off the tab definition; the guide entry is the one place a glyph is read, as `entry.icon ?? CubeGlyph` — a **component the host renders**. `keepMounted: true` arrived in `0.1.7` and is what preserves panel state across tab switches |
| Slots | `ctx.slots.register` / `ctx.slots.inject` | `sidebar.right.pane.tab` (keyed by `kind`) and `settings.section` unchanged |
| Package availability | a bundle listed in a profile | **the sixth kind of break, and the one with no code smell**: `0.3.0-rc.2` retires `@deepseek-ai/dsh-cua-bundle` (Computer use becomes the built-in `ui-cua.enabled` setting) and never publishes that package again. The profile's `bundles` entry survives and resolves to nothing. Nothing in this repository's source can break — the fix is in the profile's `package.json`, so reach for `--profile` before reaching for a diff. |

Because the bundle is mounted as a link or a working-tree junction in development, a fix does not wait
for a release: change `package.json`, restart DSH, and confirm the row in `plugin_manager` no longer
carries `error.incompatible`. Before raising the range, run the three checks that catch a real break
instead of a nominal one:

1. `npm test` — `test/theme-tokens.mjs` fails on a renamed or never-defined token and on a hardcoded
   colour, and `test/host-compat.mjs` fails when either session-navigation path stops working. Both
   are host-free, so they run on a clean clone without DSH installed.
2. `node bin/lanes-context.mjs --action overview --json` — the host-side half still loads.
3. `curl http://127.0.0.1:<port>/lanes/projection` — a `404` means the plugin is not mounted at all,
   which is what an unsatisfied `engines.dsh` looks like from the browser.

### The host doctor

Those three checks answer "does the plugin still work"; none of them answers "does *this* DSH still
offer what the plugin asks for". That is what `scripts/host-doctor.mjs` is for. It reads the installed
`app.asar`, takes the host version from its `package.json`, and reports:

```powershell
node scripts/host-doctor.mjs            # human-readable, exit 0 when it fits
node scripts/host-doctor.mjs --json     # machine-readable
node scripts/host-doctor.mjs --app "<install>/resources/app.asar"   # or $DSH_APP_PATH
```

- **`engines.dsh` against the real host version**, using the same prerelease-inclusive comparison DSH
  performs. This is the check that would have caught the `0.3.0-rc.1` break before the panel went
  blank.
- **every service `lib/index.js` injects** (`tools`, `systemPrompt`, `webServer`, `sessions`,
  `workingDirectory`) — a service the host stopped providing is a mount-time failure, not a runtime one.
- **every theme token `client.js` uses**, against the tokens the host actually *defines*. An undefined
  custom property does not throw; it resolves to nothing, which is how three dimmed colours went
  quietly wrong. The host's own stylesheet references eleven tokens it never defines — so a token that
  appears in the host's source is not evidence that the host defines it.
- **a session-navigation path** (`uiWorkspace.openSession` on 0.3+, `sessions.open` on older hosts).

It needs no dependency and no network, and it is not part of `npm test` because it describes one
machine rather than the repository. The part that is machine-independent — the version comparison —
is tested: `test/host-doctor.mjs` pins the prerelease ordering, the declared range on both sides of
every supported minor, and the failure path. `scripts/preflight.mjs` applies the same comparison to
`engines.dsh` itself, so a stale upper bound cannot ship.

### The profile sweep

The doctor above answers "does *this* plugin fit the host". `--profile` asks the same question of
**every plugin in a profile**, which is the question that actually comes up after an upgrade:

```powershell
node scripts/host-doctor.mjs --profile                # the desktop profile
node scripts/host-doctor.mjs --profile <dir> --json   # any profile, machine-readable
```

It resolves each package where this profile loads it — a dependency from the profile's
`node_modules`, a host bundle from inside the installed `app.asar` — and applies the host's own rule
from `dsh-app-boot`'s `unmetRequirements`: an own `engines.dsh` **decides alone** and
`peerDependencies` are not consulted; only without one does every `@deepseek-ai/dsh` /
`@deepseek-ai/dsh-*` peer have to match, with `workspace:^`-style values meaning the runtime itself.

That precedence is why a sweep written against `engines.dsh` alone is wrong in a way that looks
right: `dsh-notify-me` declares no `engines.dsh` and confines its mismatch to a
`@deepseek-ai/dsh-client-locale` peer, so `0.3.0-rc.1` refuses it while a naive check passes it.
Both directions are pinned in `test/host-doctor.mjs`.

The output separates the two kinds of refusal, because they cost different things:

- **a refused bundle** is a feature that is not there. It is listed in `dsh.profile.bundles`, it
  carries `enabled: true`, and it never mounts.
- **a refused non-bundle** is resolved but never composed. It can stay refused for months with
  nothing missing, and is reported so nobody mistakes it for the first case.

A listed bundle with no package at all is a third state, `missing` — the shape a retired bundle
leaves behind, and what `@deepseek-ai/dsh-cua-bundle` becomes once a host stops publishing it.

## Upgrading from `dsh-rails`

Releases up to `0.5.1` shipped as `dsh-rails` and kept the ledger in `$DSH_HOME/rails`. Nothing is
moved on upgrade:

- An existing `$DSH_HOME/rails` ledger is found and used, and no empty `lanes` directory is created
  beside it.
- `$RAILS_ROOT` is honoured alongside `$LANES_ROOT`.
- `/rails/*` routes became `/lanes/*`.
- A floating-panel position saved under the old storage key is restored once, then rewritten under
  the new one.

To relocate the ledger, stop DSH, rename the directory, and start again, or point `root` at the new
location.
