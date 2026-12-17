/**
 * The owner profile: about, goals, creed, scoring and colours — the judge
 * for task importance.
 *
 * One module per tool domain, so adding a tool touches one file plus the docs
 * instead of a 1600-line `apply()`. Each factory takes the host bridge helpers
 * it needs (`h`) and returns plain tool definitions; it never resolves a ledger
 * root on its own, so every tool goes through the same `requireRoot`.
 */
import { appendLog } from '../../primitives/log.js';
import { readProfile, writeProfile } from '../../domain/profile.js';

/**
 * @param ctx  the host context, passed through to `h.register`
 * @param h    { register, requireRoot, sessionCwd, resolveRoot, sessionIdOf, text, ROOT_PARAM }
 */
export function createProfileTools(ctx, h) {
  const { requireRoot, text, ROOT_PARAM } = h;
  return [
    {
      name: 'todo_profile',
      description:
        'Read or update the ledger’s user profile (`profile.md`): a short About, the weighted Goals table that judges importance, a Creed of principles, and the behaviour switches (whether the lanes prompt section is injected, whether the per-turn snapshot and its deadline alarm are included, and the snapshot character cap). Importance is judged only against Goals, so keep that table small and honest. Omit every field to read. Passing `goals`, `creed`, `about`, `scoring` or `behavior` replaces only that section. Tasks link to goals through `todo_add` / `todo_update` `goals`.',
      parameters: {
        type: 'object',
        additionalProperties: false,
        properties: {
          about: { type: 'string', description: 'Replace the About section: who the owner is, in a few lines.' },
          creed: {
            type: 'array',
            maxItems: 20,
            items: { type: 'string' },
            description: 'Replace the Creed list: principles that should shape how the agent talks and what it recommends.',
          },
          scoring: {
            type: 'object',
            additionalProperties: false,
            description: 'Optional scoring policy. Omit to keep the current values; all keys are optional numbers.',
            properties: {
              goalFactor: { type: 'number', minimum: 0, maximum: 1, description: 'Weight multiplier on the linked goal (default 0.85).' },
              leverageMax: { type: 'number', minimum: 0, maximum: 100, description: 'Max points added for dependent tasks (default 15).' },
              unlinked: { type: 'number', minimum: 0, maximum: 100, description: 'Importance given to a task with no goal link (default 20).' },
              urgentAt: { type: 'number', minimum: 0, maximum: 100, description: 'Urgency split between the urgent and non-urgent halves (default 50).' },
              importantAt: { type: 'number', minimum: 0, maximum: 100, description: 'Importance split between the important and non-important halves (default 50).' },
              focusHoursPerDay: { type: 'number', minimum: 1, maximum: 24, description: 'Usable focus hours per day for the urgency curve (default 8).' },
              urgencyA: { type: 'number', minimum: 0, maximum: 10, description: 'Urgency sharpness coefficient (default 2.2).' },
              urgencyB: { type: 'number', minimum: 0, maximum: 10, description: 'Human/AI blend coefficient (default 1.6).' },
              urgencyC: { type: 'number', minimum: -10, maximum: 10, description: 'Urgency offset coefficient (default 0.6).' },
            },
          },
          goals: {
            type: 'array',
            maxItems: 20,
            description: 'Replace the goal table; omit to keep it.',
            items: {
              type: 'object',
              additionalProperties: false,
              properties: {
                id: { type: 'string', description: 'Kebab-case id used by tasks, e.g. g-career.' },
                title: { type: 'string', description: 'What the goal is, in the owner’s words.' },
                weight: { type: 'number', minimum: 0, maximum: 100, description: 'How much this goal matters to the owner, 0–100.' },
                horizon: { type: 'string', description: 'Optional time horizon, e.g. "2027-06-30" (a date gives a real deadline) or "6 months".' },
                metric: { type: 'string', maxLength: 60, description: 'Optional SMART "measurable" label: what the target percent counts, e.g. "% 课程通过".' },
                target: { type: 'number', minimum: 0, maximum: 100, description: 'Optional percent of this goal’s linked tasks that must be done (review/archived) to count as met. Omit for "all tasks".' },
              },
              required: ['id', 'title', 'weight'],
            },
          },
          behavior: {
            type: 'object',
            additionalProperties: false,
            description: 'Optional behaviour switches; omit to keep the current values. They are read on the Host at prompt-assembly time, so a change applies from the next turn.',
            properties: {
              injectPrompt: { type: 'boolean', description: 'Inject the lanes prompt section at all (default true).' },
              includeSnapshot: { type: 'boolean', description: 'Include the per-turn ledger snapshot in that section (default true).' },
              deadlineAlarm: { type: 'boolean', description: 'Include the [Deadline board] deadline alarm inside the snapshot (default true).' },
              alarmDays: { type: 'number', minimum: 0, maximum: 30, description: 'How many days ahead the alarm reaches, 0–30 (default 7).' },
              maxSnapshotChars: { type: 'number', minimum: 200, maximum: 20000, description: 'Snapshot character cap (default 4000).' },
            },
          },
          ...ROOT_PARAM,
        },
      },
      output: {
        schema: {
          type: 'object',
          additionalProperties: false,
          properties: {
            root: { type: 'string' },
            about: { type: 'string' },
            goals: { type: 'array', items: { type: 'object' } },
            creed: { type: 'array', items: { type: 'string' } },
            scoring: { type: 'object' },
            behavior: { type: 'object' },
            message: { type: 'string' },
          },
          required: ['root', 'goals', 'creed', 'message'],
        },
        render: (_a, v) => text(v.message),
      },
      execute(args, exec) {
        const L = requireRoot(ctx, exec, args);
        const reading = args.goals === undefined && args.creed === undefined && args.about === undefined && args.scoring === undefined && args.behavior === undefined;
        if (reading) {
          const current = readProfile(L);
          const lines = [];
          if (current.about) lines.push(current.about);
          if (current.goals.length) {
            lines.push(`${current.goals.length} goal(s):`);
            for (const g of current.goals) lines.push(`- ${g.id} [${g.weight}] ${g.title}${g.horizon ? ` (${g.horizon})` : ''}${g.metric ? ` · ${g.metric}` : ''}${g.target !== null && g.target !== undefined ? ` · target ${g.target}%` : ''}`);
          } else lines.push('(no goals yet — importance falls back to the lane)');
          if (current.creed.length) {
            lines.push('creed:');
            for (const line of current.creed) lines.push(`- ${line}`);
          }
          const b = current.behavior;
          lines.push(`behavior: injectPrompt=${b.injectPrompt} includeSnapshot=${b.includeSnapshot} deadlineAlarm=${b.deadlineAlarm} alarmDays=${b.alarmDays} maxSnapshotChars=${b.maxSnapshotChars}`);
          return Promise.resolve({ root: L.root, ...current, message: lines.join('\n') });
        }
        const next = writeProfile(L, { goals: args.goals, creed: args.creed, about: args.about, scoring: args.scoring, behavior: args.behavior });
        appendLog(L, `todo_profile — profile updated (${next.goals.length} goal(s), ${next.creed.length} creed line(s))`);
        return Promise.resolve({
          root: L.root,
          ...next,
          message: `updated ${L.dir}/profile.md — ${next.goals.length} goal(s), ${next.creed.length} creed line(s)`,
        });
      },
      presentCall: () => ({ card: 'generic', title: 'user profile', kind: 'other' }),
    },
  ];
}
