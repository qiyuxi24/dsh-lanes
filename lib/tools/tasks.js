/**
 * Task records and their lifecycle: read, create, relabel, edit, move state,
 * close, drop, and restore.
 *
 * One module per tool domain, so adding a tool touches one file plus the docs
 * instead of a 1600-line `apply()`. Each factory takes the host bridge helpers
 * it needs (`h`) and returns plain tool definitions; it never resolves a ledger
 * root on its own, so every tool goes through the same `requireRoot`.
 */
import { cmdRestore } from '../archive.js';
import { cmdArchive, cmdComplete } from '../completion.js';
import { cmdEdit } from '../task-edit.js';
import { cmdAdd, cmdDescribe, cmdList, cmdRemove, cmdSetMilestones, cmdShow, cmdStatus } from '../task-repo.js';
import { STATES } from '../ledger-paths.js';

/**
 * @param ctx  the host context, passed through to `h.register`
 * @param h    { register, requireRoot, sessionCwd, resolveRoot, sessionIdOf, text, ROOT_PARAM }
 */
export function createTasksTools(ctx, h) {
  const { requireRoot, sessionIdOf, text, ROOT_PARAM } = h;
  return [
    {
      name: 'todo_list',
      description:
        'List ledger tasks and their states (todo / doing / blocked / review). Call it first to read real state; never infer tasks from memory.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          status: { type: 'string', enum: [...STATES], description: 'Show one state only.' },
          ...ROOT_PARAM,
        },
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { root: { type: 'string' }, listing: { type: 'string' } },
          required: ['root', 'listing'],
        },
        render: (_a, v) => text(`todo @ ${v.root}\n${v.listing}`),
      },
      execute(args, exec) {
        const L = requireRoot(ctx, exec, args);
        return Promise.resolve({ root: L.root, listing: cmdList(L, { status: args.status }) });
      },
      presentCall: () => ({ card: 'generic', title: 'List todos', kind: 'other' }),
    },
    {
      name: 'todo_show',
      description: 'Print one task detail (goal / subtasks / acceptance / progress / blocker / resources).',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          slug: { type: 'string', description: 'kebab-case task slug.' },
          ...ROOT_PARAM,
        },
        required: ['slug'],
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: { slug: { type: 'string' }, content: { type: 'string' } },
          required: ['slug', 'content'],
        },
        render: (_a, v) => text(v.content),
      },
      execute(args, exec) {
        const L = requireRoot(ctx, exec, args);
        return Promise.resolve({ slug: args.slug, content: cmdShow(L, args.slug) });
      },
      presentCall: (args) => ({ card: 'generic', title: `Show ${args.slug}`, kind: 'read' }),
    },
    {
      name: 'todo_add',
      description:
        'Create a task: write tasks/<slug>.md detail, register it in tasks.md, add it to the todo.md queue. The slug must be unique kebab-case. Pass depends_on to make the task wait for predecessors; it is created as todo when they are already completed, otherwise blocked with blocker_cause dependency and unblocked automatically once they complete. When DSH exposes the current session id, the task retains it as sourceSession for conversation routing.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          slug: { type: 'string', description: 'Unique kebab-case id, e.g. stage-interview.' },
          title: { type: 'string', description: 'One-line title.' },
          description: {
            type: 'string',
            description: 'One-line description the panel shows for this task; falls back to the title when omitted.',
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
            enum: ['A', 'B', 'C', 'D'],
            description:
              'Which lane this line belongs to. A = has a hard judge (exam, deadline, external score). B = main line (applications / internship). C = creative work with a real deliverable. D = no judge at all (tinkering). D is capped at 1; adding a second D task fails.',
          },
          deadline: {
            type: 'string',
            description: 'Hard due date as YYYY-MM-DD. Drives the countdown board and the calendar; a task without one never appears there.',
          },
          judge: {
            type: 'string',
            description: 'Who scores this task — the exam rank, the recruiter, the reader. Required in spirit for line D: write "none" there.',
          },
          priority: {
            type: 'string',
            enum: ['P0', 'P1', 'P2', 'P3', 'P4'],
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
            enum: ['none', 'daily', 'weekly', 'monthly'],
            description: 'Make this a repeating task: when it is completed, the next instance is created automatically with the deadline advanced by this rule. Omit or "none" for a one-off task.',
          },
          language: {
            type: 'string',
            enum: ['en', 'zh'],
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
          priority: args.priority,
          urgency: args.urgency,
          importance: args.importance,
          effortHuman: args.effortHuman,
          effortAi: args.effortAi,
          aiDoable: args.aiDoable,
          goals: args.goals,
          repeat: args.repeat,
          sourceSession: sessionIdOf(exec),
        });
        return Promise.resolve({ root: L.root, slug: args.slug, message });
      },
      presentCall: (args) => ({ card: 'generic', title: `Create ${args.slug}`, kind: 'other' }),
    },
    {
      name: 'todo_describe',
      description:
        'Update the one-line description a task shows in the panel and the index. Writes the `description` field of the task file and rewrites that task row in tasks.md; the slug, the state, and depends_on / blocker_cause are left untouched, so the dependency graph keeps working.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          slug: { type: 'string', description: 'Slug of the task to relabel.' },
          description: { type: 'string', description: 'New one-line description shown in the panel and the index.' },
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
          title: { type: 'string', description: 'New one-line title.' },
          line: {
            type: ['string', 'null'],
            enum: ['A', 'B', 'C', 'D', null],
            description:
              'Move the task to another lane. A = hard judge, B = main line, C = creative deliverable, D = no judge (capped at 1). null clears it. Leaving D clears a placeholder judge of "none".',
          },
          deadline: {
            type: ['string', 'null'],
            description:
              'Hard due date as YYYY-MM-DD, or null to remove it. This is what drives the countdown board, the calendar and the derived priority — an agent moving a deadline is the single most common ledger fix.',
          },
          judge: { type: ['string', 'null'], description: 'Who scores it (exam rank, recruiter, reader), or null to clear.' },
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
            enum: ['none', 'daily', 'weekly', 'monthly', null],
            description: 'Repeat rule: daily / weekly / monthly (the next instance is created when this one is completed), or null/"none" to clear.',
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
        'Delete one task entry outright: removes it from the queue and the tasks.md index and deletes its detail file, whether the entry is still active or already archived. Requires reason; nothing is kept, so use todo_complete or todo_archive when the work needs a record.',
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
