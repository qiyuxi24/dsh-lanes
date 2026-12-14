/**
 * Reading tasks: the board listing and one task's detail.
 *
 * Split from the write half (`tasks-write.js`) because these two tools are the
 * ones an agent calls before every mutation — "read real state, never infer it
 * from memory" — and they touch no ledger file the writer owns. Keeping them
 * apart means a read-only caller can see the whole read surface in 100 lines
 * instead of scrolling past six schemas that only describe writes.
 *
 * One module per tool domain, so adding a tool touches one file plus the docs
 * instead of appending to a 1600-line `apply()`. Each factory takes the host
 * bridge helpers it needs (`h`) and returns plain tool definitions; it never
 * resolves a ledger root on its own, so every tool goes through the same
 * `requireRoot`.
 */
import { cmdList, cmdShow } from '../../state/task-repo.js';
import { STATES } from '../../foundation/ledger-paths.js';

/**
 * @param ctx  the host context, passed through to `h.register`
 * @param h    { register, requireRoot, sessionCwd, resolveRoot, sessionIdOf, text, ROOT_PARAM }
 */
export function createTaskReadTools(ctx, h) {
  const { requireRoot, text, ROOT_PARAM } = h;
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
  ];
}
