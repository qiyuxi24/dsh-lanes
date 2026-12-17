# Changelog

All notable changes to this project are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

This file lists releases of this plugin only. It is derived from
[dsh-todo-ledger](https://github.com/haruri03/dsh-todo-ledger) (`0.1.0`–`0.4.3`, November 2026); those
upstream releases are not repeated here, and the LICENSE keeps the original MIT notice.

## [0.7.11] - 2026-12-17

### Changed

- **The tool surface dropped from 21 to 13 by folding near-duplicates.** Nine tools became three; no
  capability was removed, only the number of separate calls.

  - `todo_edit` + `todo_describe` + `todo_status` → **`todo_update`** — one mutator for metadata,
    `description`, `state` (+ `review_request`) and the whole `milestones` list.
  - `todo_complete` + `todo_archive` → **`todo_close`** — `outcome: "complete" | "drop"`; a drop still
    requires `reason`, both still require `evidence` and the owner's `signoff`.
  - `todo_list` + `todo_show` + `todo_snapshot` + `todo_doctor` + `todo_review` → **`todo_context`**
    `action` selectors (`list` / `task` / `snapshot` / `doctor` / `review`, alongside the existing
    `overview` / `logs` / `log` / `checkpoint`).

  `todo_add`, `todo_note`, `todo_checkpoint`, `todo_alarm`, `todo_material`, `todo_profile`,
  `todo_schedule`, `todo_remove`, `todo_restore` and `todo_init` are unchanged. `lib/adapters/tools/`
  lost `tasks-read.js`; `tasks-write.js` now holds the whole mutating surface and `context.js` the whole
  read surface. **This is a breaking rename** — an automation that named `todo_status` / `todo_edit` /
  `todo_complete` / `todo_archive` / `todo_describe` must move to the new names. The prompt section, the
  READMEs, `docs/tools.md` and the tests were updated with it, and `npm test` stays 64/64.

## [0.7.10] - 2026-12-17

### Added

- **A new ledger inherits the host's language instead of defaulting to English.** `todo_init` without
  a `language` argument used to write English, which meant a Chinese user got `## Goal` /
  `## Acceptance criteria` baked permanently into every task file — the choice is stored in
  `context/language` and every later write reads it back, so it was not something a refresh could fix.
  The resolution order is now explicit → recorded → the host's `locale` service → English: a `zh-CN`
  host gets a Chinese scaffold, a `zh-CN` tag is normalised by the existing `resolveLang`, and a host
  with no `locale` service (or an unrecognised or throwing one) falls back to English without taking
  `todo_init` down. The inherited value is persisted like an explicit one, so a ledger never
  re-inherits and flips language later, while an explicit `language` still converts an existing ledger.
  Pinned by `test/ledger-language.mjs`.

### Fixed

- **The host range no longer admits servers with no route admission.** `engines.dsh` was
  `>=0.1.0-0 <0.4.0-0`, which claimed `0.1.x` and `0.2.0`–`0.2.2` — versions whose
  `@deepseek-ai/dsh-host-webserver` has no `auth` field and no `webserver/authorize` listener at all.
  On those hosts the nineteen `/lanes/*` routes that write to the ledger were reachable from any page
  that could reach the loopback port, DNS rebinding included. The lower bound is now `>=0.2.3-0`, the
  first release whose server admits a request before dispatching it, and every route spells out
  `auth: 'required'` rather than inheriting the host's `?? 'required'` default — the same policy, now
  visible in this repository's source and pinned by `test/route.mjs` and `test/e2e.mjs`. Found by the
  `awesome-dsh-plugin` reviewer, who appended the disclosure to the catalog entry in
  `9c49115fd7`; removing it is this change's job.
- **Three panel strings were English-only.** `MESSAGES.zh` was missing `weekKind`, `weekEmpty` and
  `dayDetailTitle`, so the week grid's due marker, the empty-week line and the day-detail heading fell
  back to English on a Chinese host. `test/client-vocabulary.mjs` now requires the two dictionaries to
  carry identical key sets, which is the host's own rule for a namespace.

### Changed

- **The timeline opens on an agenda, not on a gantt.** A lane board draws a bar per task, which is
  the right shape for overlapping spans and the wrong one for what a real ledger mostly holds: dates
  are single moments — a deadline, a test, a hand-in — and a track with one node renders as a dot
  floating in an otherwise empty row. The default mode is now **Agenda (议程)**: a date spine grouped
  by week, one row per event, with the day, a lane-coloured mark (filled diamond for a done
  milestone, hollow for a pending one, red flag for a deadline), the title, the kind tags and the
  distance to today. Past rows dim; a week with nothing in it is stated once instead of leaving an
  unexplained gap.
- **A range is not an event, so it no longer takes a row.** A task carrying only timetable blocks and
  no milestone or deadline has no moment to sit on — it is "this course runs all term". Those tracks
  are compressed into an **Ongoing** band under the agenda, one line each, with a progress rail and
  the days remaining. The lane board is unchanged and still one click away as **By task (分任务)**,
  which is what a plan with genuine spans should use.
- `docs/panel.md` describes both readings and why the agenda is the default; the footer legend and
  the toolbar's window / zoom controls are shared by the two modes.

### Fixed

- A new style read `--dsw-alias-state-warning-primary`, which 0.3 renamed to
  `--dsw-alias-state-warn-primary`; the theme-token guard caught it before release.

## [0.7.9] - 2026-12-16

### Fixed

- **Accepting from the panel is a signature the owner actually wrote.** The panel's Accept button
  closed a `review` task in one click, and `completeBody` filled the delivery record in from the clock:
  `evidence: "owner accepted the task from the ledger panel at <stamp>"`, `signoff: "accepted from the
  ledger panel at <stamp>"`. Every archive therefore read like a signed hand-off while being a
  timestamp the plugin wrote for itself — the exact "blind click" the README says the ledger exists to
  prevent, and the one thing `todo_complete` has always refused. `POST /lanes/complete` now requires
  both fields and returns `kind: "unsigned"` when either is missing or whitespace, so no surface can
  archive a task on a generated string. The board asks for the two lines in a form (**what you actually
  checked**, **your sign-off in your own words**) and writes them into the record verbatim; the review
  row's Accept opens that form instead of closing the task. `test/accept.mjs` pins the refusal, the
  verbatim record and the signed POST; `test/panel-primitives.mjs` drives the real panel to prove the
  row's action sends nothing, an empty form is refused in place, and a filled one sends exactly one
  POST carrying the typed text.
- **`scripts/preflight.mjs` reports a check it cannot run instead of crashing.** The tag and
  working-tree checks called `execFileSync('git', …)` unguarded, so on a machine where `git` cannot be
  spawned (a sandbox that refuses child processes, a source tarball with no `.git`) the script threw
  before printing the remaining results and exited on a stack trace rather than a failed check. Every
  git call now goes through one helper and a failure is a `FAIL` line, so the gate always prints every
  result and exits 1.

### Documentation

- The READMEs, `docs/panel.md` and `docs/landscape.md` describe the sign-off form and the route's
  refusal, replacing the claim that the panel click is recorded as both the evidence and the sign-off.

## [0.7.8] - 2026-12-14

### Added

- **`scripts/host-doctor.mjs` — does the installed DSH still offer what this plugin asks for?**
  The `0.3.0-rc.1` break was invisible until the panel went blank, because nothing in the repository
  reported a mismatch the host would only act on at mount time. The doctor reads the installed
  `app.asar` and reports four things: `engines.dsh` against the real host version using the same
  prerelease-inclusive comparison the host performs; every service `lib/index.js` injects; every theme
  token `client.js` uses against the tokens the host actually *defines* (not the ones it merely
  references — an undefined custom property resolves to nothing instead of throwing); and a
  session-navigation path. `--json` for tooling, `--app "<path>/app.asar"` (or `$DSH_APP_PATH`) for a
  checkout of another install. No dependency, no network.
- `test/host-doctor.mjs` pins the machine-independent half (prerelease ordering, the declared range on
  both sides of every supported minor, an unparseable range throwing instead of passing), and
  `scripts/preflight.mjs` applies the same comparison to `engines.dsh`, so a stale upper bound now
  fails the release gate instead of shipping a bundle the host silently refuses.
- **`scripts/host-doctor.mjs --profile` — which plugins does this host refuse?** The doctor above asks
  the question about one plugin; after a host upgrade the question is about the whole profile, and a
  refused plugin is *silent*: `plugin_manager` keeps the saved `enabled: true` and adds an `error`
  nothing on screen draws attention to, so a profile can carry features that stopped existing weeks
  ago with no symptom except their absence. The sweep resolves each declared package where the profile
  loads it (a dependency from `node_modules`, a host bundle from inside `app.asar`) and applies the
  host's own rule from `dsh-app-boot`: **an own `engines.dsh` decides alone and `peerDependencies` are
  not consulted**; only without one does every `@deepseek-ai/dsh` / `@deepseek-ai/dsh-*` peer have to
  match, with `workspace:^`-style values meaning the running runtime itself. It separates a refused
  **bundle** (a feature that is not there) from a refused non-bundle (resolved, never composed, nothing
  missing) and from a listed bundle whose package no longer exists — the shape a retired bundle leaves
  behind. `--profile` with no value reads the desktop profile; `--json` for tooling.

### Fixed

- **The plugin loads on DeepSeek Harness `0.3.x` again.** `engines.dsh` was
  `>=0.1.0-0 <0.3.0-0`, and the host checks that range with `includePrerelease`, so `0.3.0-rc.1`
  failed it and every part of the plugin disappeared: no `todo_*` tools, no prompt section, no
  `/lanes/*` routes, and a `404` in the panel. The upper bound is now `<0.4.0-0`, which keeps
  `0.1.x`, `0.2.x` and `0.3.x` working and still refuses `0.4.0-rc.0`.
- **Three theme tokens that `0.3` renamed.** The review tone moves from
  `--dsw-alias-state-warning-primary` to `--dsw-alias-state-warn-primary`, monospaced text from
  `--dsw-alias-font-mono` to `--dsw-font-markdown-code-font-family`, and the dimmed calendar labels
  from `--dsw-alias-label-quaternary` — never defined by the theme in any release — to
  `--dsw-alias-label-caption`. Without this the review colour, the slug/path/hint monospace and the
  weekend and adjacent-month dimming all fell back to inherited values.
- **The Source button reaches the conversation again.** `0.3` removed `sessions.open(id)`; the
  public way to bring a conversation forward is `uiWorkspace.openSession(id)`. The panel now probes
  `uiWorkspace` first and keeps `sessions.open` as the fallback for older hosts, and the tab declares
  `keepMounted: true` so switching tabs no longer drops the panel's state.
- **`test/ics.mjs` read the real clock.** `icsBody(root)` built the feed from `new Date()`, so the
  fixture's `2026-12-13` timetable slot fell out of the near window the following day and the event
  count drifted from 3 to 2 — a calendar boundary, not a code change. `icsBody` now takes an injectable
  `{ now }` and the test passes its own clock, so the assertion no longer depends on when it runs.

### Changed

- **The sidebar glyph is now where the host actually reads it.** Checked against every published
  `dsh-client-ui-sidebar-right` from `0.1.5-rc.3` through `0.3.0-rc.1`: none of them reads an `icon`
  off the tab *definition*, and the tab strip is text-only (`titlesFor` renders `fallback: tab.title`).
  The one place a glyph is read is the sidebar guide entry — `entry.icon ?? CubeGlyph` — as a
  **component the host renders itself**. So `BookIcon` now accepts the host's `size` and is registered
  on the guide entry; the tab still carries `icon: () => h(BookIcon)` because an unknown field is
  inert and nothing is gained by removing it.
- **`docs/development.md` gains "Keeping up with DSH releases"**, a table of the host surfaces this
  plugin touches, what moved between `0.2` and `0.3`, and the three checks that separate a nominal
  range bump from a real one.
- **`client.js` is described as one file by choice, not by host limit.** Five places claimed the panel
  "cannot be split into files". That is false: `__ModuleLoader__` accepts package-local chunks
  (`register({ chunk, deps })`, required as `require('./client.x.js')`) and both `0.2` and `0.3`
  carry the machinery (`CLIENT_CHUNK_FILE`, `chunkUrl`, `chunkFilesOf`). No plugin on this machine has
  exercised it yet, which is the actual reason the split has not happened. `AGENTS.md`, the layout
  note, the `client.js` red line, `test/client-sections.mjs`, `docs/architecture.md` and
  `docs/development.md` now say that, today's file is one file by choice, and a split must be verified
  end to end on a real host before a second file depends on it.
- **`test/layering.mjs` had `milestones.js` in the wrong block.** It is declared L2 but was written
  under the L1 comment, so the file read as if a domain module sat among the primitives. Moved to the
  L2 group; its layer number is unchanged because it only imports `format.js` (L0) and `dates.js` (L1).

### Changed — the internal layout

- **`lib/` is split into layer directories, and the layer is now the directory.** All 63 modules that
  sat flat in `lib/` moved into `foundation/` (L0), `primitives/` (L1), `domain/` (L2), `state/` (L3)
  and `adapters/` (L4); `lib/index.js` stays alone at the root as the L5 composition root, because
  `cordis.patch.yml` and `package.json`'s `main`/`exports` name it. This is a pure relocation for
  anything outside the plugin: the tool list, the tool order, the prompt section, every `/lanes/*`
  route, the ledger format and the panel's HTTP contract are unchanged.
- **`test/layering.mjs` no longer keeps a per-module table.** It derived a module's layer from a
  hand-maintained 64-entry map, which meant the rule lived in the test while the layout said nothing.
  It now derives the layer from the directory a module sits in, so adding a file to the right
  directory *is* the declaration — and a file loose in `lib/` fails the run instead of escaping the
  rule by not being registered. The count and edge total are printed: 64 modules, 264 edges.
- **`test/single-source.mjs` matches on a path's last segment.** Its checks keyed on bare file names
  (`slug.js`, `dates.js`, `tool-names.js`), which a directory move would silently break. They now
  compare `name.split('/').pop()`, so they hold wherever a module lives. Two of those checks —
  the retired facade and the pure-module list — also stopped requiring a module to be at the root.

### Fixed — a check that could never fail

- **`test/single-source.mjs` could not catch an import of a retired facade.** The pattern was built by
  `.replace('.', '\\\\.')` inside a template literal, which produces a RegExp source matching a literal
  backslash followed by any character — so `store.js` never matched and the "these modules still
  import the retired facade" assertion was dead. It is now `[.]`, and a planted `import ... from
  '../foundation/store.js'` is caught. The same escape is fixed for the revived-file check.

### Changed — the panel's four shared primitives

- **One idea, one implementation.** The panel drew the same choice rail five times — the view tabs,
  the calendar Month/Week/Timeline switch, the settings tabs, and the timeline's window / mode / zoom
  groups — with five different radii, paddings, weights and borders, plus four full-page headers whose
  title sizes had drifted to 14 / 15 / 15 / 18px. Nothing compared them, so they diverged. `Segmented`,
  `Chip`, `ViewHeader` and `TaskActions` now live once each in `client.js`'s `§views-primitives` and
  every call site uses them; the twenty style keys that only served the old copies are gone. Each call
  site keeps its original `data-lanes-*` attribute through a `dataAttr` parameter, so the tests and the
  host hooks did not move.
- **Every surface offers the same legal next moves, derived from one table.** A task's row, its entry
  in a day's agenda and its own board now render the same `TaskActions`: `todo` → Start/Finish,
  `doing` → Pause/Finish, `review` → Accept/Reopen, `blocked` → Resume/Finish. Accept routes to the
  closure path rather than the generic mover, because `MOVES.accept` carries no target state and a
  mover would re-save the current one and silently do nothing. **Finish lands on `review`, not on
  archived** — the closure gate (`evidence` + `signoff`) is still the only way to close a task, and
  that is the owner's step.
- **The timeline zoom buttons are not a `Segmented`.** Out / fit / in are three actions, not a choice
  with a selected member, so they stay three buttons — on the same rail and with the same button
  style, which is what makes that toolbar read as one row instead of three widgets from three eras.
- **`test/panel-primitives.mjs` is new**, and it renders the primitives through the real panel rather
  than grepping the source: one rail surface per choice group, a chip carrying its count, exactly one
  header frame per full-page view, and every state's next moves checked by running the state machine.
  Its React shim learned the part of the contract the panel actually relies on: `useMemo` /
  `useCallback` keep their identity while their deps are unchanged, and an effect is queued only when
  its deps change. Without that, the board's `useEffect([load])` re-fired on every render and the board
  could never leave its loading branch — a shim that is too permissive hides real bugs and invents
  false ones at the same time.

### Changed — one control row and one card

- **All three views open on the same control row.** The calendar opened with a Month/Week/Timeline
  switch and no search box, while **All** and **Matrix** opened with search plus status chips, so
  switching views moved the controls under the pointer. There is now one row — search, status chips,
  and the calendar's own switch trailing at the end — and it is the same row on all three. The calendar
  now filters by it too: a control row that changes nothing on the view it sits on is a filter that
  lies.
- **A task is drawn one way, wherever it appears.** It used to be three different objects: the board's
  bordered row (radius 12, padding 10–12, 55% border, actions), the day agenda's borderless row
  (radius 10, padding 8–10, 45% border, a lane stripe, **no actions**), and the focus strip's bare line
  (radius 8, padding 5–8, no border, no lane, no actions). Same data, three shapes. `TaskCard` is now
  the only code that draws a task, and the agenda and focus strip gained the moves they were missing;
  the matrix's dot detail is that same card with the quadrant pill and the score note passed in.
  `styles.recentRow` / `recentHead` / `recentMeta`, `styles.focusRow` and the three unused
  `matrixDetail*` keys are gone, and `test/panel-primitives.mjs` fails if a fourth variant is composed
  by hand.

### Documentation

- The install requirement in both READMEs now reads `0.1.0` to `0.3.x`, and the Host-integration row
  names `uiWorkspace.openSession` with `sessions.open` as the older-host fallback.
- `AGENTS.md` states the tool total and keeps its test table complete: `test/tool-names.mjs` now fails
  when the count in `AGENTS.md` disagrees with the registered tools, and `docs/development.md` gained
  the eighteen test files it had been missing.
- `AGENTS.md` and `docs/development.md` show the layer directories instead of a flat list, and
  `docs/architecture.md` replaces its 41-row per-module table with a per-layer summary that points at
  `test/layering.mjs` for the live numbers — a hand-kept list of 41 modules is the same kind of table
  that just cost a rewrite.

## [0.7.7] - 2026-12-12

### Changed

- **The timeline is a windowed lane board, not a vertical multitrack.** Time now runs left → right
  along a shared ruler, and each task is one row with a pinned name rail (lane dot, title, date
  range, milestone progress). A bar spans the first → last node, milestones are diamonds on the
  bar, the deadline is a red flag, classes are small circles, and today is a tinted column with a
  line and a cap. The toolbar switches the window (**2 weeks / 30 days / 3 months / all**), steps
  to the previous or next window, returns to today, and toggles **By task / Merged**: merged now
  folds each task's nodes into one date-ordered feed as **one row per task per day** with a Today
  divider, instead of collapsing the lanes into a single anonymous track. A plan that fits about six
  weeks opens on **All**; a longer plan opens on **30 days**, so the first screen stays readable.
  Clicking a row still expands its node list with an "open task" action.
- **One event, one row.** A task often records the same day in more than one place — its `deadline`,
  a `## 时间` block and a `## 里程碑` entry can all land on it — which used to read as two or three
  duplicated rows in merged mode and as a pile of overlapping marks on the bar. Merged now groups by
  (date, task) and shows the kinds as tags, the bar draws one mark per day, and a label already
  contained in a longer one is not printed twice.
- **The board is readable at panel size.** Ruler, rail and legend text moved off 8–10 px to 11–12 px,
  muted greys were replaced by label tokens that clear contrast on both themes, task rows grew, and
  the toolbar buttons got a real hit area; today is a pill in the ruler rather than a raw number.
- **One vocabulary, one home.** The pieces that had drifted into hand-copies are now single-sourced:
  the `kind` list (`KINDS`), lane/priority/language lists in the tool schemas, the `YYYY-MM-DD`
  predicate (`dates.DAY_RE`), the alarm window (`BEHAVIOR_RANGES`), and the writable task fields
  (`WRITABLE_META`, derived from `META_ORDER` so a new field cannot be silently dropped on save).
  The Settings page now takes its defaults *and* the validator's ranges from `/lanes/profile` instead
  of keeping its own copies, and `todo_remove`'s description finally says what it does — moves the
  entry to `trash/`, recoverable with `todo_restore`. Two guards were added: `client-vocabulary.mjs`
  and `meta-fields.mjs`.
- **No sideways hunt in the fixed windows.** The 2-week, 30-day and 3-month windows are fitted to
  the panel width; only **All** scrolls horizontally, and only when a plan is longer than the
  pixels can honestly show. Partial bars carry a chevron at the clipped edge, and a footer legend
  names the diamond, flag, circle and today line.
- **Membership is visible, not implied.** A task with a `parent` is indented under its parent's
  rail with a `↳` branch and a child-count badge; a parent that has no dated node of its own gets
  a group row with a neutral group rule, so a course and its online test read as one block.
- **The ruler zooms like an editor rail.** Drag across the ruler to brush a date block and zoom
  into it; `+` / `−` and **Fit** scale the view, `Ctrl`/`Cmd` + wheel zooms around today, and the
  tick labels re-granulate from months to weeks to days. Merged mode also names the parent on a
  child's row.
- **Parent is chosen, not typed.** The editor's parent field is now a select over the
  live tasks, courses first, so a course/event link cannot be a typo'd slug.
- **Lane colours actually reach the bars.** The old view uppercased the lane key before the colour
  lookup, so every track silently fell back to the business tone; the lane rail and bar now use
  the task's own lane colour. Everything else still comes from host theme tokens.

### Added

- `docs/landscape.md` surveys the nearby agent task ledgers (Claude Code task tools, Codex
  `update_plan`, Cursor to-dos/Plan mode, `openclaw-tasks`, Taskmaster, Backlog.md, todo-mcp,
  Ticks, Beads, HZL, Linear/GitHub Issues) and records the design choices this release took from
  that comparison.

### Fixed

- Retired the unused vertical-timeline style block and the earlier `tl*` block; the panel source
  no longer carries three generations of timeline styling.

## [0.7.6] - 2026-12-11

### Changed

- **The new-task form is four fields, not twenty-six.** Creating a task now asks only for a title
  plus optional lane, deadline and effort; description, status, repeat, judge, kind, parent, priority,
  the hand-typed urgency/importance scores, goals and templates fold behind a single **More options**
  toggle. The one-line `Ctrl/Cmd+K` DSL (`title #A @2026-12-20 !2h`) now fills that form's fields
  rather than opening a separate dialog, so a new task has exactly one entry point and one form. The
  slug is derived from the title. Editing an existing task keeps the full, unfolded form.
- **The four lanes are now words, not A/B/C/D.** Every surface — the task board pill, the editor
  dropdown, the prompt, the snapshot, the ICS feed and the review report — shows `graded` / `main` /
  `creative` / `explore` (panel: 硬考核 / 主线 / 创作 / 探索) instead of the single letters, and
  `todo_add` / `todo_edit` take those words for `line`. A task file still stores the compact letter
  internally, so an older ledger written with `line: A` reads back correctly and nothing needs
  migrating; a `## Colors` override written as `lane.A` folds onto `lane.graded` on read and save. The
  user-facing label "轨道" became "分类" to match.
- **SMART readiness is derived, not checked off.** Every task is scored against the five SMART
  criteria — Specific (description / subtasks), Measurable (acceptance / milestones), Achievable
  (effort estimate), Relevant (a linked goal, or the lane when there is no goal table), Time-bound
  (deadline, with the `explore` lane exempt by design) — from its own facts only, with nothing
  stored. The task editor shows `SMART 4/5 · missing: …` so an under-specified task is visible
  without ever blocking a save.
- **Goals are SMART too.** Each goal in `profile.md` gains `metric` and `target` columns, so
  `goalProgress` reports actual-vs-target over the tasks linked to that goal and flags a goal as
  `met`, or `overdue` once a `YYYY-MM-DD` horizon has passed. The panel's Goals tab edits both; an
  older four-column goal table still reads back (no metric, no target). Nothing is stored as a
  current value — progress stays the derived rollup.

### Fixed

- **Button styles were inconsistent, so buttons sharing a row sat at different heights and could wrap.**
  Every text button now carries one `line-height` (`1.3`) and `white-space: nowrap`, so a narrow sidebar
  column no longer breaks a label onto a second line and mixed-size buttons line up. The status/action
  rows (`boardActions`, `settingsActions`) centre their items instead of inheriting the default
  `stretch`, and the inline "confirm drop" action no longer reuses the icon-only `×` style — which had
  left it 14 px shorter than the Cancel button beside it.

## [0.7.5] - 2026-12-11

### Added

- **Task resources are now explicitly pointers, not copies.** A resource path may be ledger-relative
  or absolute (relative preferred), a folder path or an image/document filename; no content is copied
  into the ledger. Duplicates fold by normalised target (links case-insensitively), and the file
  rows are the single source of the `meta.files` read projection. The board now presents two concepts
  — *Related conversations* (the source session and `session:` rows merged, deduped, one open action)
  and *path references & links* (resource-manager-style icons inferred from the suffix / trailing
  slash, "copy full path" resolving relative paths against the ledger root) — with localised kind
  labels, inline validation and dedupe, and a removed dead `sections.files` field. `todo_material`
  (dated materials) is unchanged. Full model in `docs/resources-design.md`; adds
  `test/resources-paths.mjs`.
- **Resource paths are now live pointers.** The board probes each path resource (`stat` only) and
  shows missing / unreadable paths greyed out with a reason, previews text and images inline in the
  sidebar, and opens a file or folder in the OS default app — but only when the target is a
  registered, existing resource of that task. The editor's old "Related files" textarea is gone, so
  resources are edited in one place. New host routes `/lanes/resource-probe`, `/lanes/resource-preview`
  and `/lanes/resource-open`; new modules `lib/resource-probe.js`, `lib/resource-open.js`,
  `lib/routes/resources.js`; test `test/resource-probe.mjs`.
- **Recurring blocks stay out of the four-quadrant matrix.** A task whose `kind` is `course`,
  `meeting` or `block`, or that carries any weekly `## Schedule` rule, is derived as `recurring` and
  hidden from the matrix (and the focus list) even without `matrixHidden`; only one-off work and
  dated exams, which carry a real deadline, are plotted. An explicit `matrixHidden: false` still
  forces a task back in.

- **Any task can carry optional time rules; the timetable is only one rendering of them.** A task's own
  file may now hold a `## Schedule` section with zero or more rules in the existing
  `when | place | weeks` grammar (e.g. `Mon,Wed 08:30-10:10 | 教西A101 | 1-16`). `todo_add` and
  `todo_edit` take a `schedule` list (and `todo_edit` clears it with `[]`/`null`); `kind`
  (`course`/`meeting`/`exam`/`event`/`block`) is an optional display tag, not a required concept — a
  course is just a task that happens to own time. `lib/task-schedule.js` parses/renders the section,
  `schedule.js` derives the timetable from the tasks (`allEntries` / `entriesFromTasks` /
  `rebuildSchedule`), and `_todo/schedule.md` becomes a **derived, read-only cache**; `todo_schedule`
  lists the union of task rules and the legacy file. The task panel's editor gains a "time rules"
  field. Adds `test/task-schedule.mjs`, `test/derived-schedule.mjs` and `test/schedule-rules.mjs`.
- **`scripts/migrate-schedule.mjs`** migrates a legacy `schedule.md` into task rules — dry-run by
  default, `--apply` writes: it attaches a one-off rule to the matching task (one event, one record)
  and turns each remaining entry into a task (grouped by title), then rebuilds the cache. Run against
  the live ledger: 3 exams attached to their existing tasks, 14 courses created, cache rebuilt.
- **Timetable CSV import** (`lib/timetable-csv.js` + `lib/timetable-import.js` +
  `scripts/import-timetable.mjs`): a CSV/TSV export with Chinese or English headers is parsed into
  `when | place | weeks` rules, grouped by course title, attached to an existing task or created as a
  `doing` course task, then the cache is rebuilt. Dry-run by default (`--apply` writes); `.xlsx` is
  refused with a "export to CSV first" message because the plugin has no dependencies. Adds
  `test/timetable-csv.mjs` and `test/timetable-import.mjs`.
- **Timeline view redesigned as a vertical multitrack.** The old "one cramped track per task" layout is
  gone: time runs top → bottom along a shared date ruler, and every task is a vertical column whose bar
  spans its first → last node with a dot per node (in the spirit of a ship's engine-order telegraph).
  Drag-scrolling the viewport slides through time; the toolbar has zoom − / + / Fit and a
  By task / Merged toggle for parallel tracks versus one total column, and clicking a column expands its
  node list with an "open task" action. `client.js` and `docs/panel.md` updated.
- **Timeline robustness.** The timeline no longer assumes well-formed data: it tolerates a missing
  `timetable`, a non-array task list, and timetable points with malformed dates (skipped instead of
  producing `NaN` geometry), and wraps its render in a try/catch that shows a readable
  "Timeline failed to render" line rather than taking the whole panel down.
- **Blank-panel diagnostics and isolation.** Timeline styles were passed as arrays (invalid for
  React's `style` prop) and are now plain object spreads. The timeline is wrapped in a real
  React error boundary (when the host provides `React.Component`), so a future render error blanks only
  the timeline area and the month/week buttons stay usable. Every uncaught client error is also POSTed
  to the new `/lanes/client-log` route and appended to `_todo/context/client-log.ndjson`, so a blank
  panel leaves a readable stack instead of nothing. Adds `test/client-log.mjs`.

## [0.7.4] - 2026-12-09

### Fixed

- **An event registered as both a task and a schedule entry is no longer drawn twice.** An exam added as
  a task (with a deadline) and again as a `todo_schedule` exam is one event, but the panel showed a
  deadline dot and a schedule dot on the same day and two rows in the day agenda. The panel now drops a
  schedule copy when a task on the same day names the same event — the name is compared after removing a
  trailing `(time / place)` detail, so `大学英语六级 CET-6（15:00）` and `大学英语六级 CET-6` fold
  together. Applies to the month grid, the day agenda, the week timetable and the day page; the one rule
  is `sameEventTitle` in `lib/schedule-parse.js`. Future double entry is refused at the source:
  `addEntry` throws when a task already covers a one-off event, and `cmdAdd` throws when a one-off
  schedule entry already names it. Existing records are left intact — de-duplication is display-only.
  Touches `client.js`, `schedule.js`, `schedule-parse.js`, `task-repo.js`, `test/schedule.mjs` and
  `test/calendar.mjs`; `npm test` stays green at 47/47.

### Changed

- **Task names are short; the detailed description moves under the title.** `title` is now the task
  name shown in the index, calendar, matrix and prompt snapshot; `description` is the longer detail
  rendered beneath the title on the board. `displayText` prefers `title`, `todo_describe` edits the
  detail (not the name), `todo_edit title` renames, the iCalendar `SUMMARY` uses the short title, and
  the prompt now asks the model for a few-word title with the paragraph in the description. Touches
  `client.js`, `projection.js`, `task-io.js`, `ics.js`, `prompt.js`, the tool docs and the tests;
  `npm test` stays green at 47/47.
- **README rebuilt to the Standard Readme spec, with architecture diagrams.** The landing page now
  follows the Standard Readme section order (banner, badges, short and long description, table of
  contents, Background, Install, Usage, custom sections, API, Maintainers, Acknowledgements,
  Contributing, License) and adds four Mermaid diagrams: the system context, the L0-L5 layer map, the
  agent-to-owner sign-off sequence, and the task lifecycle. The tool inventory was corrected to the
  canonical 21 (the old copy said 18 and listed 20, missing `todo_review`), the hero banner was
  replaced with the new poster, and `package.json` now carries the matching one-line description.
  Prose, one image and metadata only; no runtime behaviour changed.
- **The 10 task tools split into a read half and a write half.** `lib/tools/tasks.js` (522 lines) held
  `todo_list` / `todo_show` beside eight mutators; the two reads are what an agent calls before every
  write, and they touch nothing the writer owns. They now live in `lib/tools/tasks-read.js` (80) and the
  eight writers in `lib/tools/tasks-write.js` (471). The registration order is unchanged — it comes from
  `TOOL_ORDER`, not from file order — and the move was proved byte-identical by dumping all 21 tool
  definitions (name / description / parameters / output schema) before and after: same SHA-256.
- **`client.js` is layered, and the layering is enforced.** The panel has to stay one ESM file (the
  host loads it through `__ModuleLoader__` and the repo forbids a bundler), so the split lives inside
  the file: eleven `§` sections — `constants · palette · i18n · http · styles · floating · state ·
  ledger · calendar-math · views · register` — in dependency order. `test/client-sections.mjs` is what
  makes that real: the banners must exist once each in order, every top-level declaration must sit
  under one, and no declaration may reference one from a later section. The rule was
  negative-controlled by making a palette constant call `Calendar`, which fails the test with
  `palette -> views`.
- **`task-repo.js` split by concern: 673 → 316 lines.** `todo_edit` became `lib/task-edit.js` (276
  lines — one function, one atomic frontmatter rewrite) and the input-coercion rules became
  `lib/task-fields.js` (107 lines: repeat rule, dependency graph, 0–100 score, effort hours, goal
  tags). Both modules are imported directly by their callers; `task-repo.js` re-exports neither.
- **`bridge.js` is gone, split into four route modules.** It had grown to 548 lines and 29 exports
  covering four unrelated concerns behind one import block. The families now live in
  `lib/routes/tasks.js` (160), `records.js` (211), `profile.js` (62) and `panel.js` (146), and
  `index.js` imports each handler from the module that defines it — no barrel. The move was proved
  behaviour-identical before the file was deleted: `test/bridge-golden.mjs` records every body and
  every handler (mounted and unbound) into `test/bridge-golden.json`, and that snapshot passed on the
  split. `test/single-source.mjs` now refuses a revived `bridge.js` the same way it refuses
  `store.js`. Writing the golden test also surfaced a real, long-standing bug: `searchBody` called
  `searchLedger` without importing it, so `/lanes/search` had never worked in the panel.

### Added

- **A "Next up" strip on the All view.** The projection already carried `focus` (importance × urgency ÷
  effort left) and `capacity` (hours due in the coming week against the focus hours available), but no
  panel surface read either field. The board now shows the top three ranked tasks and the week's load,
  flagged when over-booked, read-only and hidden while a filter is active.
- **Accept on the task board.** A `review` task can be signed off from its own board, not only from the
  list row, so the owner does not have to leave the task to accept it.
- **Lane and due text on every board row.** The queue answers "which lane, how soon" without opening a
  task; an overdue row's due text is red.
- **A review request, so a sign-off is no longer blind.** `todo_status` takes an optional
  `review_request` — what the owner has to accept and how to check it — written into the task's new
  review section (`Review request` / `待验收`). The panel shows it under a `review` row and in full on
  the task board above the actions, with a warning when it is missing; the editor can write one too.
  The snapshot flags a task waiting in review without one, and the prompt section states the rule.
- **Owner actions reach the agent.** Panel writes (accept, drop, restore, save, create) never pass
  through the agent's tools, so they now append marked `panel: …` log entries, and the snapshot reports
  the ones made since the last ledger write in `[Owner actions in the panel since your last ledger write]`.
  Without it the agent could not tell an accept from a drop, or a moved deadline from its own edit.
- **One icon language in the toolbar.** Quick add, new task and history were platform-dependent emoji
  glyphs (⚡, ◷, a text `+`) sitting beside an SVG gear; all four are now stroked 24-grid SVGs at the
  same size and weight.
- **One status row.** The All and Matrix views showed two rows of status chips — filters and count
  badges that jumped to a section — with the same four numbers in both. The filter chips now carry the
  counts and the badge row is gone, so a long queue is navigated by filtering to a status.
- **Two shared compact button sizes** (`btnSm` / `btnXs`) replace the per-call-site `fontSize` +
  `padding` overrides, and every control in the panel gets the same `:focus-visible` ring — inline
  styles cannot express it, so keyboard focus was left to the host default.
- **Goal progress bars.** `goalProgress` was computed on every projection and never drawn; each goal
  in Settings → Goals now carries a bar with `done/total` and a percentage, exposed as a `progressbar`.
- **A freshness readout in the footer.** The panel polls every 5 seconds while visible and said
  nothing about it; the footer now shows when it last read the ledger next to the refresh action.
- **Honest view-switcher semantics.** The strip declared `role="tablist"` while History and the day
  page are views without a tab and the views are not one tab panel; it is now a `group` of
  `aria-pressed` buttons. Matrix dots grew from 11 to 14 px, and the detail card's action says **Open**
  because it opens the task board rather than the editor.
- **`todo_alarm` (tool 20): the deadline alarm can be silenced.** The prompt rule told the agent to raise
  a `[Deadline board]` every turn and gave it no way to honour "stop reminding me". `ack <slug>` (or
  `all`) drops those tasks from the board for N days in `context/alarm.json`, `list` reports what is
  alarming and what is silenced, and the rule text forbids acking on the agent's own initiative.
- **Ownership is now visible.** The prompt section makes another session's entry read-only without the
  owner's confirmation, but nothing showed whose entry it was. The snapshot marks those tasks
  `[other session]`, or `[bound to a session]` when the host exposes no session id.
- **A real drop reason.** Dropping a task from the board now asks why and keeps the answer in the
  archive record; the fixed `dropped from the ledger panel` string was later read by the agent as a
  decision nobody made. An empty reason still falls back to it.
- **Nothing is destroyed: `todo_remove` moves to `trash/`, and `todo_restore` (tool 21) undoes it.**
  Deleting a task outright was the one irreversible path in a ledger whose panel model is "everything
  is recoverable". The entry keeps its reason and stamp in a `Removal` section, the ledger stays
  doctor-clean, the panel's History lists removed entries with a restore action, and the agent can undo
  its own mistake instead of re-creating a task that would lose its history, milestones and dependencies.
- **The write-class warning stopped crying wolf.** Three write-class operations since the last ledger
  write triggered a warning and a turn-end log entry even on turns that only edited files. Both now
  require something to be `doing`: the warning names the task in progress, and a turn with nothing in
  progress and no ledger write leaves no log entry.

### Fixed

- **The panel and the CLI no longer disagree about which directory is the ledger.** `ledgerDirName`
  returned the first of `_todo/` / `todo/` that merely *existed*, while `findRoot` and the projection
  looked for the one holding a `tasks.md`. A root carrying an empty `_todo/` (an aborted init) beside a
  populated `todo/` was therefore read two ways: the panel showed the real tasks, `lanes-context` and
  the prompt section reported `absent`. One rule now lives in `ledgerDirName` — a directory holding a
  ledger beats one that merely exists — and `projection.js` calls `layout()` instead of re-deriving it.
  `test/home.mjs` pins both the shadowed case and the neither-has-a-ledger-yet case.
- **Accepting a `review` row no longer also opens the task.** The accept button sat inside a clickable
  row without stopping propagation, so one click both archived the task and navigated into its board.
- **The quick-add dialog follows the theme.** It fell back to `--dsw-alias-bg-base` / `--dsw-alias-text-primary`
  with hardcoded `#fff` / `#111`, tokens the rest of the panel never uses; it now uses the same layer
  and label tokens and declares `role="dialog"` with `aria-modal`.
- **The primary button no longer hardcodes white text.** It uses `--dsw-alias-label-on-color`, so a
  light or custom business colour stays legible.
- **A stored priority override now reaches the panel.** The projection decoded a task header with its
  own regex and never picked up `priority` / `prioritySource`, so a human override saved through
  `todo_edit` or the editor read back as the deadline-derived level (`P0` became `P3`). The projection
  now reads the header through `frontmatter.readFrontmatter`, the one decoder, and carries the pair
  through to `priorityFor`.
- **A quoted frontmatter value is decoded once.** The same second regex stripped only the outer quotes,
  so `judge: "Dr \"Q\" Smith"` reached the panel as `Dr \"Q\" Smith`. Both bugs were the duplicate
  decoder; `projection.js` and `schedule.js` now share `readFrontmatter`, and `daysUntil` takes an
  optional pinned clock so the projection no longer keeps a second copy of the day arithmetic.

### Changed

- **The `store.js` facade is gone.** Every importer — the tools, the panel routes, the `lanes-context`
  CLI and all 43 test files — now imports the module that actually defines each name, so the barrel had
  nothing left to do and was deleted. It was kept for one release only to make the split a pure internal
  refactor; `test/single-source.mjs` now fails if a `lib/store.js` reappears or if anything imports one.
- **One rule, one home — enforced, not documented.** Three rules had drifted into multiple copies and
  each copy was a real bug waiting to happen. The slug pattern lived in five modules, and the copy in
  `bridge.js` had silently lost the 100-character limit, so a slug the panel accepted was refused by the
  tool API; it is now `lib/slug.js` alone. The panel's `weekIndexOf` mirror of `dates.weekNumber` had no
  test at all; `test/client-parity.mjs` now sweeps 2,500+ date pairs including leap days and a term that
  crosses the new year. `test/single-source.mjs` additionally pins the tool-name tables, the milestone
  and frontmatter parsers, and the "declared pure" modules that must not import `node:fs`.
- **The panel routes' HTTP plumbing has its own module.** `methodOf` / `queryOf` / `sendJson` /
  `readJsonBody` / `rootOf` were file-private helpers in the middle of `bridge.js`, which is why every
  route had to live in that one file. They touch nothing but `req`/`res` and now live in `lib/http.js`.
- **Tests share one fixture helper.** Twenty-four test files each rolled their own `mkdtempSync` setup,
  and they had drifted (one cleaned up only on the success path, several had a temp prefix that no longer
  matched the test). `test/_fixture.mjs` now owns `withLedger` / `withLedgerRoot` / `makeLedger`;
  `test/all.mjs` skips `_`-prefixed files so a shared helper is never run as a test.
- **`test/layering.mjs` covers the whole tree and declares 50 modules**, and `docs/architecture.md`'s
  layer table plus its decoupling ledger were rebuilt from the live module graph.


- **`index.js` is no longer a 1600-line file.** The 21 `todo_*` definitions moved into `lib/tools/`, one
  module per domain — `tasks` (10 tools), `context` (6), `admin` (2), and one each for `profile`,
  `schedule` and `materials` — registered by a single loop. The injected prompt section moved to
  `prompt.js`, the tool-call accounting to `accounting.js`, and the mounted-surface map `todo_doctor`
  reports to `route-state.js`. `index.js` is now 308 lines of composition: root resolution, route
  mounting, the turn log, and the registry loop. Adding a tool touches one domain module plus the docs.
- **The tool-name sets are one table.** `TODO_WRITE_TOOLS` and `STATUS_TOOLS` were string literals
  repeated beside the definitions, so renaming a tool silently stopped the write-class accounting from
  firing. Both now live in `lib/tool-names.js`, and `test/tool-names.mjs` fails if they, the registered
  set, `TOOL_ORDER`, or `docs/tools.md` disagree — the count and every name must match the reference.
- **The tool registration order is pinned.** It used to be implied by the order of definitions in one
  file, so grouping them by domain would have reshuffled the list the model reads on every turn. It is
  now `TOOL_ORDER`, and the registry sorts by it. The split was verified behaviour-preserving: the
  registered schemas and the injected prompt section are byte-identical to the previous commit.
- **`test/layering.mjs` now recurses into `lib/tools/`**, so an edge from a tool module to a lower layer
  is checked like any other instead of escaping the rule.

- **`store.js` is no longer the god module.** It went from 1862 lines to a 108-line re-export facade; the
  implementation now lives one concern per module — `ledger-state.js` (scaffold, derived index,
  `context/now.md`), `task-repo.js` (task CRUD and sections), `completion.js` (the closure gate, the
  delivery record, repeats), `snapshot.js` (the injected snapshot, task detail, overview, doctor),
  `archive.js` (archived records, trash, restore), `export.js` (bundle and backup) and `alarm.js`
  (acknowledgements). The bottom layers (`ledger-paths.js`, `ledger-markdown.js`, `task-io.js`,
  `language.js`, `log.js`) had already moved out. Every public name is still re-exported, so the tools,
  the routes, the CLI and the tests needed no change.
- **The one-way dependency rule is now a test.** `test/layering.mjs` reads every import edge under `lib/`
  and fails on an undeclared module, an upward edge, an import cycle, or a `client.js` that imports
  `lib/`. It caught three real backward edges (`materials.js`, `search.js`, `ics.js` → `store.js`) while
  the split was in progress, which is exactly the class of coupling it is meant to prevent.

### Added

- **A read-only periodic review (`todo_review`).** One tool aggregates the last N days (default 7, up
  to 366 for an annual view) from the ledger's own records: completed / dropped / created counts, a
  per-day / per-lane / per-goal breakdown, and what is overdue, due soon or stalled, plus the log's
  activity actions. It returns structured data only — the weekly or annual narrative is written by the
  agent from it — so no model call is baked into the plugin.
- **A single colour palette, editable from an Appearance settings tab.** Every task dot, status chip,
  week-view schedule block and matrix quadrant now reads its colour from one table
  (`DEFAULT_PALETTE` in `client.js`) instead of five scattered constants; the four hardcoded status
  hex values (`#3b82f6` and friends) are gone and use host theme tokens like everything else. The new
  **Appearance** tab lists each role (status, lane, week-view kind, quadrant) with its swatch, a
  dropdown of host theme tokens, a custom hex picker and a reset. Overrides persist in a new
  `## Colors` section of `profile.md` (validated against `COLOR_ROLES`, carried on the projection as a
  flat `role: value` map) and are read/saved through the same `/lanes/profile` handler.
- **First run: the panel can create the ledger.** An empty machine used to show only "no ledger at
  the ledger root", a dead end. The empty state now offers a **Create ledger** button that scaffolds
  `_todo/` through the same helper `todo_init` uses, exposed as a new `POST /lanes/init` route (the
  scaffold follows the page language), so a new user can start without opening a conversation.
- **Search and status filter on the list views.** The board (All) and matrix tabs now carry a search
  box (matches title / slug / description / goals) and status chips (all + todo / doing / review /
  blocked). Filtering is client-side over the projection already in memory, so typing never touches
  the ledger.
- **History: archived records are visible again.** A clock in the toolbar opens a read-only History
  view (`GET /lanes/archive`) listing every archived record newest first, with its outcome, evidence
  and sign-off behind a tap. Before this, a closed task vanished from the panel.
- **Drop instead of an unrecoverable delete.** A board task can be **dropped** after a confirmation.
  Drop is a soft archive (`POST /lanes/task-drop` → `archived/`), so a mis-click is recoverable from
  History; the panel never hard-deletes a task.
- **Export and backup.** The settings Data tab gains **Export JSON** (`GET /lanes/export`, the whole
  ledger as one JSON bundle) and **Back up now** (`POST /lanes/backup`, a timestamped
  `context/backups/ledger-*.json`). No dependencies; both go through the host.
- **Task templates.** `GET /lanes/templates` lists built-in weekly-report / lab-report / retrospective
  structures (English and Chinese); the create editor gains a template picker that pre-fills the goal,
  subtask checklist, acceptance criteria and lane, and `POST /lanes/task-create` accepts a `template`
  id. A template is only a pre-fill — the ledger is written through the same `cmdSetSection` path, and
  the create route now also applies explicitly typed body sections.
- **Search the archive, body included.** `GET /lanes/search?scope=archived&q=…` (`searchLedger` in
  `lib/search.js`) scans task detail bodies (active and/or archived) for a case-insensitive substring,
  ranks title/slug hits above body hits and returns a short snippet. History gains a search box that
  queries it, so finished work is findable by what it actually said, not only its title.
- **Undo a mis-clicked close.** `POST /lanes/task-restore` (`cmdRestore`) moves an archived record back
  onto the board, strips the delivery record, clears the archived date and restores the status to
  `review` for a completion or `todo` for a drop (an explicit `state` is honoured). History rows gain
  an **Undo archive** button, so an accidental accept or drop is one click away from recovery.
- **Quick add: capture a task in one line from anywhere in the panel.** `Ctrl/Cmd+K` (or the ⚡
  toolbar button) opens a single input that parses a tiny DSL — `title #A @2026-12-20 !2h` sets the
  lane, deadline and effort — and posts to the existing `/lanes/task-create` route. The slug is
  derived from the title, with a timestamped retry on a collision; the ledger stays the only writer.
- **Drag a deadline dot to reschedule from the month calendar.** Task dots in the calendar are now
  draggable; dropping one on another day re-saves the task through `POST /lanes/task` with a new
  `meta.deadline`, keeping any existing time-of-day, so rescheduling no longer requires opening the
  editor.
- **Weekly capacity check on the projection.** `capacityPlan` (new `lib/capacity.js`, `capacity` on the
  projection) sums the remaining effort of open work due in the next 7 days against
  `focusHoursPerDay × 7`, reporting `overload`, `overBy` and a per-day split so the panel can warn
  before a week is over-booked.
- **Goal progress bars from the weighted goal table.** `goalProgress` (new `lib/goal-progress.js`,
  `goalProgress` on the projection) reports each goal's task count, finished count and ratio, where a
  task counts as done in `review` or archived and an unlinked goal reads 0% rather than NaN.
- **A "do this next" ranking on the projection.** `focusRank` (new `lib/focus.js`, surfaced as
  `focus` on the projection) orders open tasks by derived importance × urgency ÷ remaining effort, so
  a quick high-value task outranks a long one of equal scores. Closed, blocked and matrix-hidden tasks
  are excluded; ties break toward the nearer deadline.
- **Subscribe to the ledger from a phone calendar.** A new read-only `GET /lanes/ics` serves an
  RFC 5545 feed: one all-day (or timed) VEVENT per task deadline and one VEVENT per timetable
  occurrence in the next 60 days, with TEXT escaping and 75-octet line folding. Add the URL as a
  calendar subscription and deadlines/classes appear without opening DSH. Nothing is written to disk.
- **Off-conversation reminders through Windows toasts.** A host-level hourly timer now turns tasks due
  within `alarmDays` (overdue included) into real Windows notifications via `powershell.exe`'s WinRT
  toast API, so a deadline reaches you when you are not in a session. Announcements are recorded in
  `context/reminders.json` once per day per countdown and pruned after 30 days; `LANES_REMINDERS=off`
  disables it (the test runner sets this).
- **Prompt preview.** The settings Behaviour tab now has **Generate preview**, backed by
  `GET /lanes/section`, which renders the *same* `sectionBody` used for the injected prompt — so the
  text shown is what the model actually receives (rules + snapshot), not a lookalike.
- **Repeating tasks.** A task can carry a `repeat` rule (`daily` / `weekly` / `monthly`) on
  `todo_add` / `todo_edit` and in the task editor. Completing it spawns the next instance
  automatically — same title, lane, effort and goal links, deadline advanced by the rule (monthly clamps
  to the month's last day), slug `<slug>-<date>` — while the original is archived as usual. A drop
  stops the series; a task without `repeat` is unchanged and older ledgers stay valid.

### Changed

- **Task files are the single source of truth; `tasks.md` and `todo.md` are generated indexes.** The
  old model stored each task's status in three places — the queue line, the index row and the detail
  frontmatter — and refused to render if they disagreed, so one hand edit could brick the panel. Now
  `lib/store.js` derives the whole list from `tasks/<slug>.md` on every read and rebuilds both index
  files on every write; a stale index can no longer fail the projection. `deriveState()` is the one
  reader, and `cmdRemove` unlinks before regenerating so a removed task cannot linger.
- **`files` is now just the file subset of `## Resources`.** A task's references live in a single
  `## Resources` list (link / file / session entries); the frontmatter no longer stores a `files:`
  array and the old `## Related files` mirror is gone. Older tasks with a frontmatter `files:` array
  or a legacy body list are lifted into `meta.files` on read and folded into Resources on the next
  edit, so no reference is lost.
- **A model `priority` is no longer stored.** `suggestedPriority` was never read back into the
  ladder; it is gone from `todo_add`'s writes and from `META_ORDER`, so only a real human override
  (`priority` with `prioritySource: human`) can replace the deadline-derived level.
- **Blocked-ness provenance is derived, not duplicated.** `taskDetail().derived` now exposes `blockedBy`
  (`dependency` / `manual` / `null`) and `dependsRemaining`, so callers stop re-deriving why a task is
  blocked. `status` remains the single authoritative state.
- **One state order, one index reader.** `STATES` now lives only in `lib/store.js`
  (`doing, todo, review, blocked`) and the projection imports it instead of keeping its own copy; the
  panel's `ORDER` matches. The projection no longer re-parses `tasks.md`/`todo.md`, and the dead
  `parseIndex` / `parseQueue` / `detailStatus` readers are gone.

### Tests

- `test/projection.mjs` now proves the task files win over a stale index and that an index row without
  a task file is not a task; `test/regressions.mjs` covers the legacy `files` migration and the doctor
  reporting an invalid-status task.

- `test/dates.mjs` locks the pure date layer; `test/panel-ux.mjs` pins the first-run button, the
  search/filter wiring, and the history / drop / export / backup entries; `test/export.mjs` exercises
  archived listing, the JSON export, the backup file and the soft-drop path; `test/reminders.mjs` locks
  reminder selection, the announce state and the toast-script escaping; `test/route.mjs` now expects
  eleven routes, exercises `initBody` on an empty directory, and checks the `/lanes/section` preview;
  `test/repeat.mjs` locks the repeat date math (month-end clamp) and the next-instance spawn.

- `test/dead-code.mjs` is new: it fails when an import is never used after its line, or when a named
  export is reachable from nowhere outside its own module. It plants one violation of each kind in a
  scratch copy and requires the scan to catch both, so a silently broken scanner cannot pass. Its first
  run found 11 dead imports left by the split (all in `task-repo.js`, `prompt.js`, `index.js`,
  `ledger-state.js`, `routes/records.js`, `schedule.js`, `tools/profile.js`) plus 11 dead exports
  (`byteLengthOf`, `exitCodeFor`, `dispatch`, `langFor`, `discover`, `readNow`, `SECTION`, `FIELD`,
  `DETAIL_LABEL`, `headingPattern`, `detailPattern`), all now removed. `test/e2e.mjs` mounts the plugin
  the way the host does — 21 tools and 15 routes — and drives init → add → status → note → a refused
  sign-off-free close → list → snapshot, then projection / search / section / ics / backup over real
  `http` request and response objects.
- `test/_strip.mjs` learned two things it was silently getting wrong: a regex literal can contain a
  backtick (`/[\`*[\]]/g` in `lib/profile.js`), which used to open a phantom template string and blank
  out the rest of the file, and every stripped file is now asserted to keep its exact length and line
  count so an offset drift cannot hide.

## [0.7.3] - 2026-12-05

### Changed

- **The README is a front page again, and the manual moved to `docs/`.** It had grown to 454 lines
  that tried to be both: install sat below a comparison table and a section on prompt guidance, the
  tool table's cells ran to ten lines each, five mermaid diagrams took a hundred lines that npm does
  not render, and the English and Chinese copies had drifted into different structures. The README is
  now about 180 lines of what the plugin is, what it looks like, how to install it, the three views
  and one configuration block; the tool reference, the panel detail, the snapshot mechanics and the
  release process are in `docs/tools.md`, `docs/panel.md`, `docs/context.md` and
  `docs/development.md`. Links are absolute, so they work on the npm page as well as on GitHub, and
  `docs/` is in the published `files`.
- `scripts/preflight.mjs` gains a check that README documentation links are absolute URLs, for the
  same reason its image check exists.

## [0.7.2] - 2026-12-05

### Changed

- **One toolbar instead of three.** The panel opened with a tab strip, a separate month/week/timeline
  switcher and a bordered calendar card stacked above the content — roughly 120px of chrome in a 360px
  sidebar. They are now a single row: the three view tabs on the left, `+` and the gear on the right,
  with the calendar density switch as a quiet text row under it. The `+` and the gear left the
  `tablist`, so a screen reader no longer announces them as tabs.
- **No more boxes inside boxes.** The calendar lost its card, each task row lost its border, and the
  empty state lost its dashed frame: separation now comes from spacing and one background step, the way
  the host's own surfaces do it. Task titles clamp to two lines instead of one, so a longer description
  is no longer cut at the first line.
- **Typography pass.** Nothing that carries information sits below 10px any more, and the small grey
  labels (weekday headers, the lunar line, the year, the calendar mode switch, the timeline hint, the
  footer path) moved from the tertiary to the secondary token, which clears 4.5:1 against both the dark
  and the light surface. The month title is 18px, the agenda date reads as one line again instead of
  colliding with its relative label.
- **The week's all-day and deadline bands span the week.** Seven 40px columns were truncating every
  chip to a flag and a lane letter; the entries now sit in one wrapping row tagged with their weekday.
- **Status counts in every view.** The clickable status chips used to exist only on the board and the
  matrix; they are gone from the calendar on purpose, where the day agenda already answers the question.
- **The documentation describes this plugin, not its ancestor.** The README, the Chinese README and this
  file were still written around the per-repository ledger the project started as. They now say what
  the code does: one global ledger, three panel views, five host routes, three log entries in the
  snapshot, `--root` defaulting to `$DSH_HOME/lanes`. The upstream project is credited once, in the
  intro, instead of being implied everywhere. `assets/sidebar-panel.png` is a current screenshot of the
  calendar tab rather than the All tab inherited from upstream, and `assets/all-tab.png` and
  `assets/matrix.png` are new.
- **Leftovers from the ancestor are gone from the code, not just the prose.** The ledger scaffold no
  longer tells the reader to run an external `todo` CLI; the dead `values.md` layout entry is removed;
  local material and resource targets are described as ledger-relative everywhere (prompt section, tool
  docs, error strings); and the panel's two empty-state strings no longer claim the ledger belongs to a
  session directory. `scripts/preflight.mjs` lost its "version sorts above upstream 0.4.3" gate, which
  would have blocked every future release, and `test/smoke.mjs` now checks the bundled `lanes-context`
  CLI (`$LANES_CLI`) instead of an external one (`$TODO_CLI`).

### Fixed

- **The MIT notice of the ancestor was missing.** `LICENSE` carried only this project's own copyright
  line while this changelog claimed the original notice was kept. The derived-work paragraph and the
  upstream `Copyright (c) 2026 dsh-plugin contributors` line are back, as the MIT License requires.
- The month view's year row referenced a `yearMonth` style that did not exist, so the twelve month
  labels in the zoomed-out year view fell back to the browser default size.
- The stale-read banner (`Showing the last successful read; retrying…`) is back above the content: it
  had been dropped while the toolbar was merged, which left a failed refresh looking like live data.
- `package.json` declared the CLI as `"bin/lanes-context": "./bin/lanes-context.mjs"`, which npm silently
  rewrote on every `npm publish` while printing `"bin[lanes-context]" script name bin/lanes-context.mjs
  was invalid and removed`. The path is now `bin/lanes-context.mjs`, so the tarball ships the entry
  unchanged and the warning is gone.

## [0.7.1] - 2026-12-05

### Added

- **Task editor in the panel.** Clicking a task — a row on the board, a row in a day's agenda or a track
  on the timeline — opens a full-page editor for that task: every frontmatter field (title, description,
  status, lane, deadline, judge, priority override, urgency, importance, effort estimates, AI-doable,
  goal tags, related files), the body sections Goal / Subtasks (real checkboxes) / Acceptance / Blocker,
  a row per milestone, and the read-only Progress log. The `+` beside the gear creates a task. Writes go
  through `todo_edit`, `todo_status`, `cmdSetSection`, `cmdSetMilestones` and `todo_add`, so the index and
  queue stay in sync; new routes `GET/POST /lanes/task` and `POST /lanes/task-create`.
- **Task board in the panel.** Clicking a task now opens its board, not the edit form: state, lane,
  deadline (with time), days left, priority and goals; a one-line timeline from the first node to the
  deadline; the milestone checklist, tickable in place; its resources; and the read-only progress log.
  Header actions change status, copy the slug, open the source conversation and open the editor. The
  board reads `GET /lanes/task` and writes through `POST /lanes/task` (status, milestones, resources,
  `matrixHidden`).
- **Resources attached to a task.** A task file may carry a `## Resources` section with three kinds of
  line — `- [title](url)` (web link), `- file: <repository-relative path>` (no traversal) and
  `- session: <id>` (a DSH conversation). They are routes, never copies: the panel adds and removes
  references, `cmdSetResources` is the only writer, and `test/task.mjs` checks the parsers and the
  refusal of `..` paths and non-http links.
- **A deadline may carry a minute.** `deadline` now accepts `YYYY-MM-DD HH:mm` as well as
  `YYYY-MM-DD`; the day part still drives every calendar cell, range and priority decision, while the
  week grid draws a labelled point for a timed deadline and the board shows the time.
- **A task can leave the matrix without leaving the ledger.** A `matrixHidden` frontmatter flag keeps a
  task off the Eisenhower plot; the detail card toggles it and a `Show N hidden` control reveals them.
- **Milestones for long tasks.** A task file may carry a `## Milestones` section of
  `- [ ] YYYY-MM-DD title` lines. A milestone can be ticked independently of the task's own status; the
  projection exposes `milestones`, `milestoneDone`, `milestoneTotal` and `nextMilestone`, and the
  per-turn snapshot adds a single `[Next milestone]` line so a weekly lab report does not flood
  `[Deadline board]`. `todo_edit` keeps `cmdSetMilestones` as the only write path.
- **Timeline is a mode of the calendar, not its own tab.** A Month / Week / Timeline switch inside the
  calendar switches density in place; the timeline mode adds a month ruler across the top and a
  horizontally scrollable canvas (one track per task with a milestone or a deadline: a line from the
  first node to the deadline, milestones as nodes, a deadline marker, a "today" line). `test/task.mjs`
  covers the store/bridge side and `test/editor.mjs` covers the timeline, the board and the editor
  round-trip.
- **Behaviour switches in `profile.md`.** A new `## Behavior` section carries `injectPrompt` (inject the
  lanes prompt section at all), `includeSnapshot` (append the per-turn ledger snapshot), `deadlineAlarm`
  (show the `[Deadline board]` block), `alarmDays` (how far ahead that board reaches, 0–30, default 7) and
  `maxSnapshotChars` (default 4000). The Host reads them at prompt-assembly time, so a change applies
  from the next turn with no restart; `todo_profile` exposes them as `behavior` and `todo_snapshot`
  reports honestly what the current switches mean. `test/profile.mjs` covers the defaults, per-switch
  writes, validation, and that `alarm:false` / a narrow `alarmDays` window silence the board.

### Changed

- **Renamed to `dsh-lanes`.** The npm package, the plugin row id and the panel ids are `dsh-lanes`; the
  read-only CLI binary is `lanes-context`; the panel routes moved from `/rails/*` to `/lanes/*`; and the
  four task rails are called *lanes* from here on — `line` in the frontmatter is unchanged, so existing
  task files keep working as they are. No ledger is moved: a `$DSH_HOME/rails` directory that already
  holds one is reused instead of creating an empty `lanes` beside it, `$RAILS_ROOT` is still honoured
  alongside `$LANES_ROOT`, and a floating-panel position saved under the old storage key is restored
  once and then rewritten under the new one.
- **Month, week and timeline are one calendar tab.** The separate *Week* and *Timeline* tabs are gone;
  a Month / Week / Timeline segmented control inside the calendar switches in place (the pattern Google
  Calendar and Outlook use), so the panel is three tabs: Calendar, All, Matrix.
- **A day's agenda now lists its classes.** `DateDetails` takes the timetable entries for the
  selected day (or range) and renders them with time, title and room, alongside tasks and materials —
  a teaching day no longer looks empty just because nothing is due.
- **A matrix dot is editable.** The quadrant detail card gained an **Edit** action that opens the same
  task editor, so a plotted point is not read-only.
- **Settings is a full page with tabs, not a modal.** The gear at the end of the tab strip — now a bare
  icon instead of a labelled tab — replaces the whole panel body with the settings page, and a back
  control returns to the view that was open. The page is split into four tabs: **Goals** (the goal table
  is its own tab, no longer flattened beside the coefficients), **Scoring** (About, Creed and every
  coefficient, including the three urgency-curve coefficients that were previously tool-only, with a
  reset from the built-in table the Host publishes on `GET /lanes/profile`), **Behaviour** (the switches
  above) and **Data** (ledger root and reload). That response also gained `defaults` and `root`. Saving
  stays on `POST /lanes/profile`.
- **The same settings page also appears in DSH's own Settings dialog** as a `dsh-lanes` section
  (`settings.section`), registered through `ctx.slots.inject` so a deployment without the settings shell
  is unaffected and the section withdraws with the shell.

### Fixed

- **One copy of every shipped default.** `lib/defaults.js` now owns the behaviour switches, the scoring
  table, the priority ladder (`2`/`7` days), lane D's cap, the projection window (`120`/`180` days) and
  the snapshot text budgets. The profile parser, the store's snapshot, the Host's prompt assembly, the
  importance/urgency models and the projection all import them, so a missing profile can no longer
  disagree with a freshly written one and changing a value is one edit.
- **Model-facing text is English again.** The per-turn snapshot's `[到期看板]` is now `[Deadline board]`,
  `[无裁判区]` is `[Lane D]`, and the deadline/milestone wording and the lane-D errors left Chinese, matching
  the plugin's language rule; the tool's all-day fallback is `All day`, and a new `schedule.md` writes
  `# Schedule` (old `# 日程` files still parse). The panel's lane chips now follow the locale table
  instead of a hardcoded Chinese map, so an English host no longer shows 硬裁判/主线/创作/无裁判.
- **Projection honours a human priority override.** It delegates to the store's `priorityFor` instead of
  keeping a second copy of the ladder, so a manual `P0`–`P4` shows on the panel as stored.

### Tests

- `test/tabs.mjs` drives the gear, asserts the page replaces the tabs and that goals live on their own
  tab, walks the scoring tab (all nine coefficients) and the behaviour tab (three switches, the cap and
  the alarm look-ahead), and asserts the page also registers as a `settings.section`.

## [0.6.0] - 2026-12-03

### Added

- **A user profile, and importance judged against it.** `_todo/profile.md` holds a short About, a weighted
  Goals table and a Creed. `todo_profile` reads and updates it, and `todo_add` / `todo_edit` take `goals`
  (goal ids) so a task says which goals it serves. Derived importance is a deterministic policy in
  `lib/importance.js`: the highest linked goal's weight × 0.85, plus up to 15 points of leverage for the
  tasks that depend on it. It has no `now` input and calls no model, so the same ledger always yields the
  same number — no drift between sessions or after a model upgrade. Without a profile it falls back to
  the rail, and an unlinked task is deliberately unimportant. The matrix detail card shows the derivation
  (`importanceWhy`).
- **An in-panel settings surface.** A gear in the tab strip opens the profile editor (About, goal rows,
  Creed and the scoring coefficients); it reads and writes `/rails/profile`, the same handler the tool
  uses, and refreshes the panel on save. `todo_init` scaffolds an empty `profile.md`.
- **No matrix coefficient is hard-coded.** `profile.md` carries a `## Scoring` block — goal factor,
  leverage cap, unlinked score, the urgent/important splits, focus hours per day and the three urgency
  curve coefficients — with defaults and validation. Changing them is a profile edit, not a rebuild, and
  the quadrant geometry follows the splits.
- `test/profile.mjs` covers the profile round-trip, validation, the derivation and the goal-tag flow.

### Changed

- **Urgency is derived from effort, not just typed in.** `todo_add` and `todo_edit` now take `effortHuman`
  and `effortAi` (focus hours) plus `aiDoable`; for a task that has `effortHuman`, the matrix derives its
  urgency from the focus hours left against those estimates instead of the old deadline bands. With
  plenty of time the human pace dominates, as the deadline closes the AI shortcut takes over, an overdue
  task pins to 100, and `aiDoable: false` (exams, vivas, interviews) removes the shortcut. The curve is a
  single smooth sigmoid (no piecewise jumps) in `lib/urgency.js`, assuming 8 focus hours a day and letting
  the caller override the estimate any time. Tasks without estimates keep the previous heuristic.
- The matrix detail card shows the two estimates and marks an overdue task; `test/urgency.mjs` covers the
  curve, the `aiDoable` penalty and the round-trip through `todo_add` / `todo_edit` / projection.

## [0.5.1] - 2026-12-03

### Changed

- **Month and year are one surface now, and the tab strip is down to four.** Clicking the month title
  zooms out to a full year grid (twelve months, year arrows); picking a month zooms back into it, the
  way Microsoft Calendar behaves. The standalone Year tab is gone. The zoom reuses one shared CSS
  keyframe layer (`railsZoomIn`) injected once per page — no transition library, no bundler.

### Added

- **Public-holiday awareness for the schedule.** `lib/holidays.js` ships the State Council holiday
  arrangement (2026–2027, from the public timor.tech API): recurring classes fall away on a rest day
  (National Day, Mid-Autumn, New Year), make-up workdays (调休补班) keep theirs, the week view labels
  the holiday in the day header, and the month cell shows the holiday name even on the second and
  third day of a long break. `test/holidays.mjs` covers the skip/keep rules.

## [0.5.0] - 2026-12-03

### Changed

- **The week view is a timetable now.** It used to be seven rows of text; it is a Monday-first grid
  with hours down the side, like a printed course schedule. Each class is a block sized by its real
  start and end minutes — a 08:10–09:50 lecture is 100 minutes tall and starts 10 minutes below the
  08:00 line — so the position carries information. Overlapping classes split into side-by-side lanes,
  the hour axis widens to whatever hours the week actually uses (never narrower than 08:00–22:00), a
  "now" tint marks today's column, and dateless entries plus tasks due that week sit in an all-day
  strip. The week grid expands the visible week from the raw entries and applies the same week-number
  and `odd:`/`even:` rules as `occurrences()`, so navigating to another week is correct without
  waiting for a projection refresh.
- **The week grid looks like a real course timetable.** Each course gets a stable accent colour from a
  hash of its title (drawn only from host theme tokens, so light, dark and custom themes follow), the
  card reads `名称@地点`, the day header carries the month and date, the term week number shows when
  `termStart` is set, and today's column gets a tint and underline.
- **One global ledger instead of one per repository.** The root is now resolved as `config.root` →
  `$RAILS_ROOT` → `$DSH_HOME/rails` (`~/.dsh/rails` when `DSH_HOME` is unset). The upward search from
  the session working directory — and the `TODO_ROOT` variable that fed it — is gone. A task written
  in any session belongs to the same queue, which is the whole point: the ledger tracks the person,
  not the folder.
- The ledger root is now a first-class concept: new `lib/home.js` owns `dshHome()` / `globalRoot()` and
  is imported by the prompt section, the tools, the CLI and the sidebar panel alike. `lib/bridge.js`
  no longer takes a session or a working directory; both route handlers share one `rootFor` getter, so
  the panel and the tools can never disagree about which ledger they are reading.
- `readProjection(ledgerRoot, { cwd })` takes the root directly instead of a working directory.
- The CLI `--root` defaults to the global ledger; `--cwd` is accepted and ignored so old scripts do not
  break on an unknown flag.
- `AGENTS.md` now describes the repository as it actually is: the full `lib/` and `client.js` layout,
  the development environment (Node 22+, no dependencies, no build step, host-free tests), the
  `_todo/schedule.md` and `context/language` files, and what each of the thirteen test files covers.

### Fixed

- The `## [0.1.0]` heading had been dropped when 0.2.0 was inserted, so the 0.1.0 release notes sat
  headless under 0.2.0.
- `todo_schedule` no longer fails with `value is not lossless JSON` after a successful write. The
  summary carried `place: undefined` and `weeks: undefined` for one-off entries, and the tool schema
  rejects an explicitly-undefined field; `scheduleSummary()` now strips them.

### Added

- **Eisenhower matrix view** — the fifth panel tab is now a quadrant scatter instead of a recent list.
  Every active task is plotted on urgency (x) and importance (y), both stored as 0–100 floats and split
  at 50 into the four quadrants; each dot opens a read-only detail card. `todo_add` / `todo_edit` accept
  `urgency` / `importance` (0–100, floats allowed), and a task with no scores is placed from its
  deadline (urgency) and rail (importance), so old ledgers plot without migration. The write path is
  the tools; the panel only reads.
- `npm test` (via `test/all.mjs`) runs every host-free test file in order and fails the run on the
  first non-zero exit; `npm run context` is the read-only CLI overview.
- `test/schedule.mjs`: one-off and weekly entries round-trip through the summary without an undefined
  field, expand into occurrences, and remove cleanly.

## [0.1.0] - 2026-12-02

First release. The ledger format stays the plain `_todo/` layout — `todo.md`, `tasks.md`,
`tasks/*.md`, `archived/` and `context/` — so an existing ledger keeps working.

### Added

- **Four rails** — every task carries a `line`: `A` a hard judge (exam, submission, external score),
  `B` the main line, `C` creative work with a real deliverable, `D` no judge at all. `D` is capped at
  one concurrent task, and `todo_add` / `todo_edit` refuse a second one instead of silently allowing
  a fourth side project.
- **Deadline alarm** — `todo_add` and `todo_edit` accept a `deadline`. The snapshot that is injected
  into every prompt now opens with a `[到期看板]` block listing what is overdue and what falls inside
  the next seven days, with a rule that the agent has to name it in the reply even when the user
  changed the subject. A plan the model wrote down and then forgot is the failure this addresses.
- **Priority derived from the deadline** — overdue is `P0`, ≤2 days `P1`, ≤7 days `P2`, undated `P3`.
  A `priority` passed to `todo_add` is stored only as `suggestedPriority`; an explicit human override
  is stored with `prioritySource: human` and wins from then on.
- **`todo_edit`** — rewrites `line` / `deadline` / `judge` / `files` / title / the human `priority`
  override in place, passing only the fields that change and `null` to clear one. Moving a deadline is
  this tool, never a hand edit of `tasks/<slug>.md`, which desyncs the index.
- **Completion gate** — `todo_complete` and `todo_archive` refuse unless the owner confirmed closure.
  An agent's job ends at moving the task to `review`; the owner accepts it from the panel
  (`cmdAccept`) or by quoting their own sign-off. An agent can no longer close its own work.
- **Schedule layer** — `_todo/schedule.md` holds timetable entries (course, meeting, exam, event,
  block) as pipe-separated lines with weekly recurrence (`Mon,Wed 08:00-09:40`), a week range
  (`1-16`, `odd:1-16`) or a single dated slot. `todo_schedule` lists, adds and removes them. Tasks and
  schedule stay in separate files because their lifetimes differ: a task dies at sign-off, a lecture
  stops after sixteen weeks, an exam happens once.
- **Five views in the sidebar panel** — Calendar (month grid, lunar date and solar term per cell, day
  and Shift-range selection, double-click for a day page), Week (classes and meetings with times, next
  to tasks due that day), Year (twelve mini-months with counts), All (the status board), Recent
  (ordered by last change).
- **Calendar markers** — solid coloured dots are deadlines, coloured by rail; hollow dots are schedule
  entries, so a teaching week never looks like a deadline week. A task with a `deadline` is grouped on
  its deadline day; a material on its own `date`.
- **`todo_remove` deletes one entry outright** — drops the queue line, the `tasks.md` row and the
  detail file in one call, and deletes an archived record when that is where the entry lives. Requires
  a `reason`, written to `context/log.md`.
- **Dated materials and source-conversation routing** — `todo_material` adds, lists and removes
  file/link references under `_todo/materials/YYYY-MM-DD.md` without copying their contents. New tasks
  and materials retain the current DSH session as optional `sourceSession`; the panel routes through
  the public `sessions.open(id)` API and disables the action when that service is unavailable.

### Changed

- **Local timestamps** — every write used `toISOString()`, which reports UTC, so a ledger written at
  23:00 in UTC+8 was stamped `15:00`. `localDay()` / `localStamp()` now write local time. Entries
  written before this fix are read as UTC and are eight hours early.
- **Checkpoint parsing accepts the natural form** — `checkpointInfo` only matched `## Heading`, so a
  hand-written `**目标**：…` was silently ignored and the injected snapshot showed an empty checkpoint.
  It now falls back to the bold-label form and to a wider alias table.
- **A parent agent's tasks are read-only without explicit confirmation** — reusing the entries of a
  parent session or another session is allowed, but changing, closing, archiving or removing them
  requires the user to confirm it in the conversation. A delegated task is explicitly not permission
  to edit the parent ledger.

### Fixed

- The prompt section advertised the old CLI name `todo-context`; the binary is `rails-context`.
- `[无裁判区]` in the snapshot reports the `D`-rail tasks and marks the rail full at the cap.
