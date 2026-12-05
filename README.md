# dsh-lanes

![dsh-lanes banner](https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/banner.png)

[![release](https://img.shields.io/github/v/tag/qiyuxi24/dsh-lanes?sort=semver)](https://github.com/qiyuxi24/dsh-lanes/tags) [![npm](https://img.shields.io/npm/v/dsh-lanes)](https://www.npmjs.com/package/dsh-lanes) [![license](https://img.shields.io/github/license/qiyuxi24/dsh-lanes)](LICENSE)

[English](README.md) | [中文](README_zh.md)

Repository: https://github.com/qiyuxi24/dsh-lanes

A host-level DSH plugin that turns the todo ledger workflow into a resident prompt section,
a set of native tools, and context stored in one global `_todo/` ledger that every session shares.
It grew out of [dsh-todo-ledger](https://github.com/haruri03/dsh-todo-ledger) and has since diverged
into a different product: a global rather than per-repository ledger, a calendar/week/timeline panel
with an Eisenhower matrix, a schedule layer, and derived urgency and importance.

It addresses the failure mode where rules live in a skill or `AGENTS.md`, the model forgets to
read them, and the task list has to be rewritten every turn:

| Before | This plugin |
|---|---|
| Rules live in `AGENTS.md` / a skill and stop working when the model does not read them | A host-level `systemPrompt.section` is present every step of every session, with no load step to forget |
| The system `todo_write` list is overwritten each turn and progress is lost | Authoritative state lives in the global `_todo/` files and survives sessions and compaction |
| Context exists only in conversation history and disappears after compaction | `todo_checkpoint` / `todo_note` write conclusions and next steps into `_todo/context/`, and a snapshot is injected on every prompt assembly |
| The model has to assemble shell commands itself | 18 native tools with schema validation and readable errors |

The ledger format is plain Markdown, so external tools can read and write the same ledger; the
bundled reader only needs the files this plugin writes.

The ledger scaffold follows the caller's choice: `todo_init` and `todo_add` accept an optional
`language` (`en` or `zh`), and the plugin writes the chosen form for the files of that ledger. It
defaults to English, so a caller outside a Chinese-speaking locale always gets an English ledger.
Both written forms are read, so a ledger written in either language — including one created by an
earlier version — keeps working, and content inside the sections is free-form.

## Register before implementation

When a ledger exists, the prompt instructs the agent to reuse a matching task or call `todo_add` for substantive new work requested by the user before editing deliverables, changing configuration, or running state-changing commands. Register the requested outcome, not each implementation step. Brief read-only scope inspection may come first; trivial Q&A and read-only checks need no task. Unclear scope calls for clarification, not an invented task. Historical checkpoints and inferred follow-ups do not authorize new work. Missing ledgers are initialized only when the user asks or confirms.

This is prompt guidance, not a runtime execution block or automatic task-creation mechanism.

## Requirements

DeepSeek Harness `0.1.0`–`0.2.x` and Node `>= 22`. Nothing else: no dependencies, no build step, no
install script.

## Install (manual)

Choose one:

**Human**: copy this directory to `$HOME/.dsh/profiles/<profile>/node_modules/dsh-lanes`,
then append this row to the profile's `cordis.patch.yml`:

```yaml
- insert:
    - id: lanes
      name: './lib/index.js'
```

**Agent**: run `plugin_manager install_bundle --target "<path-to-plugin>"`.

### Install from Git

When the repository root is the package (it contains `package.json` and `dsh.bundle`), install it
directly from its Git URL:

```powershell
plugin_manager install_bundle --target "git+https://github.com/qiyuxi24/dsh-lanes.git"
```

The same operation is available to humans through the Web plugin page ("Add plugin") or the CLI:

```powershell
dsh plugin --profile <profile> add "git+https://github.com/qiyuxi24/dsh-lanes.git"
```

### Install from npm

The package is named `dsh-lanes`, so once it is on npm the name alone installs it:

```powershell
plugin_manager install_bundle --target "dsh-lanes"
```

```powershell
dsh plugin --profile <profile> add dsh-lanes
```

Tarball URLs are accepted too. To update, remove and reinstall, or wait for a new release.

After installation, every new session carries a `[lanes · cross-session tasks and context (injected by dsh-lanes)]`
prompt section, and the tool list gains:

`todo_context / todo_list / todo_add / todo_describe / todo_edit / todo_material / todo_schedule / todo_profile / todo_show / todo_status / todo_complete / todo_archive / todo_remove / todo_note / todo_checkpoint / todo_snapshot / todo_doctor / todo_init`

The host-side half is loaded at start-up, so restart DSH after installing or updating; the sidebar
panel is plain client JavaScript and appears after a page refresh.

## Layout

Inside the ledger root (the directory that contains `_todo/`; a ledger that already keeps `todo/` keeps working, the plugin accepts either name):

```
_todo/
├── todo.md              queue: `- [status] slug`
├── tasks.md             index: `- [status] **slug** — title → [details](tasks/slug.md)`
├── tasks/<slug>.md      details: goal / subtasks / acceptance / progress / blockers / files
├── archived/<slug>.md   completed + ## Delivery record (includes the sign-off quote)
├── schedule.md          timetable entries (todo_schedule); not tasks, no status
├── profile.md            long-term goals and weights (the judge for derived importance), scoring, behaviour switches
├── AGENTS.md            directory notes generated by todo_init
├── materials/           material references grouped by day
│   └── YYYY-MM-DD.md    written by todo_material; target files and conversation bodies are not copied
└── context/             added by this plugin
    ├── now.md           current goal / next step / key files (overwritten by todo_checkpoint)
    └── log.md           append-only log (automatic tool trace + todo_note)
```

States are `todo` / `doing` / `blocked` / `review`; there is no `done`. `review` means work is
finished and waiting for the owner's sign-off. Closing a task requires both `evidence` and
`signoff` (the owner's own words); neither may be omitted. This is a hard rule of the todo ledger
workflow.

## How it works

```mermaid
flowchart LR
  subgraph host["DSH host"]
    prompt["system prompt assembly"]
    tools["native todo_* tools"]
    cli["lanes-context CLI"]
  end
  subgraph plugin["dsh-lanes"]
    section["prompt section + snapshot"]
    store["lib/store.js"]
    reader["lib/context-reader.js"]
    format["lib/format.js<br/>EN/ZH templates + alias table"]
  end
  subgraph repo["ledger root"]
    files["_todo/<br/>todo.md · tasks.md · tasks/*.md<br/>archived/ · context/now.md · context/log.md"]
  end
  prompt --> section
  section -->|reads| store
  tools --> store
  cli --> reader
  reader --> store
  store -->|reads and writes| files
  store --> format
```

The prompt section is assembled from the ledger, not stored in it: every prompt gets a fresh
snapshot, so a stale session cannot revive a stale task list.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> todo: todo_add
  [*] --> blocked: todo_add + depends_on
  blocked --> todo: every predecessor completed
  todo --> doing: todo_status / todo_note state
  doing --> blocked: todo_status + blocker_cause
  blocked --> doing: todo_status
  doing --> review: work finished, awaiting sign-off
  todo --> review: todo_status
  review --> archived: todo_complete + evidence + signoff
  todo --> archived: todo_archive + reason
  doing --> archived: todo_archive + reason
  archived --> [*]
```

There is no `done`. A predecessor in `review` does not unblock a dependent — only `todo_complete`
does.

```mermaid
flowchart TD
  snapshot["injected snapshot<br/>totals · review and blocked · doing progress<br/>now.md · last 3 log summaries with refs"] --> overview["todo_context overview<br/>tasks.total · log.total · revision"]
  overview --> tasks["action: tasks"]
  overview --> logs["action: logs (limit, cursor)<br/>ref · time · summary"]
  overview --> task["action: task slug"]
  overview --> checkpoint["action: checkpoint"]
  logs --> log["action: log, ref #N<br/>that one entry in full"]
```

The same actions exist as `lanes-context` subcommands (`overview`, `tasks`, `task`, `checkpoint`,
`logs`, `log`). Nothing returns the whole log by accident: the index is bounded, and a full entry
needs its ref.

```mermaid
flowchart LR
  init["todo_init / todo_add<br/>language: en or zh, default en"] --> langfile["_todo/context/language"]
  langfile --> tmpl["template(lang)"]
  tmpl --> written["headings · placeholders · index link label<br/>· delivery record fields"]
  written --> files["ledger files"]
  alias["alias table<br/>EN + legacy ZH"] --> read["snapshot · reader · CLI"]
  files --> read
```

## Tools

| Tool | Purpose |
|---|---|
| `todo_list` | List tasks and states (optionally filtered); call it before starting work |
| `todo_show` | Show one task's details |
| `todo_add` | Create a task (unique kebab-case slug); accepts an optional `description` — the one-line label the panel shows instead of the title — optional `urgency` / `importance` scores (0–100 floats) for the matrix view, the effort estimates `effortHuman` / `effortAi` (focus hours) plus `aiDoable` that drive the derived urgency, and `goals` (ids from `profile.md`) that drive the derived importance |
| `todo_edit` | Change a task's scheduling metadata in place — `line`, `deadline`, `judge`, `urgency`, `importance`, `effortHuman`, `effortAi`, `aiDoable`, `goals`, `files`, `title`, `milestones` (the whole node list, each `{date, title, done}`) and the human `priority` override. Pass only the fields that change and `null` to clear one. This is the write path for a deadline that moved, a lane that got reclassified, a matrix score that changed, an effort estimate you now know better, a task that now serves a different goal, or a long task's milestones; hand-editing `tasks/<slug>.md` desyncs the index |
| `todo_describe` | Change only that label (the task's `description`): rewrites the frontmatter field and the `tasks.md` index row so the panel picks it up on the next read; slug, state and `depends_on` are untouched |
| `todo_material` | `add` / `list` / `remove` dated material references; the material date is independent of task deadlines, with an optional task slug, ledger-relative local paths, and HTTP/HTTPS links only |
| `todo_schedule` | `list` / `add` / `remove` recurring and one-off timetable entries (course, meeting, exam, event, block) stored in `_todo/schedule.md`. A schedule entry is not a task: it has no status and nothing to accept |
| `todo_profile` | Read or update `_todo/profile.md` — the owner's About, weighted goal table (the judge for derived importance), Creed, the `Scoring` coefficients (goal factor, leverage cap, unlinked score, quadrant splits, focus hours, urgency curve), and the `Behavior` switches (`injectPrompt`, `includeSnapshot`, `deadlineAlarm`, `alarmDays`, `maxSnapshotChars`). Omit every field to read; passing `goals` / `creed` / `about` / `scoring` / `behavior` replaces only that section. The same file is editable from the panel's gear (Settings, a full page) and from the dsh-lanes section in DSH's own Settings dialog |
| `todo_status` | Change state and sync the task frontmatter, index, and queue |
| `todo_complete` | Close and archive a task; requires `evidence` + `signoff` |
| `todo_archive` | Abandon a task; additionally requires `reason` |
| `todo_remove` | Delete one entry outright — active or already archived — from the queue, the index and disk; requires `reason`. Nothing is kept, so prefer `todo_complete` or `todo_archive` when the work needs a record |
| `todo_note` | Append to `context/log.md`; with `slug`, insert at the end of that task's `## Progress` section (the placeholder is removed on first write); with `state`, advance the state machine in the same call |
| `todo_checkpoint` | Overwrite `context/now.md`: current goal / next step / key files |
| `todo_snapshot` | Read-only: return the snapshot that would be injected into the prompt (check whether the ledger is stale). It honours the `Behavior` switches: with prompt injection off it says so instead of returning a snapshot; with the snapshot off it says only the rules are injected; with the alarm off it drops the deadline board |
| `todo_context` | Bounded reads for progressive disclosure: `overview` first, then `logs` (summaries with stable refs and a cursor), `log` (one entry in full), `task`, or `checkpoint` |
| `todo_doctor` | Two-way consistency check; returns errors and warnings |
| `todo_init` | Create the `_todo/` skeleton (only when the user asks) |

Every tool accepts an optional `root`, so it can work on a ledger other than the global one:

`todo_doctor { root: "<ledger-root>" }`.

## Dated materials and source conversations

`todo_material` attaches a file or link to an explicit `date`, defaulting to today. Do not substitute a task's `updated` day for the material date, and do not conflate that date with its `deadline`. Each record holds a title, target, optional note, optional task slug, creation time, and optional source session. The target remains in place; the daily file is only an index.

When DSH exposes the current execution session id, new tasks and materials capture it automatically as `sourceSession`. Existing tasks without that optional frontmatter field remain valid, and a ledger without a materials directory projects an empty material list. Removing a material reference never deletes its target file.

## Command line

The package installs a `lanes-context` binary for scripts, editors, and agents that prefer a shell
over a tool call. It prints compact text by default; `--json` prints the same envelope the tool
returns.

```powershell
lanes-context --action overview --root <ledger-root>
lanes-context --action logs --limit 5 --root <ledger-root>
lanes-context --action log --ref "#42" --root <ledger-root>
lanes-context --action task --slug <slug> --root <ledger-root>
lanes-context --action checkpoint --root <ledger-root>
```

`--action` is one of `overview` / `tasks` / `task` / `checkpoint` / `logs` / `log`. Exit codes:
`0` success (a missing ledger also exits `0` and reports it), `1` inconsistent ledger or internal
error, `2` invalid arguments. `--root` defaults to the global ledger at `$DSH_HOME/lanes`; pass it to
read a different ledger.

The binary and the tool share one implementation, so both apply the same bounded-detail rules: no
command returns the whole log by accident.

## Sidebar panel

<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/sidebar-panel.png" width="420" alt="The calendar tab: a month grid with lunar dates, lane-coloured deadline dots and a Month / Week / Timeline switch">

The plugin also serves a sidebar panel for the global ledger: it can accept a review task, edit a
task, and create one through the same writers the tools use. It is opt-in: nothing is injected into the layout until a user opens the panel from the
right sidebar's guide capsule (named after the plugin); it then renders as a sidebar tab.

Three views share one tab strip, and a gear at its end opens the settings page:

| View | What it shows |
|---|---|
| **Calendar** (default) | One calendar surface with a **Month / Week / Timeline** switch, like Google Calendar or Outlook. **Month**: solid coloured dots are task deadlines, coloured by lane; hollow dots are timetable entries, so a teaching week never looks like a deadline week. Each cell also carries the lunar date, solar term or festival. Click a day for that day, Shift-click to extend a range; double-click opens the full day page. Clicking the month title zooms out to the year grid (twelve months, year arrows); picking a month zooms back into it. The agenda under the grid lists that day's tasks, materials **and classes** (time, title, room). **Week**: a timetable grid, Monday–Sunday as columns, hours down the side. Each class is a block sized by its real start and end minutes (a 08:10–09:50 class is 100 minutes tall and starts 10 minutes below the 08:00 line), each course keeps its own accent colour (a stable hash of the title), cards show `名称@地点`, the header shows the term week number when `termStart` is set, today's column is tinted, overlapping classes take side-by-side lanes, and tasks due that week sit in an all-day strip with a `⚑` flag; a separate **Due** band under the strip lists that week's deadlines, and a deadline that carries a time also draws a labelled point on that column's hour axis. The axis widens to whatever hours the week actually uses. Public holidays cancel that day's classes and are labelled in the column header. **Timeline**: long tasks as horizontal tracks on a scrollable canvas with a month ruler across the top, one row per task that has a milestone or a deadline, a line from its first node to its deadline, milestones as nodes (filled = done, red = overdue), a marker on the deadline and a full-height "today" line. |
| **All** | The status board: `doing`, `todo`, `review`, `blocked`, each with a count and an accept button on review rows. A row with milestones also shows `done/total`. Clicking a row opens the task's board. |
| **Matrix** | The Eisenhower view: a scatter of every active task on urgency (x) and importance (y), both 0–100 floats, split at 50 into four quadrants (urgent & important, important only, urgent only, neither). Each dot is one task; clicking it opens a detail card with an **Edit** action that opens the same task editor and a hide/restore action that sets `matrixHidden`, so a point can leave the plot without leaving the ledger; a `Show N hidden` control reveals them again. A task with `effortHuman` set gets its urgency **derived** from the focus hours left against that estimate and `effortAi`: with plenty of time the human pace dominates, as the deadline closes the AI shortcut takes over, and an overdue task pins to 100. `aiDoable: false` (exams, vivas, interviews) removes the AI shortcut. Importance is not typed in either: it is judged against `_todo/profile.md` — the owner's own long-term goals and weights — so a task inherits the weight of the highest goal it is linked to, plus a small bonus for how many tasks depend on it. Both derivations are deterministic policies with no model call, so a score never drifts between sessions. Tasks with no estimates or no goal links fall back to the deadline/lane heuristic. |

<p>
<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/all-tab.png" width="320" alt="The All tab: four collapsible status groups with counts, milestone progress on rows, and an Accept button on the review row">
<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/matrix.png" width="320" alt="The Matrix tab: a four-quadrant scatter with a count per quadrant and one dot per active task">
</p>

- The gear at the end of the tab strip opens **Settings** as a full page in place of the views, not a floating dialog; its back control returns to the view that was open. The page has four tabs — **Goals** (the goal table on its own, not flattened beside the rest), **Scoring** (About, Creed and every coefficient, including the three urgency-curve ones that used to be tool-only, with a reset to the Host's built-in values), **Behaviour** (inject the prompt section at all; include the per-turn snapshot; include the deadline alarm; how many days ahead the alarm reaches; the snapshot character cap) and **Data** (the ledger root with a reload action). Behaviour switches are read on the Host at prompt time, so they apply from the next turn without a restart. Saving writes `/lanes/profile`, the same handler `todo_profile` uses. The same page also registers as a **dsh-lanes** section in DSH's own Settings dialog, so the parameters are reachable without opening the sidebar panel.
- Clicking a task — a row on **All**, a row in a day's agenda, or a track in the calendar's **Timeline** mode — opens that task's **board** as a full page, because a task is more than its edit form. The board shows its state, lane, deadline (with the time when set), days left, priority and goals; a one-line timeline from its first node to its deadline; its milestone checklist (tick a node without leaving the board); its **resources** — a web link, a local-file reference or a DSH conversation, added and removed in place; and the read-only progress log. Its header carries the actions that make sense for a task: change status, copy the slug, open the source conversation, and **Edit**. A resource is a route, not a copy: a link is stored as a URL, a file as a ledger-relative path (no traversal), a conversation as a session id, so the board never duplicates the material it points at. The **Edit** page holds title, description, status, lane, deadline **and optional time**, judge, priority override, urgency, importance, effort estimates, AI-doable, `matrixHidden`, goal tags and related files, plus the body sections Goal / Subtasks (as real checkboxes) / Acceptance / Blocker, a milestone row per node, and the read-only Progress log. Saving goes through `todo_edit`, `todo_status` and the section writer, so the index and queue never drift from the files; a task's `slug` is fixed once created. The `+` beside the gear creates a new task.
- A long task keeps its nodes inside itself: a `## Milestones` section of `- [ ] YYYY-MM-DD title` lines.
  A milestone can be ticked independently without changing the task's own state; the board row and the agenda
  row carry `done/total`, the per-turn snapshot names only the nearest pending node (so a weekly lab
  report does not flood the deadline board), and the calendar's Timeline mode draws them.
- A deadline may be a day (`YYYY-MM-DD`) or a day and a minute (`YYYY-MM-DD HH:mm`); the day part still
  drives every calendar cell, range and priority decision, and only the week grid and the board use the
  time.
- Ordering on the board is fixed: `doing` first, then `todo`, `review`, `blocked`; an empty section still shows.
- The panel writes only through `todo_edit` / `todo_status` / `todo_add` and the section writer, the same
  functions the tools call; it never edits the markdown itself. Polling runs only while the panel is visible
  (every 5 s), so a closed or backgrounded tab costs nothing.
- When the global ledger has no `_todo/` yet, or the ledger files disagree, the panel says so instead
  of guessing. Run `todo_doctor` to repair the latter.
- The month grid follows the WAI-ARIA grid pattern with a roving tabindex: one day is the tab stop, arrow keys move focus by a day or a week, Home/End jump to the week's bounds, PageUp/PageDown move a month (a year with Shift), and Enter/Space select the focused day (Shift+Space extends the range). Moving focus never changes the selection. Clicking the month title opens a month picker; Escape closes it.
- Tasks and materials with a source expose a **Source** button that calls DSH's public `sessions.open(id)`. The button is disabled on hosts without that service; no private DOM selector or guessed URL is involved. HTTP/HTTPS materials open directly, while local paths remain references. Materials are grouped by their own `date`, independent of task deadlines.

Each row under `review` carries an **accept** action. Accepting a review task from the panel archives
it through the same path as `todo_complete`, recording the panel click as both the evidence and the
sign-off (`accepted from the ledger panel at <ISO timestamp>`). Only `review` tasks can be accepted
this way; any other state is refused with an inline error rather than an alarm.

### Floating panel

A book launcher below the composer opens a movable, resizable Todo Ledger floating panel. Drag
its header to move it and drag the bottom-right grip to resize it. It is an additional way to view
the ledger; the original right-sidebar panel remains available, and it renders the same panel — tab
strip, views and settings page — inside a window whose header names it. The floating panel's labels
follow the host locale. Every surface, border and state colour comes from the host theme tokens, so the
window follows the active theme — light, dark or a custom one — instead of carrying its own palette.

<img src="https://raw.githubusercontent.com/qiyuxi24/dsh-lanes/main/assets/floating-panel.png" width="360" alt="The floating ledger window: the header used to drag it, the status counts, and the bottom-right grip used to resize it">

Each status group is collapsible: click a group header to fold it. Clicking a status count expands
that group and scrolls its header to the top of the list, which is how a long queue stays
navigable. Only the task list scrolls; the counts row and the footer stay put.

The panel reads the same global ledger from every session and every workspace, so switching sessions
shows the same tasks rather than a different repository's list. Returning focus to the window re-reads
the ledger, and the floating panel follows the session in front so its **Source** links resolve against
the conversation it is currently shown in.

The viewport-clamped box (position plus size) is saved in browser local storage and restored when
the panel opens again. Visibility and ledger content are not saved there: opening the panel reads
the current ledger rather than restoring a previous view.

The panel talks to five host routes; only the projection is read-only:

| Route | Purpose |
|---|---|
| `/lanes/projection` | The global ledger projection (read-only) |
| `/lanes/complete?slug=<slug>` | Accept one `review` task |
| `/lanes/profile` (GET) / `/lanes/profile` (POST) | Read the profile, its defaults and the ledger root; save the profile |
| `/lanes/task?slug=<slug>` (GET) / `/lanes/task` (POST) | Read one task; save its metadata, status and body sections |
| `/lanes/task-create` (POST) | Create a task through `todo_add` |

The panel appends `?sessionId=<id>` to the projection and complete calls so a host log can tell which
session asked; the server ignores it, because there is one ledger per machine.

A host restart is required after installing or updating the host-side code; the panel itself is plain
client JavaScript shipped by the package, so it needs no build step and appears after a page refresh.

## Task dependencies

Tasks can wait for other tasks. Pass `depends_on` (a list of slugs) to `todo_add`, and the task is
created `blocked` with `blocker_cause: dependency` until every predecessor is **formally completed**.
If the predecessors are already completed, the task is created as `todo` straight away.

```mermaid
graph LR
  spec["Design the API contract<br/>todo"] --> impl["Implement the endpoint<br/>blocked"]
  spec --> form["Wire the form to it<br/>blocked"]
  impl --> notes["Draft the release notes<br/>blocked"]
  form --> notes
  legacy["Migrate the legacy config loader<br/>blocked, manual"]
```

Completing `spec` promotes `impl` and `form` to `todo` in the same call. `notes` stays blocked until
both of its predecessors are completed — one is not enough. `legacy` has no predecessor: its
`blocker_cause: manual` means nothing unblocks it automatically.

- **Completion only.** A predecessor in `review` does not count; neither does an archived task that
  was dropped instead of completed. Only `todo_complete` — or the panel's accept — unblocks.
- **Validated at creation.** Unknown, already-dropped, self-referential and circular predecessors are
  rejected, as is a `dependency` blocker with no predecessor.
- **Repairable.** `todo_doctor` reports dependency fields that disagree with the archives.

## How context survives

1. On each system-prompt assembly the plugin resolves the global ledger root (`$LANES_ROOT`, else
   `$DSH_HOME/lanes`) and injects, in this order:
   - **Root** and **Ledger last written: N ago** (the mtime of `tasks.md`);
   - **Accounting**: which `todo_*` write came last this session, and how many tool calls and
     write-class operations happened since; at 3 or more writes it adds a ⚠ telling the agent to
     update the ledger before doing more work;
   - **Task totals** (four states), then the **[Deadline board]** — up to 8 overdue or
     within-`alarmDays` deadlines with the lane and days left, marked `(raise this in your reply)`;
   - **[Next milestone]** — the nearest pending milestone of each task inside a 14-day horizon, at
     most 3 lines, so a weekly lab report does not flood the deadline board;
   - **[Lane D]** — how many no-judge tasks exist against the cap, and whether there is room;
   - **Awaiting review** (with `(Nd)` days waiting) and **Blocked** slugs;
   - **Progress of doing tasks** (up to 6): the last real line of the task's `## Progress` section
     (≤80 chars) and its blocker, if any; a state unchanged for 2+ days is marked
     `(state unchanged for Nd)`; template placeholders are filtered out;
   - The goal and next step of `context/now.md`, and the last 3 log entries with their refs.
2. At every turn end (`agent/turn-stopping`) the plugin counts write-class operations per **turn
   boundary**. At 3 or more it appends a factual log entry (tool calls / writes / state changes)
   without inventing semantics. If the turn only wrote notes and never advanced a state, the entry
   says the state machine did not advance. It deliberately does **not** measure from the last
   `todo_*` write, because a final `todo_note` would reset the counter and hide a turn that edited
   many files but left a single note.
3. `todo_checkpoint` records conclusions, not long excerpts; `todo_note` records small findings;
   writes append a trace automatically.
4. After compaction, a new session, or a DSH restart, the next prompt still carries the snapshot,
   so work can continue.
5. Without a `_todo/` directory the plugin only injects the rules and mentions `todo_init`; it never
   creates the directory on its own.

> The unsolved half: the semantic summary is still written by the model. The plugin turns "the
> ledger is stale" into a visible fact and a ⚠ instead of inventing conclusions for the model.

## Configuration

This row in `cordis.patch.yml` can be adjusted:

```yaml
- id: lanes
  name: './lib/index.js'
  config:
    root: "<ledger-root>"              # optional: pin the ledger root (the dir holding `_todo/`)
    sectionOrder: 180                  # prompt section order, default 180
    maxSnapshotChars: 4000             # snapshot size limit, default 4000
```

Without `root`, every session uses one global ledger at `$DSH_HOME/lanes` (`$LANES_ROOT` overrides
it; `~/.dsh/lanes` when `DSH_HOME` is unset). The working directory no longer matters.

### Upgrading from `dsh-rails`

Releases up to `0.5.1` shipped as `dsh-rails` and kept the ledger in `$DSH_HOME/rails`. Nothing is
moved on upgrade: an existing `$DSH_HOME/rails` ledger is found and used, and no empty `lanes`
directory is created beside it. `$RAILS_ROOT` is honoured alongside `$LANES_ROOT`, `/rails/*` routes
became `/lanes/*`, and a floating-panel position saved under the old storage key is restored once and
then rewritten under the new one. To relocate the ledger, stop DSH, rename the directory, and start
again — or point `root` at the new location.

## Verification

No dependencies and no build step; the tests are plain `node` scripts and run without DSH.

```powershell
npm test                 # or: node test/all.mjs — runs every test/*.mjs
node test/smoke.mjs      # one file
node bin/lanes-context.mjs --action overview   # read-only CLI smoke
npm run preflight        # release gate: version, changelog, files, metadata, no personal paths, clean tree
```

`npm publish` runs `prepublishOnly` = `npm test && npm run preflight`, so a bad version, a missing
CHANGELOG entry, a stray machine path or an uncommitted tree blocks the release instead of shipping.

Coverage: prompt section registration and snapshot rendering, the schemas of all 18 tools, the full
init → add → status → note → checkpoint → doctor → complete/archive flow, and rejection of a close
without `signoff`; `depends_on` promotion, `todo_edit` metadata, dated materials, the schedule layer,
panel accept, the panel projection, the five `/lanes/*` routes, milestone and resource parsing/sections,
the task detail/save/create bridge, and the per-turn "next milestone" line. The panel tests drive the
sidebar with a re-rendering React shim: `calendar.mjs`, `tabs.mjs` and `keyboard.mjs` cover the month
grid, the three views and range selection (month, week and timeline live in one tab, switched in place), and the grid's keyboard model with the month picker, the
"+N" overflow marker and the relative day label; `editor.mjs` covers the task board, the timeline tracks and the task
editor's load/save/create round-trip; `floating-panel.mjs` covers the floating window.

Tests only ever write to `$LANES_ROOT` fixtures, never the global ledger.

## Uninstall

```powershell
plugin_manager remove_bundle --target dsh-lanes
```

The plugin removes only its own registrations; the `_todo/` directory (including `context/`) is left
untouched.
