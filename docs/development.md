# Development

## Repository layout

```
package.json            bundle declaration: dsh.bundle.patch, dsh.client.inject, bin, engines
cordis.patch.yml        one insert: lanes -> ./lib/index.js (root optional, defaults to the global ledger)
client.js               browser half: sidebar tab, floating window, three views, settings page (plain ESM)
lib/index.js            plugin entry: prompt section, 19 todo_* tools, /lanes routes, turn-stopping log
lib/home.js             dshHome() + globalRoot()
lib/store.js            ledger read/write: queue, index, task detail, archive, context, snapshot
lib/format.js           the EN/ZH template table and alias map, the single source of section headings
lib/dates.js            pure date math: localDay/localStamp, deadline parse, priority ladder, DST-proof weekNumber
lib/frontmatter.js      task-header parse/render, the only place the frontmatter shape and JSON escaping live
lib/milestones.js       milestone/checklist parse+render, shared by the store and the projection
lib/reminders.js        off-conversation deadline reminders: candidate selection + context/reminders.json state
lib/notify-win.js       Windows toast channel (powershell.exe WinRT), best-effort, no-op off Windows
lib/materials.js        dated material references, validation, source-session metadata
lib/schedule.js         the `_todo/schedule.md` model
lib/holidays.js         Chinese public-holiday table
lib/defaults.js         every shipped default: behaviour, scoring, colour roles, priority ladder, lane cap, text budgets
lib/urgency.js          derived urgency
lib/profile.js          `profile.md`: about / goals / creed / scoring / colors
lib/importance.js       derived importance
lib/projection.js       read-only task and material projection for the panel
lib/bridge.js           the panel routes (projection / complete / profile / task / task-create / init / archive / task-drop / export / backup); the `/lanes/section` preview lives in index.js
lib/context-contract.js envelope constants shared by the tool and the CLI
lib/context-reader.js   read-only reader over overview / tasks / task / checkpoint / logs / log
bin/lanes-context.mjs   the `lanes-context` executable
test/*.mjs              host-free checks; test/all.mjs runs them all
```

Node `>= 22` (developed on 24). No dependencies and no install step: `package.json` has no
`dependencies`, no `devDependencies`, and no script that fetches anything.

`client.js` has no build step. It is plain ESM shipped by the package and loaded by the host as-is;
keep it loadable without a bundler. A host-side change (`lib/`, `cordis.patch.yml`) needs a DSH
restart, and a `client.js` change needs a page refresh.

## Tests

The tests are host-free. They import `lib/*.js` directly and drive `client.js` against a minimal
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
| `smoke.mjs` | prompt-section registration and snapshot rendering, the 19 tool schemas, the full init to add to status to note to checkpoint to doctor to complete/archive flow, refusal to close without signoff, and interop with the `lanes-context` CLI when `LANES_CLI` points at it |
| `dependencies.mjs` | `depends_on`: promoted only by a real completion; `review` does not unblock |
| `edit.mjs` | `todo_edit`: deadline, lane, judge, files, priority override, and the derived priority ladder |
| `materials.mjs` | dated materials: ledger-relative targets, no traversal, removal leaves the target |
| `schedule.mjs` | weekly and one-off entries round-trip; summary keys absent for a one-off |
| `holidays.mjs` | the public-holiday table: rest days cancel recurring classes, make-up workdays keep them |
| `accept.mjs` | accepting from the panel is the only path that archives without a quoted signoff |
| `projection.mjs` | panel projection: an absent ledger is reported, task files are the source of truth, and a stale index never breaks the view |
| `bridge.mjs` | panel routes read the ledger root, not a session working directory |
| `route.mjs` | the `/lanes/*` handlers over real `http` request and response objects |
| `calendar.mjs` | headless calendar render: month grid, lunar date, lane-coloured deadline dots |
| `week.mjs` | the timetable week grid: seven columns, the adaptive hour axis, minute-accurate block geometry, the all-day strip, and week-number parity filtering |
| `matrix.mjs` | the Eisenhower matrix: float placement, the configurable quadrant split, four distinct colours, and the read-only dot detail |
| `urgency.mjs` | the focus-hour curve, the `aiDoable: false` penalty, missing inputs, and the effort estimates round-tripping through `todo_add` and `todo_edit` |
| `profile.mjs` | `profile.md` round-trip and validation; derived importance is time-invariant and falls back to the lane without a table |
| `tabs.mjs` | the three views and range selection, through a React shim that re-renders on `setState` |
| `task.mjs` | task detail read/write: frontmatter, body sections, milestones and resources |
| `editor.mjs` | the task board, the timeline mode, and the editor's load/save/create round-trip |
| `keyboard.mjs` | the grid's WAI-ARIA keyboard model, month picker, overflow marker and relative day label |
| `floating-panel.mjs` | the floating window: restore, drag and resize bounds, status groups |
| `home.mjs` | ledger root resolution, including the pre-rename directory and environment variable |
| `dates.mjs` | the pure date layer: deadline parse/reject, the priority ladder, wall-clock local stamps, and a DST-proof `weekNumber` |
| `panel-ux.mjs` | the first-run create-ledger button (absent state → `/lanes/init`) and the board/matrix search + status filter wiring |
| `export.mjs` | history list/read, the JSON export bundle, the timestamped backup file, and the recoverable soft-drop path |
| `reminders.mjs` | off-conversation reminders: in-window/overdue candidate selection, once-a-day announce state, pruning, and the Windows toast script escaping |
| `regressions.mjs` | the audit fixes: frontmatter JSON escaping, slug traversal, tool forwarding of effort/goals, schedule list with no window, newline descriptions, the blank closure gate, resources round-trip, depends_on auto-block, and the array/slug/doctor/idempotency fixes |
| `repeat.mjs` | repeating tasks: `addRepeat` date math with month-end clamp, the `repeat` rule through `todo_add` / `todo_edit`, and the next instance spawned on completion (never on a drop or a non-repeat task) |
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
