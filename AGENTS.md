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
  as-is; keep it loadable without a bundler. A host-side change (`lib/`, `cordis.patch.yml`) needs a
  DSH restart; a `client.js` change needs a page refresh.
- **Tests are host-free.** They import `lib/*.js` directly and drive `client.js` against a minimal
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

```
package.json            bundle declaration: dsh.bundle.patch, dsh.client.inject, bin, engines
cordis.patch.yml        one insert: lanes -> ./lib/index.js (root optional, defaults to the global ledger)
client.js               browser half: sidebar tab, floating window, three views + history + the settings page (plain ESM, no build)
lib/index.js            plugin entry: prompt section, 18 `todo_*` tools, /lanes routes, turn-stopping log
lib/home.js             dshHome() + globalRoot(): $LANES_ROOT, else $DSH_HOME/lanes (a pre-rename $DSH_HOME/rails that still holds a ledger wins, and $RAILS_ROOT is honoured)
lib/store.js            ledger read/write: queue, index, task detail, archive, context, snapshot
lib/format.js           the EN/ZH template table and alias map — single source of section headings
lib/dates.js            pure date math: localDay/localStamp, deadline parse, priority ladder, DST-proof weekNumber (one copy)
lib/frontmatter.js      task-header parse/render — the only place the on-disk frontmatter shape and JSON escaping live
lib/milestones.js       milestone/checklist parse+render, shared by the store and the projection
lib/reminders.js        off-conversation deadline reminders: pure candidate selection + `context/reminders.json` state
lib/notify-win.js       Windows toast channel (powershell.exe WinRT); best-effort, a no-op off Windows
lib/materials.js        dated material references, validation, and source-session metadata
lib/schedule.js         `_todo/schedule.md` model: recurring and one-off timetable entries
lib/holidays.js         Chinese public-holiday table (rest days cancel classes; 调休补班 kept)
lib/defaults.js         the one copy of every shipped default: behaviour, scoring, priority ladder, lane cap, projection window, text budgets
lib/urgency.js          derived urgency: focus hours left vs effortHuman/effortAi, smooth sigmoid, aiDoable
lib/profile.js           `profile.md`: about / goals / creed / scoring — read, write, validate
lib/importance.js       derived importance: goal weight × 0.85 + dependency leverage, time-invariant policy
lib/projection.js       read-only task/material projection for the panel
lib/bridge.js           the panel routes (projection / complete / profile / task / task-create / init / archive / task-drop / export / backup); every handler takes one `rootFor` getter (the `/lanes/section` preview route lives in index.js)
lib/context-contract.js envelope contract constants shared by the tool and the CLI
lib/context-reader.js   read-only reader: dispatch() over overview/tasks/task/checkpoint/logs/log
bin/lanes-context.mjs   `lanes-context` executable: flag parsing + text/JSON rendering
README.md / README_zh.md  front page: what it is, install, the three views, configuration (English / Chinese)
docs/tools.md           the 18 tools, the ledger format, the `lanes-context` command line
docs/panel.md           the three views, the task board, the floating window, the host routes
docs/context.md         the injected snapshot, retention, the dependency model and the state machine
docs/development.md     repository layout, the test table, release checks, upgrading from `dsh-rails`
docs/architecture.md    the layer model, the one-way dependency rule, and the staged split roadmap
scripts/preflight.mjs   release gate: version, changelog, metadata, no personal paths, clean tree
screenshots.json        the plugin-detail screenshot manifest (paths under assets/)
LICENSE                 MIT, retaining the upstream dsh-todo-ledger notice
CHANGELOG.md            Keep a Changelog; releases of this plugin only
test/*.mjs              host-free checks; test/all.mjs runs them all
```

The tool list is fixed at 18 (see `lib/index.js`); the tool reference in `docs/tools.md`, the README
summary and the prompt section must grow together when a tool is added or renamed.

## Data layout (written into the ledger root)

The directory name prefers `_todo/`; a repo that already has `todo/` keeps that name. Only one of the
two is recognized.

```
_todo/todo.md            queue
_todo/tasks.md           index
_todo/tasks/<slug>.md    detail (frontmatter + goal / subtasks / acceptance / progress / blocker / files)
_todo/archived/          closure and delivery records
_todo/schedule.md        timetable entries (course / meeting / exam / event / block); not tasks
_todo/profile.md          about / goals / creed / scoring; the judge for task importance
_todo/materials/YYYY-MM-DD.md  dated file/link references (todo_material)
_todo/AGENTS.md          directory notes generated by todo_init
_todo/context/now.md     current goal (todo_checkpoint)
_todo/context/log.md     append-only log
_todo/context/language   the scaffold language chosen for this ledger (en or zh)
_todo/context/reminders.json  reminder bookkeeping: which task was announced on which day (plugin-owned)
```

## Verification

```powershell
npm test
```

| File | Covers |
|---|---|
| `smoke.mjs` | prompt-section registration and snapshot rendering, the 18 tool schemas, init → add → status → note → checkpoint → doctor → complete/archive, refusal to close without signoff; interop with the `lanes-context` CLI when `LANES_CLI` points at `bin/lanes-context.mjs` |
| `dependencies.mjs` | `depends_on`: promoted only by a real completion, `review` does not unblock |
| `edit.mjs` | `todo_edit`: deadline / lane / judge / files / priority override, and the derived priority ladder |
| `materials.mjs` | dated materials: ledger-relative targets, no traversal, removal leaves the target |
| `schedule.mjs` | weekly and one-off entries round-trip; summary keys absent (not undefined) for a one-off |
| `holidays.mjs` | public-holiday table: rest days cancel recurring classes, 调休补班 days keep them, week ranges are labelled |
| `accept.mjs` | accepting from the panel is the only path that archives without a quoted signoff |
| `projection.mjs` | panel projection: absent ledger, and an index/queue disagreement, are reported not guessed |
| `bridge.mjs` | panel routes read the ledger root, not a session working directory |
| `route.mjs` | the `/lanes/*` handlers over real `http` request/response objects |
| `calendar.mjs` | headless calendar render: month grid, lunar date, lane-coloured deadline dots |
| `week.mjs` | the timetable week grid: seven day columns, the adaptive hour axis, minute-accurate block geometry, the all-day strip, and week-number parity filtering (`odd:`/`even:` drops out) |
| `matrix.mjs` | the Eisenhower matrix: float urgency/importance placement, the configurable quadrant split (50/50 default), four distinct quadrant colours, and the read-only dot detail |
| `urgency.mjs` | derived urgency: the focus-hour curve (far/near/walled/overdue), the `aiDoable: false` penalty, missing inputs, and the effort estimates round-tripping through `todo_add` / `todo_edit` / projection |
| `profile.mjs` | `profile.md`: about/goals/creed round-trip, validation, goal tags rejected when unknown, the `/lanes/profile` read+save handler; derived importance is time-invariant, takes the highest linked goal, adds dependency leverage, and falls back to the lane without a table |
| `tabs.mjs` | the three views and range selection, through a React shim that re-renders on `setState` |
| `task.mjs` | task detail read/write: frontmatter, body sections, milestones and resources through the store and the bridge |
| `editor.mjs` | the task board, the timeline mode, and the editor's load/save/create round-trip |
| `keyboard.mjs` | the grid's WAI-ARIA keyboard model, month picker, `+N` overflow and relative day label |
| `floating-panel.mjs` | the floating window: restore, drag/resize bounds, status groups |
| `home.mjs` | ledger root resolution, including the pre-rename directory and environment variable |
| `dates.mjs` | the pure date layer: deadline parse/reject, the priority ladder, wall-clock local stamps, and a DST-proof `weekNumber` |
| `panel-ux.mjs` | the first-run create-ledger button (absent state → `/lanes/init`) and the board/matrix search + status filter wiring |
| `export.mjs` | history list/read, the JSON export bundle, the timestamped backup file, and the recoverable soft-drop path |
| `reminders.mjs` | off-conversation reminders: in-window/overdue candidate selection, once-a-day announce state, pruning, and the Windows toast script escaping |
| `regressions.mjs` | the audit fixes: frontmatter JSON escaping, slug traversal, tool forwarding of effort/goals, schedule list with no window, newline descriptions, the blank closure gate, resources round-trip, depends_on auto-block, array-comma, slug and doctor-summary fixes |
| `repeat.mjs` | repeating tasks: `addRepeat` date math (daily/weekly/monthly with month-end clamp), the `repeat` rule round-tripping through `todo_add` / `todo_edit` / projection, the next instance spawned on completion, and no spawn on a non-repeat task or a drop |

A test file exits non-zero on failure and prints nothing on success; `test/all.mjs` runs all of them and
fails the run if any does. `node bin/lanes-context.mjs --action overview --json` must print a `ready`
envelope and exit 0 (`0` also when the ledger is missing, `1` on an inconsistent ledger, `2` on bad
arguments).

## Red lines

- The ledger markdown is never hand-edited: the status lines in `todo.md`, the `tasks.md` index, and a
  task file's frontmatter are owned by the tools, every state change goes through `todo_add` /
  `todo_status` / `todo_complete` / `todo_archive` / `todo_remove`, and the panel label goes through
  `todo_describe`, so all three stay in sync.
- Daily material files are owned by `todo_material`; they store references, never copied target content
  or conversation bodies. Local targets stay ledger-relative and cannot traverse outside the
  ledger root. Removing a reference must not delete its target.
- `_todo/schedule.md` is owned by `todo_schedule`. A schedule entry is not a task: it has no status and
  nothing to accept.
- `sourceSession` is optional additive task metadata and an optional material field. Preserve it when
  rendering task frontmatter; old tasks and ledgers without `materials/` remain valid. DSH navigation
  uses only the public `sessions.open(id)` client service and degrades to a disabled action.
- A closure always carries `evidence` and `signoff`; do not relax it. An agent moves work to `review`
  and stops there — only the owner accepts.
- The global ledger is user data. Tests and experiments must run against `$LANES_ROOT` fixtures, never
  against `$DSH_HOME/lanes`.
- `client.js` ships as-is: no bundler, no transpile step, no CSS framework. Every surface colour comes
  from host theme tokens so the panel follows light, dark and custom themes.
- Changing the prompt section or the snapshot format means updating the README and the test in the same
  change.
- No personal information and no machine-absolute paths in the repository; examples use `<repo-root>`.
- Ledger templates ship in English and Chinese; the calling agent chooses one per ledger through the
  `language` parameter, and the plugin writes the chosen form and reads both. The labels of the chosen
  form are canonical for that ledger: adding or renaming one means updating that table in
  `lib/format.js`, the prompt section, the snapshot, and `test/smoke.mjs` in the same change.

## Language of the tool text and the scaffold

Everything that reaches the model or the user stays English: the prompt section, tool names,
descriptions and parameter docs, tool output, errors, and the snapshot.

The ledger scaffold ships in two written forms, English and Chinese: the task section headings, the
task-detail link label, the archived delivery-record field labels, and the `context/` files.

The calling agent picks one for a ledger through the `language` parameter, the plugin writes that form
from then on, and the ledger remembers it; English is the default, so a caller outside a Chinese-speaking
locale gets an English ledger.

Both written forms are read through the single table in `lib/format.js`, so a ledger written from either
template — including one created by a version that wrote English only — keeps working.

Content an agent writes inside those sections is free-form and may be in any language; the plugin
neither rewrites it nor requires a particular language.
