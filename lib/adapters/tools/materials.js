/**
 * Dated material references: a file or link kept under a calendar day.
 *
 * One module per tool domain, so adding a tool touches one file plus the docs
 * instead of a 1600-line `apply()`. Each factory takes the host bridge helpers
 * it needs (`h`) and returns plain tool definitions; it never resolves a ledger
 * root on its own, so every tool goes through the same `requireRoot`.
 */
import { addMaterial, readMaterialDay, readMaterials, removeMaterial } from '../../domain/materials.js';

/**
 * @param ctx  the host context, passed through to `h.register`
 * @param h    { register, requireRoot, sessionCwd, resolveRoot, sessionIdOf, text, ROOT_PARAM }
 */
export function createMaterialsTools(ctx, h) {
  const { requireRoot, sessionIdOf, text, ROOT_PARAM } = h;
  return [
    {
      name: 'todo_material',
      description:
        'Add, list, or remove dated material references shown below the calendar. A material points to a ledger-relative file or an HTTP/HTTPS link; its date defaults to today and is independent of task deadlines. Optionally associate a task slug. The current DSH session is captured automatically as the source conversation when available.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          action: { type: 'string', enum: ['add', 'list', 'remove'] },
          date: { type: 'string', description: 'Material day as YYYY-MM-DD. Add defaults to today; list without a date returns all days; remove requires it.' },
          title: { type: 'string', description: 'Display title; required for add.' },
          target: { type: 'string', description: 'Ledger-relative path or HTTP/HTTPS URL; required for add. The target is referenced, never copied.' },
          note: { type: 'string', description: 'Optional one-line explanation.' },
          slug: { type: 'string', description: 'Optional existing task slug associated with this material.' },
          id: { type: 'string', description: 'Daily material id such as M1; required for remove.' },
          sourceSession: { type: 'string', description: 'Optional explicit source DSH session id. Normally omitted so the current session is captured automatically.' },
          ...ROOT_PARAM,
        },
        required: ['action'],
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            root: { type: 'string' },
            action: { type: 'string' },
            entries: { type: 'array', items: { type: 'object' } },
            message: { type: 'string' },
          },
          required: ['root', 'action', 'entries', 'message'],
        },
        render: (_a, v) => text(`${v.message}${v.entries.length ? `\n${JSON.stringify(v.entries, null, 2)}` : ''}`),
      },
      execute(args, exec) {
        const L = requireRoot(ctx, exec, args);
        let entries;
        let message;
        if (args.action === 'add') {
          const entry = addMaterial(L, { ...args, sourceSession: args.sourceSession || sessionIdOf(exec) });
          entries = [entry];
          message = `added ${entry.date} ${entry.id} → ${L.dir}/materials/${entry.date}.md`;
        } else if (args.action === 'remove') {
          const entry = removeMaterial(L, args);
          entries = [entry];
          message = `removed ${entry.date} ${entry.id}`;
        } else {
          entries = args.date ? readMaterialDay(L, args.date) : readMaterials(L);
          message = entries.length ? `${entries.length} material reference(s)` : '(no materials)';
        }
        return Promise.resolve({ root: L.root, action: args.action, entries, message });
      },
      presentCall: (args) => ({ card: 'generic', title: `${args.action} dated material`, kind: args.action === 'list' ? 'read' : 'other' }),
    },
  ];
}
