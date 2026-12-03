import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * `values.md` is the one place a ledger says what its owner is actually
 * aiming at. Importance is judged against these goals — never against a model's
 * momentary opinion — so the file is plain Markdown, hand-readable and
 * versionable in git. The tools write it through a canonical table; reading
 * tolerates a hand-edited file as long as the table keeps its four columns.
 */
export const VALUES_HEAD =
  '# Values and long-term goals\n\n' +
  '> Importance is judged only by how much a task serves one of these goals. ' +
  'Weight is 0–100; a task linked to several goals takes the highest. ' +
  'Keep it short — a handful of real goals, not a wish list.\n\n' +
  '| id | goal | weight | horizon |\n' +
  '| --- | --- | --- | --- |\n';

export function valuesPath(L) {
  return join(L.base, 'values.md');
}

function cleanCell(text) {
  return String(text ?? '').replace(/\|/g, '/').trim();
}

function parseGoals(text) {
  const goals = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|')) continue;
    const cells = trimmed.replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
    if (cells.length < 3) continue;
    if (/^id$/i.test(cells[0]) || /^-{2,}$/.test(cells[0])) continue;
    const id = cells[0].replace(/[`*[\]]/g, '').trim();
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) continue;
    const weight = Number(cells[2]);
    if (!Number.isFinite(weight)) continue;
    goals.push({
      id,
      title: cells[1].replace(/[`*]/g, '').trim(),
      weight: Math.max(0, Math.min(100, Math.round(weight * 10) / 10)),
      horizon: cells[3] ? cells[3].replace(/[`*]/g, '').trim() : '',
    });
  }
  return goals;
}

/** Read the goal table. A missing file or an empty table yields no goals. */
export function readValues(L) {
  const path = valuesPath(L);
  if (!existsSync(path)) return { exists: false, goals: [] };
  return { exists: true, goals: parseGoals(readFileSync(path, 'utf8')) };
}

export function validateGoals(goals) {
  if (!Array.isArray(goals) || !goals.length) throw new Error('goals must be a non-empty array');
  if (goals.length > 20) throw new Error('at most 20 goals');
  const seen = new Set();
  return goals.map((raw) => {
    const id = String(raw?.id ?? '').trim();
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) throw new Error(`invalid goal id: ${id || '(empty)'}`);
    if (seen.has(id)) throw new Error(`duplicate goal id: ${id}`);
    seen.add(id);
    const title = String(raw?.title ?? '').trim();
    if (!title) throw new Error(`goal ${id} needs a title`);
    if (title.length > 120) throw new Error(`goal ${id} title is too long`);
    const weight = Number(raw?.weight);
    if (!Number.isFinite(weight) || weight < 0 || weight > 100) throw new Error(`goal ${id} weight must be 0–100`);
    const horizon = String(raw?.horizon ?? '').trim().slice(0, 40);
    return { id, title, weight: Math.round(weight * 10) / 10, horizon };
  });
}

/** Replace the goal table. Validation happens before anything is written. */
export function writeValues(L, goals) {
  const list = validateGoals(goals);
  const body = list
    .map((g) => `| ${g.id} | ${cleanCell(g.title)} | ${g.weight} | ${cleanCell(g.horizon)} |`)
    .join('\n');
  const path = valuesPath(L);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${VALUES_HEAD}${body}\n`, 'utf8');
  return list;
}
