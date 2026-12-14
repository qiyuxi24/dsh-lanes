/**
 * Milestone and checklist parsing — pure functions over a task body string, no
 * `node:fs`. A domain primitive (L2) that both the store and the projection
 * import directly instead of reaching into each other.
 */
import { sectionText } from '../foundation/format.js';
import { DAY_RE, localDay } from '../primitives/dates.js';

export function parseMilestones(body) {
  const list = [];
  const text = sectionText(String(body ?? ''), 'milestones');
  for (const line of text.split(/\r?\n/)) {
    const m = line.match(/^\s*[-*]\s*\[( |x|X)\]\s*(\d{4}-\d{2}-\d{2})\s+(.+?)\s*$/);
    if (!m) continue;
    list.push({ done: m[1].toLowerCase() === 'x', date: m[2], title: m[3] });
  }
  return list;
}

const milestoneLine = (m) => `- [${m.done ? 'x' : ' '}] ${m.date} ${m.title}`;

export const renderMilestones = (list) => {
  const rows = (Array.isArray(list) ? list : []).map(milestoneLine);
  return rows.length ? rows.join('\n') : '- [ ] ';
};

/** Checkbox list sections (subtasks) share one shape: `- [x] text`. */
export function parseChecklist(body, name = 'subtasks') {
  const list = [];
  for (const line of sectionText(String(body ?? ''), name).split(/\r?\n/)) {
    const m = line.match(/^\s*[-*]\s*\[( |x|X)\]\s*(.*)$/);
    if (m) list.push({ done: m[1].toLowerCase() === 'x', text: m[2] });
  }
  return list;
}

export const renderChecklist = (list) => {
  const rows = (Array.isArray(list) ? list : []).filter((item) => String(item?.text ?? '').trim()).map((item) => `- [${item.done ? 'x' : ' '}] ${String(item.text).trim()}`);
  return rows.length ? rows.join('\n') : '- [ ] ';
};

/** The nearest unfinished milestone, with whole days left (negative = overdue). */
export function nextMilestone(list, today = localDay()) {
  const open = (Array.isArray(list) ? list : []).filter((m) => m && m.done !== true && DAY_RE.test(String(m.date ?? '')));
  if (!open.length) return null;
  const soonest = open.slice().sort((a, b) => a.date.localeCompare(b.date))[0];
  const at = Date.parse(`${soonest.date}T00:00:00`);
  const now = Date.parse(`${today}T00:00:00`);
  const daysLeft = Number.isFinite(at) && Number.isFinite(now) ? Math.round((at - now) / 86400000) : undefined;
  return { date: soonest.date, title: soonest.title, done: false, daysLeft };
}
