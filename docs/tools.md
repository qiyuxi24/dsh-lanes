# Tools

The plugin registers 21 `todo_*` tools and one read-only command line over the same implementation.
Everything reaches the ledger through these; the Markdown is never hand-edited. Each task's own file is
the single source of truth — `tasks.md` and `todo.md` are generated indexes rebuilt from it.

## The tools

| Tool | Purpose |
|---|---|
| `todo_context` | Bounded reads for progressive disclosure: `overview` first, then `logs` (summaries with stable refs and a cursor), `log` (one entry in full), `task`, or `checkpoint` |
| `todo_list` | List tasks and states, optionally filtered. Call it before starting work |
| `todo_show` | Show one task's details |
| `todo_add` | Create a task with a unique kebab-case slug |
| `todo_describe` | Change only the one-line label the panel shows |
| `todo_edit` | Change scheduling metadata in place |
| `todo_status` | Change state; the index and queue rows are regenerated from the task file. Moving to `review` should carry `review_request` |
| `todo_complete` | Close and archive a task; requires `evidence` and `signoff` |
| `todo_archive` | Abandon a task; additionally requires `reason` |
| `todo_remove` | Move one entry to `trash/`, active or archived, with the reason; recoverable with `todo_restore` |
| `todo_restore` | Undo a closure or a removal: put an archived or removed entry back on the board |
| `todo_material` | `add` / `list` / `remove` dated file and link references |
| `todo_profile` | Read or update the owner's goals, creed, scoring and behaviour switches |
| `todo_schedule` | `list` time blocks (a task's `## Schedule` rules ∪ the legacy cache); `add` / `remove` still write the legacy cache |
| `todo_note` | Append to the log, and optionally to a task's progress section |
| `todo_alarm` | `ack` silences the deadline alarm for one slug or `all` for N days; `list` shows what is alarming and what is silenced |
| `todo_checkpoint` | Overwrite the current-goal file |
| `todo_doctor` | Two-way consistency check |
| `todo_snapshot` | Read-only: the snapshot that would be injected right now |
| `todo_review` | Read-only: a trailing-window periodic review (completed / dropped / created, per-day / per-lane / per-goal, overdue / due soon / stalled) as raw data for a weekly or annual report |
| `todo_init` | Create the `_todo/` skeleton, only when the user asks |

### `todo_add`

Takes a short `title` (the task name) and an optional `description` (the detailed text shown below the
title), optional `urgency` and `importance` scores (0 to 100 floats) for the matrix view, the effort estimates
`effortHuman` and `effortAi` in focus hours plus `aiDoable` that drive the derived urgency, `goals`
(ids from `profile.md`) that drive the derived importance, `depends_on` (a list of slugs), and
`repeat` (`daily` / `weekly` / `monthly`) that makes the task recurring: when it is completed, the
next instance is created automatically with the deadline advanced by that rule. A task may also carry
optional time rules through `schedule` — each a line `"when | place | weeks"` (e.g.
`"Mon,Wed 08:30-10:10 | 教西A101 | 1-16"`), written to its `## Schedule` section; the timetable is one
rendering of those rules, never a required concept. `kind` (`course` / `meeting` / `exam` / `event` /
`block`) is only an optional display tag for a time-owning task. `parent` optionally names a parent
task slug (a child task — an assignment or exam — that belongs to a course or project; membership, not
a dependency). A task whose deadline lands on a day
that already holds a one-off schedule entry naming the same event is refused — an event lives in one
record, so drop the schedule entry (or edit it) instead of registering it twice.

### `todo_edit`

The write path for a deadline that moved, a lane that got reclassified, a matrix score that changed,
an effort estimate you now know better, a task that now serves a different goal, or a long task's
milestones. Fields: `line`, `deadline`, `repeat`, `judge`, `kind`, `urgency`, `importance`, `effortHuman`, `effortAi`,
`aiDoable`, `goals`, `files`, `title`, `schedule` (the whole time-rule list, each `"when | place | weeks"`;
`[]` or `null` clears it), `parent` (a parent task slug, or `null` to clear), `milestones` (the whole node list, each `{date, title, done}`)
and the human `priority` override. Pass only the fields that change, and `null` to clear one.
`files` edits the `file` entries of the task's single `## Resources` list (links and session refs are
the other entry kinds in that same list). A file row is a **pointer, never a copy**: the target may be
ledger-relative or absolute (relative preferred), a folder path or an image/document filename; no
file content is stored in the ledger. See [resources-design.md](resources-design.md) for the full
model. A `priority` you pass is not stored — the level stays deadline-derived until a human override
replaces it.

### `todo_describe`

Rewrites the `description` frontmatter field, the detailed text shown below a task's title in the
board. The short name is the `title` (the file `# heading` and the panel name); rename it with
`todo_edit`. Slug, state and `depends_on` are untouched.

### `todo_material`

The material date is independent of task deadlines, and an optional task slug links the two. Local
targets must stay ledger-relative; links must be HTTP or HTTPS. The target stays where it is, and the
daily file is only an index.

When DSH exposes the current execution session id, new tasks and materials capture it automatically
as `sourceSession`. Tasks without that optional field remain valid, and removing a material reference
never deletes its target.

### `todo_schedule`

Time blocks of kind `course`, `meeting`, `exam`, `event` or `block`. The canonical home is now a
task's optional `## Schedule` section (set with `todo_add` / `todo_edit` `schedule`); `list` returns
the union of those task rules and the legacy `_todo/schedule.md`. `_todo/schedule.md` is a **derived,
read-only cache** rebuilt from the tasks — edit the task, not the cache — and `rebuildSchedule` keeps
legacy entries no task claims, so a pre-existing block is never silently lost. `add` / `remove` still
write that legacy cache for compatibility; prefer the task. A block is not a task: it has no status
and nothing to accept.

### `todo_profile`

The owner's About, the weighted goal table that judges derived importance, the Creed, the `Scoring`
coefficients (goal factor, leverage cap, unlinked score, quadrant splits, focus hours, urgency
curve), the `Behavior` switches (`injectPrompt`, `includeSnapshot`, `deadlineAlarm`, `alarmDays`,
`maxSnapshotChars`), and the `Colors` overrides (any of `status.*`, `lane.*`, `kind.*`, `quadrant.*`
mapped to a theme token or hex colour). Omit every field to read; passing `goals` / `creed` / `about` /
`scoring` / `behavior` / `colors` replaces only that section.

The same file is editable from the panel's gear and from the **dsh-lanes** section in DSH's own
Settings dialog.

Each goal row carries `id`, `title`, `weight`, `horizon`, `metric` and `target`. The last two are the
SMART "measurable" half: `metric` is a label for what is counted, and `target` is the percent of that
goal's linked tasks that must be done (`review` or archived) for the goal to count as **met**; leave it
out to mean "all tasks". A `horizon` written as `YYYY-MM-DD` is a real deadline, so an unmet goal past
its horizon reads as **overdue**. There is no stored "current value" — progress is always the derived
rollup over linked tasks.

### `todo_note`

Appends to `context/log.md`. With `slug`, it inserts at the end of that task's progress section and
removes the template placeholder on first write. With `state`, it advances the state machine in the
same call.

### `todo_complete`

Closes and archives a task. Both `evidence` (what proves it is done) and `signoff` (the owner's own
words) are required. This is the hard rule of the ledger: an agent moves work to `review` and stops
there, and only the owner accepts.

### `todo_remove`

Moves one entry to `trash/`, active or already archived, writing your `reason` into a Removal section;
the generated queue and index are rebuilt from what remains, and the file is never destroyed. Bring it
back with `todo_restore`. Prefer `todo_complete` or `todo_archive` when the work needs a delivery
record.

### `todo_snapshot`

Returns the snapshot that would be injected into the prompt, which is how you check whether the
ledger is stale. It honours the behaviour switches: with prompt injection off it says so instead of
returning a snapshot; with the snapshot off it says only the rules are injected; with the alarm off
it drops the deadline board.

### `todo_review`

A read-only periodic review over a trailing window (default 7 days; pass `days: 365` for a year).
It returns raw structured data, not prose: `summary` (completed / dropped / created / active / doing /
blocked / overdue / dueSoon / stalled / logEntries), the `completed`, `dropped`, `created`, `overdue`,
`dueSoon` and `stalled` lists, a per-day `byDay`, a per-lane `byLane`, a per-goal `byGoal` and the
window's `activity` actions. Creation is read from the log's `todo_add` lines because a task file has
no created stamp. The agent writes the weekly or annual narrative from this data; nothing here reads
the host or another session.

## The ledger format

Inside the ledger root (the directory holding `_todo/`; a ledger that already keeps `todo/` keeps
working, the plugin accepts either name):

```
_todo/
├── todo.md              generated queue: `- [status] slug` (rebuilt from tasks/)
├── tasks.md             generated index: `- [status] **slug** — title → [details](tasks/slug.md)`
├── tasks/<slug>.md      details: goal / subtasks / acceptance / progress / blockers / review request / resources
├── archived/<slug>.md   completed, with a ## Delivery record holding the sign-off quote
├── schedule.md          derived timetable cache (read-only; rules live on tasks)
├── profile.md           goals and weights, scoring, behaviour switches, colour overrides
├── AGENTS.md            directory notes generated by todo_init
├── materials/           material references grouped by day
│   └── YYYY-MM-DD.md    written by todo_material; targets and conversation bodies are not copied
└── context/             added by this plugin
    ├── now.md           current goal / next step / key files (overwritten by todo_checkpoint)
    └── log.md           append-only log (automatic tool trace + todo_note)
```

States are `todo` / `doing` / `blocked` / `review`; there is no `done`.

Every tool accepts an optional `root`, so it can work on a ledger other than the global one:
`todo_doctor { root: "<ledger-root>" }`.

## Command line

The package installs a `lanes-context` binary for scripts, editors, and agents that prefer a shell to
a tool call. It prints compact text by default; `--json` prints the same envelope the tool returns.

```powershell
lanes-context --action overview --root <ledger-root>
lanes-context --action logs --limit 5 --root <ledger-root>
lanes-context --action log --id "#42" --root <ledger-root>
lanes-context --action task --slug <slug> --root <ledger-root>
lanes-context --action checkpoint --root <ledger-root>
```

`--action` is one of `overview` / `tasks` / `task` / `checkpoint` / `logs` / `log`. Exit codes: `0`
success (a missing ledger also exits `0` and says so), `1` inconsistent ledger or internal error, `2`
invalid arguments. `--root` defaults to the global ledger at `$DSH_HOME/lanes`.

The binary and the tools share one implementation, so both apply the same bounded-detail rules: no
command returns the whole log by accident. The index is bounded, and a full entry needs its ref.
