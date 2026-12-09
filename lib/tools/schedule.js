/**
 * The timetable layer: recurring and one-off blocks that own time but are
 * not tasks.
 *
 * One module per tool domain, so adding a tool touches one file plus the docs
 * instead of a 1600-line `apply()`. Each factory takes the host bridge helpers
 * it needs (`h`) and returns plain tool definitions; it never resolves a ledger
 * root on its own, so every tool goes through the same `requireRoot`.
 */
import { localDay } from '../dates.js';
import { addEntry, byDate, occurrences, removeEntry, scheduleSummary } from '../schedule.js';

/**
 * @param ctx  the host context, passed through to `h.register`
 * @param h    { register, requireRoot, sessionCwd, resolveRoot, sessionIdOf, text, ROOT_PARAM }
 */
export function createScheduleTools(ctx, h) {
  const { requireRoot, text, ROOT_PARAM } = h;
  return [
    {
      name: 'todo_schedule',
      description:
        'Read or write the timetable that sits beside the ledger: classes, meetings, exams and other blocks that already own your time. A schedule entry is not a task — it has no status and nothing to accept. Recurring entries repeat every week inside their week range; one-off entries happen once. Use todo_add for anything you must finish. A one-off entry that a task on the same day already names is refused — register an event once; the panel draws such a duplicate once, on the task side.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          action: { type: 'string', enum: ['list', 'add', 'remove'] },
          kind: { type: 'string', enum: ['course', 'meeting', 'exam', 'event', 'block'], description: 'Entry kind; required for add.' },
          title: { type: 'string', description: 'What it is called; required for add, also accepted for remove as a lookup key.' },
          when: {
            type: 'string',
            description:
              'Either a weekly slot such as "Mon 08:00-09:40" (use "Mon,Wed 10:00-11:40" for several days) or a one-off such as "2026-12-13 15:00-19:00" / "2026-12-13" for an all-day item.',
          },
          place: { type: 'string', description: 'Room, building, or meeting link.' },
          weeks: { type: 'string', description: 'Weekly entries only: which term weeks it runs, e.g. "1-16", "1,3,5-9", "odd:1-16", "even:1-16". Omit to run every week.' },
          termStart: { type: 'string', description: 'YYYY-MM-DD of week 1. Stored on the schedule file so week ranges resolve.' },
          index: { type: 'number', description: 'For remove: 1-based position from the list output.' },
          from: { type: 'string', description: 'For list: first day of the expansion window (YYYY-MM-DD). Defaults to today.' },
          to: { type: 'string', description: 'For list: last day of the window (YYYY-MM-DD). Defaults to 14 days after from.' },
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
            days: { type: 'array', items: { type: 'object' } },
            message: { type: 'string' },
          },
          required: ['root', 'action', 'entries', 'message'],
        },
        render: (_a, v) => {
          if (v.days?.length) {
            const rows = v.days.flatMap((day) =>
              day.items.map((item) => `- ${day.date} ${item.start ?? 'All day'} ${item.kind} ${item.title}${item.place ? ` @ ${item.place}` : ''}`),
            );
            return text(`${v.message}\n${rows.join('\n')}`);
          }
          return text(`${v.message}${v.entries.length ? `\n${JSON.stringify(v.entries, null, 2)}` : ''}`);
        },
      },
      execute(args, exec) {
        const L = requireRoot(ctx, exec, args);
        if (args.action === 'add') {
          const added = addEntry(L, args);
          return Promise.resolve({ root: L.root, action: 'add', entries: scheduleSummary(L).entries, message: `added ${added}` });
        }
        if (args.action === 'remove') {
          const removed = removeEntry(L, { index: args.index, title: args.title });
          return Promise.resolve({ root: L.root, action: 'remove', entries: scheduleSummary(L).entries, message: `removed ${removed}` });
        }
        const summary = scheduleSummary(L);
        const from = args.from || localDay();
        const to = args.to || (() => {
          const [y, m, d] = from.split('-').map(Number);
          const end = new Date(y, m - 1, d + 14);
          return `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
        })();
        const expanded = from && to ? occurrences(L, { from, to }) : [];
        const grouped = [...(byDate(expanded).entries() ?? [])].map(([date, items]) => ({ date, items }));
        return Promise.resolve({
          root: L.root,
          action: 'list',
          entries: summary.entries,
          days: grouped,
          message: summary.entries.length
            ? `${summary.entries.length} schedule entr(y/ies), ${expanded.length} occurrence(s) ${from}..${to}`
            : '(no schedule yet — add classes and meetings with action=add)',
        });
      },
      presentCall: (args) => ({ card: 'generic', title: `${args.action} schedule`, kind: args.action === 'list' ? 'read' : 'other' }),
    },
  ];
}
