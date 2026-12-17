# Panel

The plugin serves a sidebar panel for the global ledger. It accepts a review task, edits a task, and
creates one through the same writers the tools use, so the panel never edits the Markdown itself.

It is opt-in: nothing enters the layout until a user opens it from the right sidebar's guide capsule
(named after the plugin). It then renders as a sidebar tab.

Polling runs only while the panel is visible, every 5 seconds, so a closed or backgrounded tab costs
nothing.

## First run and finding tasks

On a machine with no ledger the panel is not a dead end: the empty state offers **Create ledger**,
which scaffolds `_todo/` through `POST /lanes/init` (the same helper `todo_init` uses) and follows the
page language for its templates. After that, the `+` in the toolbar creates the first task.

For jotting a task without opening the full form, `Ctrl/Cmd+K` (or the `+` button) opens the
**new-task form**: a one-line box such as `submit lab report #A @2026-12-20 !2h` fills the title plus,
optionally, lane, deadline and effort, then the same `/lanes/task-create` route saves it. The slug is
derived from the title; a collision is retried with a timestamp suffix.

Creating a task is deliberately short: the form asks for a **title** and three optional fields
(**lane**, **deadline**, **effort**), and folds everything else — description, status, repeat, judge,
kind, parent, priority, the hand-typed scores, goals — behind one **More options** toggle. `parent`
is a select over the live tasks, courses first, so a course/event link never needs a hand-typed slug.
Editing an
existing task opens the full form unfolded, because a task is more than the fields needed to create it.

All three views share **one** control row, in one order: a search box, status chips (all + `todo` /
`doing` / `review` / `blocked`), each carrying that status's count, and — on the calendar only — the
**Month / Week / Timeline** switch trailing at the end. The row is laid out identically on the three
views, so switching view never moves the controls under the pointer or changes the set you reach for;
the calendar used to open on a switch row with no search at all while the board opened on search and
chips, which is what made the three views feel like three different panels.

The box matches a task's title, slug, description or goals; filtering is client-side over the projection
already in memory, so it never writes to the ledger. The filter is real on every view it appears on — the
month grid, the week grid and the timeline all read the filtered list, so a filter that hid nothing would
be a filter that lied. An empty result shows its own message rather than a blank view. One status row is
all there is: a long queue is navigated by filtering to a status, not by a second row of badges.

## The three views

Three views share one tab strip, and a gear at its end opens the settings page. The strip is a group of
view buttons (`aria-pressed`), not an ARIA tablist: History and the day page are views without a tab,
and the views are not a single tab panel.

The footer shows the ledger root, when the panel last read it, and a refresh action; the panel polls
every 5 seconds while visible, so a silent poll is distinguishable from a stale one.

### Calendar (default)

One calendar surface with a **Month / Week / Timeline** switch, like Google Calendar or Outlook,
rather than three separate tabs.

**Month.** Solid coloured dots are task deadlines, coloured by lane; hollow dots are timetable
entries, so a teaching week never looks like a deadline week. Each cell also carries the lunar date,
solar term or festival. Click a day for that day, Shift-click to extend a range, double-click to open
the full day page. Clicking the month title zooms out to the year grid (twelve months, year arrows);
picking a month zooms back in. The agenda under the grid lists that day's tasks, materials and
classes with time, title and room — each task as the shared card, so its moves are available without
leaving the calendar. Drag a task's deadline dot onto another day to reschedule it — the drop re-saves
the deadline (keeping any time-of-day) through `/lanes/task`, no editor needed.

**Week.** A timetable grid, Monday to Sunday as columns, hours down the side. Each class is a block
sized by its real start and end minutes: a 08:10 to 09:50 class is 100 minutes tall and starts 10
minutes below the 08:00 line. Each course keeps its own accent colour from a stable hash of the title,
cards show `name@room`, the header shows the term week number when `termStart` is set, and today's
column is tinted. Overlapping classes take side-by-side lanes. Tasks due that week sit in an all-day
strip with a `⚑` flag, and a separate **Due** band under it lists that week's deadlines; a deadline
that carries a time also draws a labelled point on that column's hour axis. The axis widens to
whatever hours the week actually uses. Public holidays cancel that day's classes and are labelled in
the column header.

**Timeline.** Two readings of the same plan, because a ledger holds two different kinds of dated
thing and one shape cannot honestly draw both.

*Agenda (议程)* is the default. A date spine, grouped by week: one row per **event** — a task with a
milestone or a deadline — carrying the day and weekday, a lane-coloured mark (filled diamond for a
done milestone, hollow for a pending one, red flag for a deadline, small dot for a plain entry), the
title, the kind tags, and how far off it is (`in 3d`, `today`, `overdue 2d`). Past rows dim. A week
with nothing in it is stated once ("Nothing this week", or "{n} weeks with nothing") instead of
leaving an unexplained gap.

A task with **only timetable blocks** and no milestone or deadline has no moment to sit on — it is a
range ("this course runs all term"), not an event — so it does not take a row. Those tracks are
compressed into an **Ongoing** band under the agenda: one line each, with a progress rail showing how
much of the range has elapsed and how many days remain.

*By task (分任务)* is the gantt. Time runs left → right along a shared ruler, and each task is one row
with a pinned name rail. A bar spans its first → last node, milestone diamonds sit on the bar, the
deadline is a red flag, and today is a tinted column with a line and a cap in the ruler. A course can
own its readings and tests: a child track is indented under its parent's rail with a `↳` branch and a
child-count badge, and a parent that has no dated node of its own still appears as a group row.
Clicking a row expands its node list with an "open task" action. Partial bars carry a chevron at the
clipped edge.

Both modes share the toolbar: it switches the window (**2 weeks / 30 days / 3 months / all**), steps
to the previous or next window, returns to today, and zooms. A plan that fits about six weeks opens
on **All**; a longer plan opens on **30 days**, so the first screen stays readable. Drag across the
ruler to brush a block and zoom to it; `+` / `−` and **Fit** adjust the scale, and `Ctrl`/`Cmd` +
wheel zooms around today. The fixed windows are fitted to the panel width, so they never scroll
horizontally; **All** scrolls only when a plan is longer than the pixels can honestly show. The
footer legend names the diamond (milestone), the flag (deadline) and the small circle (class / entry).

The agenda is the default because of what a real ledger contains: dates are mostly single moments
(a deadline, a test) rather than overlapping projects, and a gantt of one-dot rows is mostly empty
canvas. The gantt is still there for the plan that genuinely has spans.

### All

The status board: `doing`, `todo`, `review`, `blocked`, each with a count, an Accept button on review
rows, and `done/total` on rows with milestones. Clicking a row opens the task's board.

Ordering is fixed: `doing` first, then `todo`, `review`, `blocked`. A section with no matching task is
hidden.

Every row is the **one task card** (see [The card](#the-card)): a lane dot and the description, a lane
pill, the slug and the relative due text (red when overdue), and the legal next moves for that state.
So the queue answers "which lane, how soon, what can I do" without opening a task. The status word is
left out here and only here, because the sections are already grouped by it. Accepting a `review` row
stops there: the click does not also open the task.

Above the sections sits **Next up**, read straight from the projection's `focus` field (importance ×
urgency ÷ effort left, top three) together with the `capacity` line for the coming week — the hours due
against the focus hours available, flagged when the week is over-booked. It is read-only and hidden
while a search or status filter is active, so a filtered board never shows a ranking for a different
list.

### Matrix

The Eisenhower view: a scatter of every active task on urgency (x) and importance (y), both 0 to 100
floats, split at 50 into four quadrants. Each dot is one task; clicking it opens the task card, in its
quadrant's colour, with the score and the reason importance was derived, an **Open** action (the task's
board) and a hide action that sets `matrixHidden`, so a point can leave the plot without leaving the
ledger. A **Show N hidden** control reveals them again.

Recurring things stay out of the plot by default: a task whose `kind` is `course`, `meeting` or
`block`, or that carries any weekly `## Schedule` rule, is derived as `recurring` and hidden from the
matrix (and the focus list) even if it never had `matrixHidden` set. A course or a shift repeats by
design, so it is not work you triage by urgency × importance; only one-off tasks and dated exams,
which carry a real deadline, belong here. Setting `matrixHidden: false` explicitly still forces a task
back in.

Neither score is typed in:

- **Urgency** is derived from the focus hours left against `effortHuman` and `effortAi`. With plenty
  of time the human pace dominates; as the deadline closes the AI shortcut takes over; an overdue
  task pins to 100. `aiDoable: false` (exams, vivas, interviews) removes the AI shortcut.
- **Importance** is judged against `_todo/profile.md`, the owner's own long-term goals and weights.
  A task inherits the weight of the highest goal it is linked to, plus a small bonus for how many
  tasks depend on it.

Both are deterministic policies with no model call, so a score never drifts between sessions. Tasks
with no estimates or no goal links fall back to the deadline and lane heuristic.

## The task board

Clicking a task, whether a row on **All**, a row in a day's agenda, or a track in the timeline, opens
its board as a full page, because a task is more than its edit form.

The board shows state, lane, deadline (with the time when set), days left, priority and goals; a
one-line timeline from its first node to its deadline; its milestone checklist, tickable without
leaving the board; its resources (a web link, a local-file reference or a DSH conversation, added and
removed in place); and the read-only progress log. Its header carries the actions that make sense for
a task: **Edit**, copy the slug, open the source conversation, and drop it.

Its action bar is the same `TaskActions` the list rows use, so the board and the queue can never offer
different moves for the same state. The moves are derived from the status, not hand-listed per surface:

| Status | Offered |
|---|---|
| `todo` | Start, Finish |
| `doing` | Pause, Finish |
| `review` | Accept, Reopen |
| `blocked` | Resume, Finish |

Finish moves the task to `review` rather than closing it. Nothing in the panel archives a task without
an `evidence` + `signoff` closure, so the shortest path from a finished task to a closed one still
passes through review and **Accept**, which is the owner's step.

A resource is a route, not a copy: a link is stored as a URL, a file as a ledger-relative path with
no traversal, a conversation as a session id. The board never duplicates what it points at.

The **Edit** page holds title, description, status, lane, deadline and optional time, repeat rule,
judge, priority override, urgency, importance, effort estimates, AI-doable, `matrixHidden`, goal tags
and related files, plus the body sections Goal / Subtasks (as real checkboxes) / Acceptance / Blocker, a
  milestone row per node, and the read-only progress log. Saving goes through `todo_update`
  and the section writer, so the index and queue never drift. A task's `slug` is fixed
once created. The `+` beside the gear creates a new task. A small line under the fields reports the
task's derived SMART readiness (`SMART 4/5 · missing: …`), so an under-specified task is visible
without being blocked.

Tasks and materials with a source expose a **Source** button that opens the originating conversation
through a public DSH service: `uiWorkspace.openSession(id)` on 0.3 and later, and the older
`sessions.open(id)` where that is what the host provides. The button is disabled when neither service
is present; no private DOM selector or guessed URL is involved.

## Milestones and deadlines

A long task keeps its nodes inside itself: a `## Milestones` section of `- [ ] YYYY-MM-DD title`
lines. A milestone can be ticked without changing the task's own state. The board row and the agenda
row carry `done/total`, the per-turn snapshot names only the nearest pending node so a weekly lab
report does not flood the deadline board, and the timeline draws them.

A deadline may be a day (`YYYY-MM-DD`) or a day and a minute (`YYYY-MM-DD HH:mm`). The day part still
drives every calendar cell, range and priority decision; only the week grid and the board use the
time.

## Accepting from the panel

Each row under `review` carries an **accept** action, and so does the task board of a `review` task, so
the sign-off is available where the owner is already reading the task. Accepting archives the task
  through the same path as `todo_close`. The row's action opens the task board, where a form asks for
two lines: **what you actually checked** and **your sign-off in your own words**. Both are written
verbatim into the delivery record. `POST /lanes/complete` refuses a request that carries neither (or
only whitespace) with `kind: "unsigned"`, so there is no path — tool, route or panel — that archives a
task with a signature the plugin wrote for itself. Only `review` tasks can be accepted this way; any
other state is refused with an inline error rather than an alarm.

A sign-off is never blind: the agent writes a **review request** (`review_request` on `todo_update`,
stored as the task's review section) saying what has to be accepted and how to check it. The review row
shows its first lines under the title, and the board shows it in full above the actions — with a
warning when it is missing. The editor can write one too.

## History

The clock in the toolbar opens **History**: every archived record, newest first, with its delivery
fields behind a tap (outcome, evidence, sign-off, leftover). It is not a black hole: each record has an
**Undo archive** button (`POST /lanes/task-restore`) that moves it back onto the board — a completed
task returns to `review`, a dropped task to `todo` — with the delivery record stripped, so an
accidental accept or drop is one click away from recovery.

Underneath the archive list sits **Removed (recoverable)**: entries `todo_remove` moved to `trash/`,
each with its reason and the day it was removed, and a restore action. Nothing in the ledger is
destroyed from the panel.

A task can be **dropped** from its board (a confirmation with a reason field appears first). The reason
is kept in the archive record — the agent later reads it as history, so it has to be the owner's words;
an empty reason falls back to `dropped from the ledger panel`. Dropping is a *soft* archive,
not a delete: the record moves to `archived/` and shows up in History, so a mis-click is recoverable.

## Data safety

The settings page's **Data** tab offers **Export JSON** (download the whole ledger as one JSON bundle
of file paths to contents) and **Back up now** (write a timestamped `context/backups/ledger-*.json`
next to the ledger). Both go through the host; nothing is stored in browser storage.

## Settings

The gear at the end of the tab strip opens **Settings** as a full page in place of the views, not a
floating dialog; its back control returns to the view that was open. Five tabs:

| Tab | Contents |
|---|---|
| **Goals** | The goal table on its own, not flattened beside the rest. Each goal carries `metric` and `target %` inputs, and its progress bar comes from the projection's `goalProgress` rollup (`done/total`, `actual% / target%`, and a `met` / `overdue` mark; `review` and archived count as done, a goal with no linked task reads 0%) |
| **Scoring** | About, Creed and every coefficient, including the three urgency-curve ones, with a reset to the Host's built-in values |
| **Appearance** | One row per colour role — status, lane, week-view schedule kind and matrix quadrant — each with the effective swatch, a dropdown of host theme tokens, a custom hex picker, and a reset back to the theme default |
| **Behaviour** | Inject the prompt section at all; include the per-turn snapshot; include the deadline alarm; how many days ahead it reaches; the snapshot character cap; and a **Prompt preview** |
| **Data** | The ledger root with a reload action, **Export JSON**, and **Back up now** |

Colours are theme tokens by default, so the panel follows light, dark and custom themes. An override is
written to the `## Colors` section of `_todo/profile.md` as a flat `role: value` map (for example
`lane.A: var(--dsw-alias-state-done-primary)`), and the projection carries it to the panel; a "custom"
row stores a hex value instead, which opts that one role out of theme-following.

Behaviour switches are read on the Host at prompt time, so they apply from the next turn without a
restart. Saving writes `/lanes/profile`, the same handler `todo_profile` uses. The same page also
registers as a **dsh-lanes** section in DSH's own Settings dialog, so the parameters are reachable
without opening the sidebar panel.

**Prompt preview** calls `GET /lanes/section`, which runs the *same* `sectionBody` the prompt section
uses, so the text shown is byte-for-byte what the model receives (rules + current snapshot), not a
lookalike. When injection is switched off it says so instead of showing a stale copy.

## The floating panel

A book launcher below the composer opens a movable, resizable floating window. Drag its header to
move it and the bottom-right grip to resize it. It is an additional way to view the ledger; the
right-sidebar panel remains available, and the window renders the same panel (tab strip, views and
settings page) inside a frame whose header names it.

Each status group is collapsible: click a group header to fold it. A long queue is navigated with the
status chips, which filter the list down to one status and show its count. Only the task list scrolls;
the toolbar, the filter row and the footer stay put.

The panel reads the same global ledger from every session and every workspace, so switching sessions
shows the same tasks. Returning focus to the window re-reads the ledger, and the floating panel
follows the session in front so its **Source** links resolve against the conversation it is currently
shown in.

The viewport-clamped box (position plus size) is saved in browser local storage and restored when the
panel opens again. Visibility and ledger content are not saved there: opening the panel reads the
current ledger rather than restoring a previous view. A position saved under the pre-rename storage
key is read once, then rewritten under the new one.

Every surface, border and state colour comes from host theme tokens, so the panel follows the active
theme (light, dark or a custom one) instead of carrying its own palette.

## The card

A task is drawn one way, wherever it appears. The panel used to show the same task as three different
objects depending on the tab you were in: the board's bordered row (radius 12, padding 10–12, a 55%
border, action buttons), the day agenda's borderless row (radius 10, padding 8–10, a 45% border, a
lane stripe, **no actions at all**), and the focus strip's bare line (radius 8, padding 5–8, no border,
no background, no lane, no actions). Same data, three shapes — so the queue looked like one product and
the agenda like another.

`TaskCard` is the only code that draws a task. It reads, top to bottom:

1. a lane-coloured dot, the description, an optional `done/total` for milestones, an optional aside
   (the matrix puts its quadrant pill here), and the `Source` action;
2. an optional note line — the matrix puts its score and effort rationale here, and never anything
   else does;
3. a `review` task's review request, when it has one;
4. lane pill, status word, slug on the left; relative due (red when overdue), extra actions, and the
   `TaskActions` move set on the right.

Two things stay configurable, and both are content rather than shape: `showStatus` (off on the **All**
board, whose sections already group by status) and `compact` (on where the card sits inside another
card — the focus strip, and the reference rows for materials and classes, which reuse the same surface).
The whole card is one click target and one keyboard target: Enter or Space opens the task, and every
action inside it stops propagation so acting never also opens it.

## One idea, one primitive

The panel once drew the same four ideas several times over: five separate "small mutually-exclusive
choice" rails (view tabs, calendar mode, the settings tabs, the timeline window/mode/zoom groups) with
five sets of radius, padding, weight and border, and four full-page headers whose title sizes had
drifted to 14 / 15 / 15 / 18px. Nothing compared them, so they diverged, and the panel read as a pile
of windows rather than one surface.

Each idea now has exactly one implementation, in `client.js`'s `§views-primitives` section, and every
call site uses it:

| Primitive | What it is | Where it is used |
|---|---|---|
| `Segmented` | A rail of mutually-exclusive choices, `aria-pressed`, one shared surface | The three view tabs, the calendar Month/Week/Timeline switch, the settings tabs, the timeline window and mode switches |
| `Chip` | A loose filter pill with an optional count, clearing back to `all` | The status filter on every view with a task list |
| `TaskCard` | The one way a task is drawn: lane dot, description, lane pill, status, slug, relative due, the legal next moves | The **All** board, a day's agenda, the focus strip, and the matrix's detail card |
| `ViewHeader` | Back control, title, optional subtitle, actions pushed right | The task board, the editor, History, Settings and the day page |
| `TaskActions` | The legal next moves for a task's current state | List rows, the day agenda, the task board |

The three timeline zoom buttons are deliberately *not* a `Segmented`: out / fit / in are three actions,
not a choice with a selected member. They still paint on the same rail and use the same button style,
which is what makes that toolbar read as one row.

`test/panel-primitives.mjs` renders these through the real panel rather than grepping the source, so
"every state offers a legal next move" is checked by running the state machine, not by trusting the
table above.

## Host routes

The panel talks to nineteen host routes; only the projection, the archive read, the export, the section preview, the resource probe/preview and the profile read are read-only:

| Route | Purpose |
|---|---|
| `/lanes/projection` | The global ledger projection (read-only) |
| `/lanes/complete?slug=<slug>` | Accept one `review` task |
| `/lanes/profile` (GET / POST) | Read the profile, its defaults and the ledger root; save the profile |
| `/lanes/task?slug=<slug>` (GET) / `/lanes/task` (POST) | Read one task; save its metadata, status and body sections |
| `/lanes/task-create` (POST) | Create a task through `todo_add` |
| `/lanes/init` (POST) | Scaffold the ledger for the first-run **Create ledger** button (same helper as `todo_init`) |
| `/lanes/archive[?slug=<slug>]` (GET) | List archived records, or read one (read-only) |
| `/lanes/task-drop` (POST) | Drop a task into `archived/` (recoverable), with a reason |
| `/lanes/task-restore` (POST) | Undo an archive: move the record back onto the board |
| `/lanes/search[?scope=&q=]` (GET) | Read-only full-text search over active and archived task bodies |
| `/lanes/templates[?lang=]` (GET) | The built-in task templates (weekly report / lab report / retro) |
| `/lanes/export` (GET) | The whole ledger as a JSON bundle (read-only) |
| `/lanes/ics` (GET) | A subscribable iCalendar feed of deadlines and timetable occurrences (`text/calendar`, read-only) |
| `/lanes/backup` (POST) | Write a timestamped backup under `context/backups/` |
| `/lanes/section` (GET) | The exact prompt section the host injects for this ledger (read-only preview) |
| `/lanes/resource-probe` (POST) | `stat` a task's path resources: exists / type / size (read-only) |
| `/lanes/resource-preview?slug=&target=` (GET) | Render one path resource: text as JSON, an image streamed with its content type (read-only) |
| `/lanes/resource-open` (POST) | Hand a **registered, existing** path resource to the OS default app |

The panel appends `?sessionId=<id>` to the projection and complete calls so a host log can tell which
session asked; the server ignores it, because there is one ledger per machine.

When the ledger has no `_todo/` yet, or the files disagree, the panel says so instead of guessing.
Run `todo_context { action: "doctor" }` to repair the latter.

The month grid follows the WAI-ARIA grid pattern with a roving tabindex: one day is the tab stop,
arrow keys move focus by a day or a week, Home/End jump to the week's bounds, PageUp/PageDown move a
month (a year with Shift), and Enter/Space select the focused day (Shift+Space extends the range).
Moving focus never changes the selection. Clicking the month title opens a month picker; Escape
closes it.

## Development note

The panel is plain ESM shipped by the package and loaded by the host as-is: no bundler, no transpile
step, no CSS framework. A host-side change needs a DSH restart; a `client.js` change needs a page
refresh.
