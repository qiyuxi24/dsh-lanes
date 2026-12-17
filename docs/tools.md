# Tools

The plugin registers 13 `todo_*` tools and one read-only command line over the same implementation.
Everything reaches the ledger through these; the Markdown is never hand-edited. Each task's own file is
the single source of truth — `tasks.md` and `todo.md` are generated indexes rebuilt from it.

The surface is deliberately few: one read umbrella (`todo_context`), one mutator (`todo_update`), one
close path (`todo_close`), and the domain tools. Small tools that only differed by a flag were folded
into those, so an agent has one obvious call per intent instead of a dozen near-duplicates.

## The tools

| Tool | Purpose |
|---|---|
| `todo_context` | One bounded read umbrella. `action`: `overview` (counts/pointers) · `list` (task rows, optional `status`) · `task` (one detail, needs `slug`) · `logs`/`log` (log page / one entry) · `checkpoint` · `snapshot` (the exact injected snapshot) · `doctor` (two-way consistency) · `review` (trailing window, optional `days`). Read `overview` first, then only the selector you need |
| `todo_add` | Create a task with a unique kebab-case slug |
| `todo_update` | The single mutator: metadata (`title` / `line` / `deadline` / `judge` / `files` / `priority` / effort / `goals` / `repeat` / `schedule` / `milestones`), the `description` under the title, and `state` (+ `review_request`). Pass only what changes; `null` clears |
| `todo_note` | Append to the log, and optionally to a task's progress section (and `state` to advance it in the same call) |
| `todo_close` | Close a task: `outcome: "complete"` archives with a delivery record; `outcome: "drop"` abandons it (needs `reason`). Both require `evidence` and `signoff` |
| `todo_remove` | Move one entry to `trash/` (active or archived) with the reason; recoverable with `todo_restore` |
| `todo_restore` | Undo a closure or a removal: put an archived or removed entry back on the board |
| `todo_material` | `add` / `list` / `remove` dated file and link references |
| `todo_profile` | Read or update the owner's goals, creed, scoring and behaviour switches |
| `todo_schedule` | `list` time blocks (a task's `## Schedule` rules ∪ the legacy cache); `add` / `remove` write the legacy cache |
| `todo_checkpoint` | Overwrite the current-goal file |
| `todo_alarm` | `ack` silences the deadline alarm for one slug or `all` for N days; `list` shows what is alarming |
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

### `todo_update`

The write path for a deadline that moved, a lane that got reclassified, a state that changed, a matrix
score that changed, an effort estimate you now know better, a task that now serves a different goal, a
new description, or a long task's milestones. Fields: `title`, `description`, `state`, `review_request`,
`line`, `deadline`, `repeat`, `judge`, `kind`, `urgency`, `importance`, `effortHuman`, `effortAi`,
`aiDoable`, `goals`, `files`, `title`, `schedule` (the whole time-rule list, each `"when | place | weeks"`;
`[]` or `null` clears it), `parent` (a parent task slug, or `null` to clear), `milestones` (the whole node list, each `{date, title, done}`)
and the human `priority` override. Pass only the fields that change, and `null` to clear one.
`files` edits the `file` entries of the task's single `## Resources` list (links and session refs are
the other entry kinds in that same list). A file row is a **pointer, never a copy**: the target may be
ledger-relative or absolute (relative preferred), a folder path or an image/document filename; no
file content is stored in the ledger. See [resources-design.md](resources-design.md) for the full
model. A `priority` you pass is not stored — the level stays deadline-derived until a human override
replaces it. Moving to `review` should carry `review_request`, which the panel shows beside the accept
button.

### `todo_material`

The material date is independent of task deadlines, and an optional task slug links the two. Local
targets must stay ledger-relative; links must be HTTP or HTTPS. The target stays where it is, and the
daily file is only an index.

When DSH exposes the current execution session id, new tasks and materials capture it automatically
as `sourceSession`. Tasks without that optional field remain valid, and removing a material reference
never deletes its target.

### `todo_schedule`

Time blocks of kind `course`, `meeting`, `exam`, `event` or `block`. The canonical home is now a
task's optional `## Schedule` section (set with `todo_add` / `todo_update` `schedule`); `list` returns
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

### `todo_close`

Closes a task. Both `evidence` (what proves it is done) and `signoff` (the owner's own
words) are required; `outcome: "drop"` additionally requires `reason`. This is the hard rule of the
ledger: an agent moves work to `review` and stops there, and only the owner accepts.

### `todo_context`

The read umbrella. `overview` returns counts and pointers; `list` returns the task rows with an
optional `status` filter; `task` returns one task's detail; `logs` / `log` page the append-only log with
stable refs; `checkpoint` returns `context/now.md`; `snapshot` returns the exact text that would be
injected; `doctor` runs the two-way consistency check; `review` aggregates a trailing window for a
weekly or annual report. Every response carries status, coverage and revision so a stale read is
detectable.

## The command line

`lanes-context` (installed by this package) is a read-only view over the same ledger with no schema:
`--action overview` / `task` / `…`, `--root <ledger-root>`, `--json`. It prints a `ready` envelope and
exits 0 even when the ledger is missing; exit 1 on an inconsistent ledger and 2 on bad arguments. Use
it when shell access is available; use `todo_context` otherwise.

`todo_context { action: "doctor" }` is the consistency check.
