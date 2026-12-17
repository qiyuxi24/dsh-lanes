# dsh-lanes/AGENTS.md

Self-contained plugin repository that turns a todo ledger into a host-level capability: an always-on
prompt section + native tools + `context/` retention, plus a browser panel in the DSH sidebar. This
directory references nothing above it: no workspace, no parent config, no build pipeline.

## Ownership

In scope: the prompt-section rules and snapshot injection, the `todo_*` tools, the read-only context
CLI (`lanes-context`), the ledger file format, dated material references, the schedule layer, the
profile and its panel settings surface, the panel routes, `client.js` (sidebar tab + floating
window), and the turn-end auto-log.

Out of scope: any external ledger tooling. The ledger is plain Markdown, so a format change must be
verified for external interoperability. The bundled `lanes-context` CLI only reads the ledger this
plugin writes.

## Development environment

- **Node >= 22** (`engines.node`); developed and tested on Node 24. Nothing else is required.
- **No dependencies and no install step.** `package.json` has no `dependencies`, `devDependencies` or
  `scripts` that fetch anything; `node_modules/` is not needed to run tests, the CLI or the plugin.
  Do not add a runtime dependency without a reason the README can state.
- **No build step for `client.js`.** It is plain ESM shipped by the package and loaded by the host
  as-is; keep it loadable without a bundler. Package-local chunks (`client.<name>.js` beside the entry,
  declared as `register({ chunk, deps })`) also need no build step, so splitting is permitted once one
  such split has been verified on a real host; see the `client.js` red line. A host-side change (`lib/`,
  `cordis.patch.yml`) needs a DSH restart; a `client.js` change needs a page refresh.
- **Tests are host-free.** They import the `lib/` modules directly and drive `client.js` against a minimal
  React shim, so they run without DSH. They must never touch the real global ledger: `smoke.mjs` points
  `$LANES_ROOT` at a throwaway fixture before applying the plugin, and `test/all.mjs` sets
  `LANES_REMINDERS=off` so no test fires a real Windows toast.

```powershell
npm test                                  # runs every test/*.mjs, fails on the first non-zero exit
node test/all.mjs                         # same thing without npm
node test/smoke.mjs                       # one file
npm run preflight                         # release gate; prepublishOnly runs test + preflight
node bin/lanes-context.mjs --action overview   # read-only CLI smoke: prints a `ready` envelope, exits 0
```

`scripts/host-doctor.mjs` is not a test: it describes the DSH installed on this machine, so it is not
part of `npm test`. It checks `engines.dsh` against the real host version using the same
prerelease-inclusive comparison the host uses, every service `lib/index.js` injects, every theme token
`client.js` uses (against the tokens the host actually *defines*, not the ones it merely references),
and a session-navigation path. Run it first whenever the panel or the tools vanish after an upgrade:

```powershell
node scripts/host-doctor.mjs            # exit 0 when this plugin fits the installed host
node scripts/host-doctor.mjs --json     # machine-readable
```

The same script also sweeps a whole profile, which is the question that comes up after a host
upgrade rather than during development: a refused plugin is **silent**, because `plugin_manager`
keeps the saved `enabled: true` beside an `error` nothing on screen surfaces.

```powershell
node scripts/host-doctor.mjs --profile                # the desktop profile
node scripts/host-doctor.mjs --profile <dir> --json   # any profile
```

It applies the host's own rule from `dsh-app-boot` (`engines.dsh` decides alone; only without one do
the `@deepseek-ai/dsh*` peers decide), and separates a refused **bundle** — a feature that is not
there — from a refused dependency that is never composed anyway, and from a listed bundle whose
package no longer exists.

Point any test or CLI run at a scratch ledger instead of the real one:

```powershell
$env:LANES_ROOT = '<tmp-dir>'             # globalRoot() prefers it over $DSH_HOME/lanes
```

To try the real host behaviour, install the bundle into a profile and restart DSH
(`plugin_manager install_bundle --target "<repo-root>"`, or copy the directory under the profile's
`node_modules/` and add the row from `cordis.patch.yml`). The live ledger is the global one at
`$DSH_HOME/lanes`; do not develop against it — one bad write follows you into every session.

A profile that mounts this checkout through a directory junction (`node_modules/dsh-lanes` pointing at
the repo) runs the working tree directly: restart DSH after changing `lib/`, refresh the page after
changing `client.js`. Without that junction an installed copy is what runs, and edits here change
nothing until the bundle is reinstalled.

## Layout

The layer is the directory. `test/layering.mjs` derives each module's layer from where it sits, so
adding a file to the right directory *is* the declaration — there is no table to keep in sync, and a
file loose in `lib/` is refused outright.

```
package.json            bundle declaration: dsh.bundle.patch, dsh.client.inject, bin, engines
cordis.patch.yml        one insert: lanes -> ./lib/index.js (root optional, defaults to the global ledger)
client.js               browser half: thirteen `§` sections (constants · palette · i18n · http · styles · floating · state · ledger · calendar-math · views-primitives · views · shell · register), plain ESM, no build — `test/client-sections.mjs` enforces the order and the no-forward-reference rule
lib/index.js            L5 composition root: root resolution, route mounting, turn log, the tool registry loop (~310 lines)

lib/foundation/         L0 — pure, depend on nothing inside the plugin
  context-contract.js   envelope contract constants shared by the tool and the CLI
  defaults.js           the one copy of every shipped default and shared vocabulary: behaviour, scoring, priority ladder, lane ids and cap, schedule kinds, projection window, text budgets
  format.js             the EN/ZH template table and alias map — single source of section headings
  holidays.js           Chinese public-holiday table (rest days cancel classes; 调休补班 kept)
  home.js               dshHome() + globalRoot(): $LANES_ROOT, else $DSH_HOME/lanes (a pre-rename $DSH_HOME/rails that still holds a ledger wins, and $RAILS_ROOT is honoured)
  ledger-paths.js       ledger tree shape: layout/findRoot/ledgerDirName (the one rule for which directory is the ledger: one holding tasks.md beats one that merely exists), LEDGER_DIRS, STATES (no content, no write)
  slug.js               what a task slug may be — the one copy of the pattern
  tool-names.js         the canonical tool-name sets and TOOL_ORDER (the order the model reads tools in)

lib/primitives/         L1 — pure transforms over plain data
  accounting.js         tool-call accounting over a session's event stream (snapshot + turn log numbers)
  dates.js              pure date math: localDay/localStamp, deadline parse, priority ladder, DST-proof weekNumber (one copy)
  frontmatter.js        task-header parse/render — the only place the on-disk frontmatter shape and JSON escaping live
  http.js               the panel routes' shared HTTP plumbing (method/query/JSON body/root getter)
  language.js           the scaffold language (`context/language`): ledgerLang/setLedgerLang
  ledger-markdown.js    pure markdown transforms: renderIndex/renderQueue, section replace/remove, parse/renderResources, lastRealLine
  log.js                the append-only context log: parseLog/appendLog/logEntry/logDirectory
  route-state.js        which host surfaces mounted, reported by todo_doctor
  schedule-parse.js     the schedule's pure half: one line's grammar, `parseWhen`/`parseWeeks` (no I/O)
  task-io.js            task-file I/O: readTask/writeTaskAt/activeTasks, the legacy-`files` migration, displayText

lib/domain/             L2 — one concern each, no I/O except its own file
  alarm.js              deadline-alarm acknowledgements (`context/alarm.json`)
  capacity.js           pure weekly capacity check: remaining effort due in the window vs focus hours available
  focus.js              pure "do this next" ranking: derived urgency × importance ÷ remaining effort
  goal-progress.js      pure per-goal completion rollup over the projection's tasks
  ics.js                read-only iCalendar feed: task deadlines + near timetable occurrences as RFC 5545 text
  importance.js         derived importance: goal weight × 0.85 + dependency leverage, time-invariant policy
  materials.js          dated material references, validation, and source-session metadata
  milestones.js         milestone/checklist parse+render, shared by the store and the projection
  notify-win.js         Windows toast channel (powershell.exe WinRT); best-effort, a no-op off Windows
  profile.js            `profile.md`: about / goals / creed / scoring / colors — read, write, validate
  readiness.js          pure SMART readiness: which of S/M/A/R/T a task still lacks, from its own fields only (no storage, no gate)
  reminders.js          off-conversation deadline reminders: pure candidate selection + `context/reminders.json` state
  resource-open.js      hand an approved, existing resource path to the OS default app
  resource-probe.js     resolve a resource target to a path and stat/preview-classify it (no content copy)
  review.js             the periodic review aggregator
  schedule.js           timetable model: derived entries from task rules + legacy cache, occurrence expansion
  search.js             read-only full-text search across active and archived task files
  task-fields.js        field validation: repeat rule, dependency graph, 0–100 score, effort hours, goal tags
  task-schedule.js      a task's optional `## Schedule` section: parse/render time rules (no I/O)
  templates.js          built-in task templates (weekly report / lab report / retro) that pre-fill sections
  timetable-csv.js      CSV/TSV timetable → `{title, kind, line}` rows (zero-dep, no I/O)
  urgency.js            derived urgency: focus hours left vs effortHuman/effortAi, smooth sigmoid, aiDoable

lib/state/              L3 — ledger state and the command layer
  archive.js            archived records, the recoverable trash, and the restore path
  completion.js         the closure gate, the delivery record, dependency promotion, the repeat spawner
  export.js             the JSON bundle and the timestamped backup file
  ledger-state.js       scaffold the tree, derive the index from the task files, context/now.md
  projection.js         read-only task/material projection for the panel
  snapshot.js           read-only: the injected snapshot, task detail, overview, doctor, the task directory
  task-edit.js          the `todo_edit` metadata command — one atomic frontmatter rewrite, field by field
  task-repo.js          task CRUD: add/list/show/status/describe/remove, sections, milestones, resources, progress
  timetable-import.js   plan/apply parsed timetable rows as task time rules (group by title, attach or create)

lib/adapters/           L4 — registers surfaces; shapes I/O, computes nothing
  context-reader.js     read-only reader: dispatch() over overview/tasks/task/checkpoint/logs/log
  prompt.js             the injected prompt section: the rules text and the snapshot that follows it
  routes/tasks.js       panel routes: task read / save / create (one family per module; every handler takes one `rootFor` getter)
  routes/records.js     panel routes: complete / restore / drop / archive / export / backup
  routes/profile.js     panel route: read and save `profile.md`
  routes/panel.js       panel routes: projection / init / templates / search / ics (the `/lanes/section` preview route lives in index.js)
  routes/resources.js   panel routes: resource probe / preview / open (a target must be a registered task resource)
  tools/*.js            the 21 tool definitions, one module per domain: tasks-read / tasks-write / schedule / materials / profile / context / admin

bin/lanes-context.mjs   `lanes-context` executable: flag parsing + text/JSON rendering
README.md / README_zh.md  front page: what it is, install, the three views, configuration (English / Chinese)
docs/tools.md           the 21 tools, the ledger format, the `lanes-context` command line
docs/panel.md           the three views, the task board, the floating window, the host routes
docs/landscape.md       the nearby agent task ledgers, compared by persistence, closure, scoring and time, and the design choices they justify
docs/context.md         the injected snapshot, retention, the dependency model and the state machine
docs/resources-design.md task resources as pointers: two concepts (related conversations / path references), fields retired, validation
docs/development.md     repository layout, the test table, release checks, upgrading from `dsh-rails`
docs/architecture.md    the layer model, the one-way dependency rule, and the staged split roadmap
scripts/preflight.mjs   release gate: version, changelog, metadata, no personal paths, clean tree
scripts/host-doctor.mjs does the installed DSH still fit: host range, injected services, theme tokens, session navigation (reads app.asar; not part of `npm test`)
scripts/migrate-schedule.mjs   migrate legacy schedule.md into task time rules (dry-run default, --apply writes)
scripts/import-timetable.mjs   import a CSV/TSV timetable as task time rules (dry-run default, --apply writes)
screenshots.json        the plugin-detail screenshot manifest (paths under assets/)
LICENSE                 MIT, retaining the upstream dsh-todo-ledger notice
CHANGELOG.md            Keep a Changelog; releases of this plugin only
test/*.mjs              host-free checks; test/all.mjs runs them all
```

The tool list is fixed at 21 (see `lib/foundation/tool-names.js` and `lib/adapters/tools/`); the tool reference in
`docs/tools.md`, the README summary and the prompt section must grow together when a tool is added or
renamed. `test/tool-names.mjs` fails when the registered set, `WRITE_TOOLS` / `STATUS_TOOLS`,
`TOOL_ORDER` and `docs/tools.md` disagree.

## Data layout (written into the ledger root)

The directory name prefers `_todo/`; a repo that already has `todo/` keeps that name. Only one of the
two is recognized.

```
_todo/todo.md            generated queue (rebuilt from tasks/)
_todo/tasks.md           generated index (rebuilt from tasks/)
_todo/tasks/<slug>.md    detail (frontmatter + goal / subtasks / acceptance / progress / blocker / review request / resources)
_todo/archived/          closure and delivery records
_todo/trash/             removed entries, with the reason and stamp, until todo_restore / the panel History brings them back
_todo/schedule.md        derived timetable cache (read-only; rules live on tasks)
_todo/profile.md          about / goals / creed / scoring / colors; the judge for task importance
_todo/materials/YYYY-MM-DD.md  dated file/link references (todo_material)
_todo/AGENTS.md          directory notes generated by todo_init
_todo/context/now.md     current goal (todo_checkpoint)
_todo/context/log.md     append-only log
_todo/context/language   the scaffold language chosen for this ledger (en or zh)
_todo/context/reminders.json  reminder bookkeeping: which task was announced on which day (plugin-owned)
_todo/context/alarm.json      deadline-alarm acknowledgements: slug -> day until which the board stays silent (plugin-owned)
```

## Verification

```powershell
npm test
```

| File | Covers |
|---|---|
| `smoke.mjs` | prompt-section registration and snapshot rendering, the 21 tool schemas, init → add → status → note → checkpoint → doctor → complete/archive, refusal to close without signoff; interop with the `lanes-context` CLI when `LANES_CLI` points at `bin/lanes-context.mjs` |
| `layering.mjs` | the one-way dependency rule, derived from the directory: every module lives in a layer directory (`foundation/` `primitives/` `domain/` `state/` `adapters/`), no edge points upward, no import cycle, and `client.js` never imports `lib/`. A file loose in `lib/` fails, so a new module cannot escape the rule by not being registered |
| `single-source.mjs` | the "one rule, one home" guards: the slug pattern, the week-number formula, the tool-name tables, milestone/frontmatter parsing, and the retired facade each appear in exactly one place; no module is a re-export barrel, in either the `export {...} from` form or the `export {...}` form that passes on a name it only imported |
| `client-parity.mjs` | the panel's `weekIndexOf` mirror agrees with `dates.weekNumber` across a 2,500-pair sweep, including leap days, a non-Monday term start and a term that crosses the new year |
| `client-sections.mjs` | `client.js`'s logical layering: the thirteen `§` sections exist once each in order, every top-level declaration sits under one, and no declaration references one from a later section — the panel is one file by choice, not by host limit, so until a chunk split is proven on a real host this is what keeps it layered |
| `client-vocabulary.mjs` | the panel's hand-mirrored vocabularies agree with the host: its task-state order matches `STATES`, its lane letter map matches `laneId`, its status / lane / kind colour groups match `COLOR_ROLES`, and its `zh` / `en` dictionaries carry identical key sets |
| `theme-tokens.mjs` | every `var(--dsw-*)` in `client.js` is in the allowlist of tokens the target host defines, a retired token cannot come back, the allowlist cannot keep a token the source stopped using, and no style hardcodes a colour |
| `host-compat.mjs` | one `client.js` across two host generations: the Source button opens through `uiWorkspace.openSession` on 0.3, falls back to `sessions.open` on 0.2, and is disabled with an explanatory title when neither exists |
| `meta-fields.mjs` | the writable metadata vocabulary: `WRITABLE_META` is derived from `META_ORDER` (never hand-listed), excludes the keys that have their own command, and every key on it round-trips through `cmdEdit` |
| `tool-names.mjs` | the tool registry: the registered order matches `TOOL_ORDER`, every name in `WRITE_TOOLS` / `STATUS_TOOLS` is real, the subset relationships hold, and the count plus every name agrees with `docs/tools.md` |
| `dead-code.mjs` | nothing is left unreachable: every import is used by the code that follows it, and every named export is reachable from outside its own module — no barrel re-exports, no orphaned helpers (it self-tests by planting one violation of each kind and requiring the scan to catch both) |
| `dependencies.mjs` | `depends_on`: promoted only by a real completion, `review` does not unblock |
| `edit.mjs` | `todo_edit`: deadline / lane / judge / files / priority override, and the derived priority ladder |
| `materials.mjs` | dated materials: ledger-relative targets, no traversal, removal leaves the target |
| `schedule.mjs` | weekly and one-off entries round-trip; summary keys absent (not undefined) for a one-off; a one-off event already held as a task (and vice versa) is refused |
| `task-schedule.mjs` | a task's optional `## Schedule` rules: weekly / even-week / one-off lines parse, render round-trips, the EN and ZH headings both resolve, and a malformed line is ignored rather than invented |
| `derived-schedule.mjs` | the timetable is derived from task rules: `entriesFromTasks` carries the task kind, expansion respects weekdays, a mirrored legacy `schedule.md` line collapses instead of doubling, and `rebuildSchedule` rewrites the cache while keeping `termStart` |
| `schedule-rules.mjs` | time rules through the real write path: `cmdAdd` / `cmdEdit` write and clear the `## Schedule` section, `taskDetail` exposes each rule with its rendered `line`, and a malformed rule is refused |
| `task-parent.mjs` | the optional `parent` membership link: a child task points at an existing parent, unknown and self parents are refused, `null` clears it, and each timetable occurrence carries its origin task slug |
| `timetable-csv.mjs` | CSV/TSV timetable parsing: Chinese/English headers, quoted commas, weekday/date/time normalisation, and a bad row reported instead of aborting |
| `timetable-import.mjs` | planning and applying parsed rows: group by title, attach to an existing task or create a `doing` course, duplicate rows skipped, and a rerun is a no-op |
| `holidays.mjs` | public-holiday table: rest days cancel recurring classes, 调休补班 days keep them, week ranges are labelled |
| `accept.mjs` | accepting from the panel is the only path that archives without a quoted signoff |
| `projection.mjs` | panel projection: absent ledger, and an index/queue disagreement, are reported not guessed |
| `bridge.mjs` | panel routes read the ledger root, not a session working directory |
| `bridge-golden.mjs` | the panel routes' golden behaviour: every `*Body` and `create*Handler()` driven against real `http` request/response objects and compared to `test/bridge-golden.json` — status codes, body keys, a wrong method answering differently from the right one, and an unbound root reporting rather than throwing; regenerated only with `--update` |
| `e2e.mjs` | the whole plugin mounted as the host mounts it: 21 tools plus 19 routes, then init → add → status → note → the closure gate refusing a sign-off-free close → list → snapshot, and projection / search / section / ics / backup driven over real `http` request and response objects |
| `route.mjs` | the `/lanes/*` handlers over real `http` request/response objects |
| `client-log.mjs` | the client crash log: a panel error is appended to `_todo/context/client-log.ndjson`, and an unbound root is refused |
| `calendar.mjs` | headless calendar render: month grid, lunar date, lane-coloured deadline dots; a schedule copy of a same-day task is drawn once |
| `week.mjs` | the timetable week grid: seven day columns, the adaptive hour axis, minute-accurate block geometry, the all-day strip, and week-number parity filtering (`odd:`/`even:` drops out) |
| `matrix.mjs` | the Eisenhower matrix: float urgency/importance placement, the configurable quadrant split (50/50 default), four distinct quadrant colours, and the read-only dot detail |
| `urgency.mjs` | derived urgency: the focus-hour curve (far/near/walled/overdue), the `aiDoable: false` penalty, missing inputs, and the effort estimates round-tripping through `todo_add` / `todo_edit` / projection |
| `readiness.mjs` | SMART readiness: all five met, a bare task missing all, a lane standing in for relevance without a goal table, the explore-lane time-bound exemption, and a legacy single-letter lane reading as its word |
| `profile.mjs` | `profile.md`: about/goals/creed round-trip, validation, goal tags rejected when unknown, the `/lanes/profile` read+save handler; derived importance is time-invariant, takes the highest linked goal, adds dependency leverage, and falls back to the lane without a table |
| `tabs.mjs` | the three views and range selection, through a React shim that re-renders on `setState` |
| `task.mjs` | task detail read/write: frontmatter, body sections, milestones and resources through the store and the bridge |
| `editor.mjs` | the task board, the timeline mode (including parent/child nesting and ruler zoom), and the editor's load/save/create round-trip |
| `panel-primitives.mjs` | the panel's four shared primitives — `Segmented`, `Chip`, `ViewHeader`, `TaskActions` — rendered through the real panel: one rail surface per choice group, a chip carrying its count, one header frame per full-page view, and every task state's legal next moves derived from one table (`accept` included, routed to the closure path rather than the state mover) |
| `keyboard.mjs` | the grid's WAI-ARIA keyboard model, month picker, `+N` overflow and relative day label |
| `floating-panel.mjs` | the floating window: restore, drag/resize bounds, status groups |
| `home.mjs` | ledger root resolution, including the pre-rename directory and environment variable; and which directory is the ledger when both `_todo/` and `todo/` exist — one holding a `tasks.md` wins over an empty one |
| `dates.mjs` | the pure date layer: deadline parse/reject, the priority ladder, wall-clock local stamps, and a DST-proof `weekNumber` |
| `panel-ux.mjs` | the first-run create-ledger button (absent state → `/lanes/init`), the board/matrix search + status filter wiring, and the Ctrl/Cmd+K quick-add dialog (route reuse + the lane/deadline/effort DSL) |
| `export.mjs` | history list/read, the JSON export bundle, the timestamped backup file, and the recoverable soft-drop path |
| `ics.mjs` | the iCalendar feed: all-day vs timed deadline VEVENTs, timetable occurrence expansion, TEXT escaping and 75-octet line folding |
| `focus.mjs` | the focus ranking: value-per-effort order, closed/hidden exclusion, manual-score fallback, deadline tie-break and empty inputs |
| `goal-progress.mjs` | per-goal completion rollup: review/archived count as done, unlinked goals read 0% not NaN, weight carried through |
| `capacity.mjs` | the weekly capacity check: available vs due effort, overload/overBy, per-day split, undated and closed tasks excluded |
| `restore.mjs` | single-level undo: a completed archive restores to review, a drop to todo, the delivery record stripped, explicit state honoured, and conflicting live slugs rejected |
| `search.mjs` | full-text search: title/slug outranks body, case-insensitive, scope narrows active vs archived, snippets carry the match, empty query and limits |
| `templates.mjs` | task templates: localised catalogue, unknown id ignored, create applies goal/subtasks/acceptance, explicit sections override the template |
| `review.mjs` | the periodic review aggregator: window bounds, completed/dropped/created counts, created de-dup from the log, overdue/dueSoon/stalled selection, per-day/per-lane/per-goal splits, and empty inputs staying total |
| `reminders.mjs` | off-conversation reminders: in-window/overdue candidate selection, once-a-day announce state, pruning, and the Windows toast script escaping |
| `regressions.mjs` | the audit fixes: frontmatter JSON escaping, slug traversal, tool forwarding of effort/goals, schedule list with no window, newline descriptions, the blank closure gate, resources round-trip, depends_on auto-block, array-comma, slug and doctor-summary fixes |
| `resources-paths.mjs` | resources are pointers: relative + absolute file/folder paths, dedupe by normalised target, file rows as the only source of meta.files, no copied content |
| `resource-probe.mjs` | resource probe/preview/open: path resolution (relative + absolute), extension → preview kind, missing path reported not thrown, text/image preview, and "open" approved only for a registered, existing target |
| `repeat.mjs` | repeating tasks: `addRepeat` date math (daily/weekly/monthly with month-end clamp), the `repeat` rule round-tripping through `todo_add` / `todo_edit` / projection, the next instance spawned on completion, and no spawn on a non-repeat task or a drop |
| `handoff.mjs` | the handoff contract: `review_request` on `todo_status` writes the review section and clears the snapshot's `[no review request]` flag, the projection carries it, a heading cannot be smuggled in, panel writes leave `panel:` log entries the snapshot reports as owner actions, and a task from another session is marked `[other session]` (or `[bound to a session]` when the host exposes no id) |
| `alarm.mjs` | deadline-alarm acknowledgement: one slug leaves the board and the rest keep alarming, `all` silences the whole window, an expired ack alarms again, the ack is logged, and a missing or traversing slug is refused |
| `trash.mjs` | `todo_remove` moves to `trash/` with the reason instead of deleting, the ledger stays doctor-clean, `todo_restore` brings a removed entry (active or archived) back without the removal note, a live slug blocks a restore, and the panel's archive body carries the trash list |
| `accounting.mjs` | the write-class warning only fires when a task is `doing`: an idle ledger stays quiet at any write count, an in-progress one names the task, and below the threshold nothing is said |
| `ledger-language.mjs` | which scaffold language `todo_init` picks when the caller omits `language`: a `zh-CN` host inherits Chinese, an `en-US` host and a host with no `locale` service fall back to English, an unrecognised or throwing locale does not take `todo_init` down, an existing ledger keeps the language it recorded instead of being flipped, an explicit value still converts it, and the inherited choice is persisted to `context/language` |
| `host-doctor.mjs` | the compatibility comparison against the prerelease rules that broke 0.3: the declared range must admit every supported minor (and its release candidate) and refuse the next generation, `^`/`~` follow npm, and an unparseable range throws instead of passing; and `unmetRequirements` in the host's own precedence — an own `engines.dsh` decides alone with the peers ignored, only the absence of one falls back to the `@deepseek-ai/dsh*` peers, non-DSH peers are ignored, `workspace:*` means the runtime, and a non-string field throws. The host itself is not needed |

A test file exits non-zero on failure and prints nothing on success; `test/all.mjs` runs all of them and
fails the run if any does. Files prefixed `_` are shared helpers, not tests (`_fixture.mjs` owns the
throwaway-ledger helper every fixture-using test shares).
`node bin/lanes-context.mjs --action overview --json` must print a `ready`
envelope and exit 0 (`0` also when the ledger is missing, `1` on an inconsistent ledger, `2` on bad
arguments).

## Red lines

- The ledger markdown is never hand-edited: a task's own file is the source of truth, and the `todo.md`
  / `tasks.md` rows are generated indexes rebuilt from it; every state change goes through `todo_add` /
  `todo_status` / `todo_complete` / `todo_archive` / `todo_remove`, and the panel label goes through
  `todo_describe`.
- Daily material files are owned by `todo_material`; they store references, never copied target content
  or conversation bodies. Local targets stay ledger-relative and cannot traverse outside the
  ledger root. Removing a reference must not delete its target.
- `_todo/schedule.md` is a **derived, read-only cache** rebuilt from the tasks' `## Schedule` rules; a
  task's own file is the source of truth. New time rules go through `todo_add` / `todo_edit` `schedule`;
  `rebuildSchedule` keeps legacy entries no task claims, so an old block is never silently dropped.
  A block is not a task: it has no status and nothing to accept.
- `sourceSession` is optional additive task metadata and an optional material field. Preserve it when
  rendering task frontmatter; old tasks and ledgers without `materials/` remain valid. DSH navigation
  uses only public client services — `uiWorkspace.openSession(id)` on 0.3 and later, `sessions.open(id)`
  where an older host provides it — and degrades to a disabled action when neither exists.
- A closure always carries `evidence` and `signoff`; do not relax it. An agent moves work to `review`
  and stops there — only the owner accepts.
- The global ledger is user data. Tests and experiments must run against `$LANES_ROOT` fixtures, never
  against `$DSH_HOME/lanes`.
- `client.js` ships as-is: no bundler, no transpile step, no CSS framework. Splitting it is allowed —
  the module system takes package-local chunks (`register({ chunk: 'client.x.js', deps: [...] })`,
  required as `require('./client.x.js')`) without any build step — but no chunk split has been proven
  on a real host yet, so verify one end to end before a second file depends on it. Every surface colour
  comes from host theme tokens by default so the panel follows light, dark and custom themes; the one
  exception is a deliberate per-role override in `profile.md`'s `## Colors` (a theme token or a chosen
  hex), which is stored in the ledger, never hardcoded in the source.
- Changing the prompt section or the snapshot format means updating the README and the test in the same
  change.
- No personal information and no machine-absolute paths in the repository; examples use `<repo-root>`.
- Ledger templates ship in English and Chinese; the calling agent chooses one per ledger through the
  `language` parameter, and the plugin writes the chosen form and reads both. The labels of the chosen
  form are canonical for that ledger: adding or renaming one means updating that table in
  `lib/foundation/format.js`, the prompt section, the snapshot, and `test/smoke.mjs` in the same change.

## Language of the tool text and the scaffold

Everything that reaches the model or the user stays English: the prompt section, tool names,
descriptions and parameter docs, tool output, errors, and the snapshot.

The ledger scaffold ships in two written forms, English and Chinese: the task section headings, the
task-detail link label, the archived delivery-record field labels, and the `context/` files.

The calling agent picks one for a ledger through the `language` parameter, the plugin writes that form
from then on, and the ledger remembers it. Omit it and a ledger that has not chosen yet inherits the
host's `locale` service (`zh-CN` → Chinese); a host with no locale service, or an unrecognised one,
falls back to English. The inherited value is persisted to `context/language` like an explicit one, so
a ledger never re-inherits and flips language later. The resolution order is explicit → stored →
host locale → English, and it lives in `lib/adapters/tools/admin.js` (`todo_init`), guarded by
`test/ledger-language.mjs`.

Both written forms are read through the single table in `lib/foundation/format.js`, so a ledger written from either
template — including one created by a version that wrote English only — keeps working.

Content an agent writes inside those sections is free-form and may be in any language; the plugin
neither rewrites it nor requires a particular language.
