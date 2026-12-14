/**
 * Writing tasks: create, relabel, edit, move state, close, drop, and restore.
 *
 * The read half lives in `tasks-read.js`. Everything here changes a ledger file,
 * so every one of these tools is in `WRITE_TOOLS` (or `STATUS_TOOLS`) and is
 * counted by the write-class accounting.
 *
 * One module per tool domain, so adding a tool touches one file plus the docs
 * instead of appending to a 1600-line `apply()`. Each factory takes the host
 * bridge helpers it needs (`h`) and returns plain tool definitions; it never
 * resolves a ledger root on its own, so every tool goes through the same
 * `requireRoot`.
 */
import { cmdRestore } from '../../state/archive.js';
import { cmdArchive, cmdComplete } from '../../state/completion.js';
import { cmdEdit } from '../../state/task-edit.js';
import { cmdAdd, cmdDescribe, cmdRemove, cmdSetMilestones, cmdStatus } from '../../state/task-repo.js';
import { KINDS, LANES } from '../../foundation/defaults.js';
import { LANGS } from '../../foundation/format.js';
import { PRIORITIES, REPEAT_RULES } from '../../primitives/dates.js';
import { STATES } from '../../foundation/ledger-paths.js';

/**
 * @param ctx  the host context, passed through to `h.register`
 * @param h    { register, requireRoot, sessionCwd, resolveRoot, sessionIdOf, text, ROOT_PARAM }
 */
export function createTaskWriteTools(ctx, h) {
  const { requireRoot, sessionIdOf, text, ROOT_PARAM } = h;
  return [
    {
      name: 'todo_add',
      description:
        'Create a task: write tasks/<slug>.md detail, register it in tasks.md, add it to the todo.md queue. The slug must be unique kebab-case. Pass depends_on to make the task wait for predecessors; it is created as todo when they are already completed, otherwise blocked with blocker_cause dependency and unblocked automatically once they complete. When DSH exposes the current session id, the task retains it as sourceSession for conversation routing. A deadline that lands on a one-off schedule entry naming the same event is refused — an event lives in one record.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          slug: { type: 'string', description: 'Unique kebab-case id, e.g. stage-interview.' },
          title: { type: 'string', description: 'Short task name: a few words, imperative.' },
          description: {
            type: 'string',
            description: 'Detailed description shown below the title (one or two sentences); optional.',
          },
          status: { type: 'string', enum: [...STATES], description: 'Initial state; defaults to todo.' },
          files: { type: 'array', items: { type: 'string' }, description: 'Related file paths.' },
          depends_on: {
            type: 'array',
            items: { type: 'string' },
            description: 'Slugs this task waits for; each must exist and not be dropped.',
          },
          blocker_cause: {
            type: 'string',
            enum: ['dependency', 'manual'],
            description: 'Why the task is blocked; required when depends_on is set.',
          },
          line: {
            type: 'string',
            enum: [...LANES],
            description:
              'Which lane this task belongs to. graded = a hard judge (exam, deadline, external score). main = the main line (applications / internship). creative = creative work with a real deliverable. explore = no judge at all (tinkering); capped at 1, so adding a second explore task fails.',
          },
          deadline: {
            type: 'string',
            description: 'Hard due date as YYYY-MM-DD. Drives the countdown board and the calendar; a task without one never appears there.',
          },
          judge: {
            type: 'string',
            description: 'Who scores this task — the exam rank, the recruiter, the reader. Required in spirit for the explore lane: write "none" there.',
          },
          kind: {
            type: 'string',
            enum: [...KINDS],
            description: 'Optional display tag for a task that owns time (the timetable uses it for colour/icon). Not a required concept — most tasks have none.',
          },
          parent: {
            type: 'string',
            description: 'Optional slug of a parent task this one belongs to — a subtask/assignment under a course or a project (e.g. an exam under "考研"). Membership, not a dependency.',
          },
          priority: {
            type: 'string',
            enum: [...PRIORITIES],
            description:
              'Optional guess only. The real level is computed from the deadline (overdue P0 / ≤2d P1 / ≤7d P2 / undated P3) and stored separately; a model-supplied value never becomes the level.',
          },
          urgency: {
            type: 'number',
            minimum: 0,
            maximum: 100,
            description: 'How time-critical the task is, 0–100 (float ok). Drives the x axis of the panel’s Eisenhower matrix; 50 and above reads as urgent.',
          },
          importance: {
            type: 'number',
            minimum: 0,
            maximum: 100,
            description: 'How much the outcome matters, 0–100 (float ok). Drives the y axis of the panel’s Eisenhower matrix; 50 and above reads as important.',
          },
          effortHuman: {
            type: 'number',
            exclusiveMinimum: 0,
            maximum: 100000,
            description: 'Hours a person needs to do (or learn) this task, in focus hours. The panel uses it, with effortAi, to derive urgency from the time left. Estimate it when creating the task.',
          },
          effortAi: {
            type: 'number',
            exclusiveMinimum: 0,
            maximum: 100000,
            description: 'Hours a capable agent needs to do this task alone, in focus hours. Never larger than effortHuman. Ignored when aiDoable is false.',
          },
          aiDoable: {
            type: 'boolean',
            description: 'Whether an agent can do this task at all. False for exams, vivas and interviews that only the person can sit — the AI shortcut then does not exist. Defaults to true.',
          },
          goals: {
            type: 'array',
            maxItems: 5,
            items: { type: 'string' },
            description: 'Ids from the ledger’s `profile.md` goals that this task serves, e.g. ["g-career"]. Importance is judged by the highest weight among them; leave empty for an unlinked task.',
          },
          repeat: {
            type: 'string',
            enum: ['none', ...REPEAT_RULES],
            description: 'Make this a repeating task: when it is completed, the next instance is created automatically with the deadline advanced by this rule. Omit or "none" for a one-off task.',
          },
          schedule: {
            type: 'array',
            items: { type: 'string' },
            description:
              'Optional time rules for this task, each a line "when | place | weeks" — e.g. "Mon,Wed 08:30-10:10 | 教西A101 | 1-16" or "2026-12-16 10:30-12:30 | 教西B1-203". The timetable / week grid is only one rendering of these rules; a task may carry none at all.',
          },
          language: {
            type: 'string',
            enum: [...LANGS],
            description:
              'Template language for new ledger files: en or zh. Defaults to en; pass zh only when the user writes in Chinese. The choice is remembered for this ledger.',
          },
          ...ROOT_PARAM,
        },
        required: ['slug', 'title'],
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { root: { type: 'string' }, slug: { type: 'string' }, message: { type: 'string' } },
          required: ['root', 'slug', 'message'],
        },
        render: (_a, v) => text(v.message),
      },
      execute(args, exec) {
        const L = requireRoot(ctx, exec, args);
        const message = cmdAdd(L, {
          slug: args.slug,
          title: args.title,
          description: args.description,
          status: args.status,
          files: args.files,
          depends_on: args.depends_on,
          blocker_cause: args.blocker_cause,
          language: args.language,
          line: args.line,
          deadline: args.deadline,
          judge: args.judge,
          kind: args.kind,
          parent: args.parent,
          priority: args.priority,
          urgency: args.urgency,
          importance: args.importance,
          effortHuman: args.effortHuman,
          effortAi: args.effortAi,
          aiDoable: args.aiDoable,
          goals: args.goals,
          repeat: args.repeat,
          schedule: args.schedule,
          sourceSession: sessionIdOf(exec),
        });
        return Promise.resolve({ root: L.root, slug: args.slug, message });
      },
      presentCall: (args) => ({ card: 'generic', title: `Create ${args.slug}`, kind: 'other' }),
    },
    {
      name: 'todo_describe',
      description:
        'Update the detailed description shown below a task\'s title. Writes the `description` field of the task file; the short name (`title`), the state, and depends_on / blocker_cause are left untouched.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          slug: { type: 'string', description: 'Slug of the task to relabel.' },
          description: { type: 'string', description: 'New detailed description shown below the title.' },
          ...ROOT_PARAM,
        },
        required: ['slug', 'description'],
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { root: { type: 'string' }, slug: { type: 'string' }, message: { type: 'string' } },
          required: ['root', 'slug', 'message'],
        },
        render: (_a, v) => text(v.message),
      },
      execute(args, exec) {
        const L = requireRoot(ctx, exec, args);
        const message = cmdDescribe(L, { slug: args.slug, description: args.description });
        return Promise.resolve({ root: L.root, slug: args.slug, message });
      },
      presentCall: (args) => ({ card: 'generic', title: `Describe ${args.slug}`, kind: 'other' }),
    },
    {
      name: 'todo_edit',
      description:
        'Change a task\'s scheduling metadata in place: title / lane (line) / deadline / judge / files / priority override. Pass only the fields you are changing; pass null to clear one. This is the write path for deadlines that move and lanes that get reclassified — never hand-edit `tasks/<slug>.md`. Description stays on todo_describe.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          slug: { type: 'string', description: 'Slug of the task to edit.' },
          title: { type: 'string', description: 'New short task name (a few words).' },
          line: {
            type: ['string', 'null'],
            enum: [...LANES, null],
            description:
              'Move the task to another lane. graded = hard judge, main = main line, creative = creative deliverable, explore = no judge (capped at 1). null clears it. Leaving explore clears a placeholder judge of "none".',
          },
          deadline: {
            type: ['string', 'null'],
            description:
              'Hard due date as YYYY-MM-DD, or null to remove it. This is what drives the countdown board, the calendar and the derived priority — an agent moving a deadline is the single most common ledger fix.',
          },
          judge: { type: ['string', 'null'], description: 'Who scores it (exam rank, recruiter, reader), or null to clear.' },
          kind: {
            type: ['string', 'null'],
            enum: [...KINDS, null],
            description: 'Optional display tag for a time-owning task (timetable colour/icon), or null to clear.',
          },
          parent: {
            type: ['string', 'null'],
            description: 'Slug of the parent task this one belongs to (membership), or null to clear it.',
          },
          urgency: {
            type: ['number', 'null'],
            minimum: 0,
            maximum: 100,
            description: 'Eisenhower urgency, 0–100 (float ok), or null to clear. Places the task on the matrix’s x axis.',
          },
          importance: {
            type: ['number', 'null'],
            minimum: 0,
            maximum: 100,
            description: 'Eisenhower importance, 0–100 (float ok), or null to clear. Places the task on the matrix’s y axis.',
          },
          effortHuman: {
            type: ['number', 'null'],
            exclusiveMinimum: 0,
            maximum: 100000,
            description: 'Focus hours a person needs, or null to clear. Estimate it may be wrong at first — revise it here.',
          },
          effortAi: {
            type: ['number', 'null'],
            exclusiveMinimum: 0,
            maximum: 100000,
            description: 'Focus hours an agent needs alone, or null to clear. Ignored when aiDoable is false.',
          },
          aiDoable: {
            type: ['boolean', 'null'],
            description: 'Whether an agent can do the task at all, or null to clear (defaults to true).',
          },
          matrixHidden: {
            type: ['boolean', 'null'],
            description: 'Keep this task off the Eisenhower matrix without leaving the ledger (true hides it), or null to clear.',
          },
          repeat: {
            type: ['string', 'null'],
            enum: ['none', ...REPEAT_RULES, null],
            description: 'Repeat rule: daily / weekly / monthly (the next instance is created when this one is completed), or null/"none" to clear.',
          },
          schedule: {
            type: ['array', 'null'],
            items: { type: 'string' },
            description:
              'Replace the task’s time rules (each "when | place | weeks"), or [] / null to clear them. They live in the task body’s `## Schedule` section; the timetable renders from them.',
          },
          goals: {
            type: ['array', 'null'],
            items: { type: 'string' },
            description: 'Replace the task’s goal links (ids from profile.md), or null to clear them.',
          },
          files: {
            type: 'array',
            items: { type: 'string' },
            description: 'Replace the related-file list. Pass [] or null to clear it.',
          },
          priority: {
            type: ['string', 'null'],
            description:
              'A human priority override: P0 / P1 / P2 / P3 / P4, or "derived" (or null) to drop the override and go back to the deadline-computed ladder. Use this only when the owner said so, not to make a task look urgent.',
          },
          milestones: {
            type: 'array',
            description:
              'Replace the task’s milestone list — the nodes of a long task (weekly lab reports, a mock-exam series). Each entry is {date: YYYY-MM-DD, title, done?}. Ticking one is a done:true entry and does not change the task status.',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['date', 'title'],
              properties: {
                date: { type: 'string', description: 'Milestone day, YYYY-MM-DD.' },
                title: { type: 'string', description: 'One line naming the node.' },
                done: { type: 'boolean', description: 'Whether this node is already done (default false).' },
              },
            },
          },
          ...ROOT_PARAM,
        },
        required: ['slug'],
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { root: { type: 'string' }, slug: { type: 'string' }, message: { type: 'string' } },
          required: ['root', 'slug', 'message'],
        },
        render: (_a, v) => text(v.message),
      },
      execute(args, exec) {
        const L = requireRoot(ctx, exec, args);
        let message = cmdEdit(L, {
          slug: args.slug,
          title: args.title,
          line: args.line,
          deadline: args.deadline,
          judge: args.judge,
          kind: args.kind,
          parent: args.parent,
          files: args.files,
          priority: args.priority,
          urgency: args.urgency,
          importance: args.importance,
          effortHuman: args.effortHuman,
          effortAi: args.effortAi,
          aiDoable: args.aiDoable,
          goals: args.goals,
          matrixHidden: args.matrixHidden,
          repeat: args.repeat,
          schedule: args.schedule,
        });
        if (args.milestones !== undefined) {
          message = `${message}; ${cmdSetMilestones(L, { slug: args.slug, milestones: args.milestones })}`;
        }
        return Promise.resolve({ root: L.root, slug: args.slug, message });
      },
      presentCall: (args) => ({ card: 'generic', title: `Edit ${args.slug}`, kind: 'other' }),
    },
    {
      name: 'todo_status',
      description: 'Change a task state (todo / doing / blocked / review); syncs the detail frontmatter, the index and the queue. Moving a task to review should carry review_request: what the owner has to accept and how to check it — the panel shows that text next to the accept button.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          slug: { type: 'string' },
          state: { type: 'string', enum: [...STATES] },
          review_request: {
            type: 'string',
            description:
              'What the owner must accept, in plain words: the deliverable, where it is, and how to verify it. Written into the task\'s review section and shown beside the accept action. Pass it whenever state is review.',
          },
          ...ROOT_PARAM,
        },
        required: ['slug', 'state'],
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { slug: { type: 'string' }, state: { type: 'string' }, message: { type: 'string' } },
          required: ['slug', 'state', 'message'],
        },
        render: (_a, v) => text(v.message),
      },
      execute(args, exec) {
        const L = requireRoot(ctx, exec, args);
        return Promise.resolve({ slug: args.slug, state: args.state, message: cmdStatus(L, { slug: args.slug, state: args.state, reviewRequest: args.review_request }) });
      },
      presentCall: (args) => ({ card: 'generic', title: `${args.slug} → ${args.state}`, kind: 'other' }),
    },
    {
      name: 'todo_complete',
      description:
        'Close a task: move it to archived/ with a delivery record. REFUSES unless the owner confirmed closure in this conversation — an agent cannot finish its own work; move the task to review instead and ask. Requires evidence (acceptance proof) and signoff (the owner confirming closure in their own words); both are mandatory.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          slug: { type: 'string' },
          evidence: { type: 'string', description: 'Acceptance evidence, e.g. "node story.js check: 0 errors".' },
          signoff: { type: 'string', description: 'The owner closure confirmation in their own words, e.g. "ok, ship it".' },
          files: { type: 'array', items: { type: 'string' }, description: 'Deliverable paths.' },
          legacy: { type: 'string', description: 'Open items left behind; defaults to "none".' },
          ...ROOT_PARAM,
        },
        required: ['slug', 'evidence', 'signoff'],
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { slug: { type: 'string' }, message: { type: 'string' } },
          required: ['slug', 'message'],
        },
        render: (_a, v) => text(v.message),
      },
      execute(args, exec) {
        const L = requireRoot(ctx, exec, args);
        return Promise.resolve({ slug: args.slug, message: cmdComplete(L, args) });
      },
      presentCall: (args) => ({ card: 'generic', title: `Close ${args.slug}`, kind: 'other' }),
    },
    {
      name: 'todo_archive',
      description: 'Drop a task: same evidence and signoff as todo_complete, plus reason (why it is dropped); moves it to archived/.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          slug: { type: 'string' },
          evidence: { type: 'string' },
          signoff: { type: 'string' },
          reason: { type: 'string' },
          files: { type: 'array', items: { type: 'string' } },
          ...ROOT_PARAM,
        },
        required: ['slug', 'evidence', 'signoff', 'reason'],
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { slug: { type: 'string' }, message: { type: 'string' } },
          required: ['slug', 'message'],
        },
        render: (_a, v) => text(v.message),
      },
      execute(args, exec) {
        const L = requireRoot(ctx, exec, args);
        return Promise.resolve({ slug: args.slug, message: cmdArchive(L, args) });
      },
      presentCall: (args) => ({ card: 'generic', title: `Archive ${args.slug}`, kind: 'other' }),
    },
    {
      name: 'todo_remove',
      description:
        'Move one task entry to `trash/`, active or already archived, recording your reason in a Removal section; `todo_restore` brings it back. Prefer todo_complete or todo_archive when the work needs a delivery record. Use nothing else to delete a task — the ledger never destroys a file outright.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          slug: { type: 'string' },
          reason: { type: 'string', description: 'Why the entry is deleted; written to the ledger log.' },
          ...ROOT_PARAM,
        },
        required: ['slug', 'reason'],
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { slug: { type: 'string' }, message: { type: 'string' } },
          required: ['slug', 'message'],
        },
        render: (_a, v) => text(v.message),
      },
      execute(args, exec) {
        const L = requireRoot(ctx, exec, args);
        return Promise.resolve({ slug: args.slug, message: cmdRemove(L, args) });
      },
      presentCall: (args) => ({ card: 'generic', title: `Remove ${args.slug}`, kind: 'other' }),
    },
    {
      name: 'todo_restore',
      description:
        'Undo a closure or a removal: put an archived record or a removed (trashed) entry back on the board. An archived completion returns to review, everything else to todo unless you pass state. This is the recovery path for a mistaken todo_complete / todo_archive / todo_remove, so prefer it over re-creating the task with todo_add.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          slug: { type: 'string' },
          state: { type: 'string', enum: [...STATES], description: 'Optional: the state to restore into. Defaults to review for a completed archive, todo otherwise.' },
          ...ROOT_PARAM,
        },
        required: ['slug'],
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { slug: { type: 'string' }, message: { type: 'string' } },
          required: ['slug', 'message'],
        },
        render: (_a, v) => text(v.message),
      },
      execute(args, exec) {
        const L = requireRoot(ctx, exec, args);
        return Promise.resolve({ slug: args.slug, message: cmdRestore(L, { slug: args.slug, state: args.state }) });
      },
      presentCall: (args) => ({ card: 'generic', title: `Restore ${args.slug}`, kind: 'other' }),
    },
  ];
}
