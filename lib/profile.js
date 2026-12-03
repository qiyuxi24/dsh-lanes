import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/**
 * `profile.md` is the one place a ledger says who its owner is and what they
 * are aiming at: a free-form about section, a weighted goal table, and a short
 * creed of principles. Important is judged ONLY against the Goals table — the
 * about/creed sections are context, never a score input — so the score cannot
 * drift with wording. The file is plain Markdown and belongs to the owner;
 * the tool writes a canonical shape, reading tolerates hand edits.
 */
export const PROFILE_HEAD =
  '# Profile\n\n' +
  '> Importance is judged only by the Goals table: a task takes the weight of the highest goal it serves. ' +
  'About and Creed are context the agent must respect, not scores.\n\n';

const ABOUT = '## About';
const GOALS = '## Goals';
const CREED = '## Creed';
const SCORING = '## Scoring';
const GOAL_TABLE = '| id | goal | weight | horizon |\n| --- | --- | --- | --- |\n';

/**
 * Every coefficient the matrix uses. They live in the profile, not in code, so
 * changing how importance or the quadrant split behaves is an edit — not a
 * rebuild. Missing keys fall back to these values.
 */
export const DEFAULT_SCORING = {
  goalFactor: 0.85,
  leverageMax: 15,
  unlinked: 20,
  urgentAt: 50,
  importantAt: 50,
  focusHoursPerDay: 8,
  urgencyA: 2.2,
  urgencyB: 1.6,
  urgencyC: 0.6,
};

const SCORING_RANGES = {
  goalFactor: [0, 1],
  leverageMax: [0, 100],
  unlinked: [0, 100],
  urgentAt: [0, 100],
  importantAt: [0, 100],
  focusHoursPerDay: [1, 24],
  urgencyA: [0, 10],
  urgencyB: [0, 10],
  urgencyC: [-10, 10],
};

export function profilePath(L) {
  return join(L.base, 'profile.md');
}

function sections(text) {
  const out = { about: [], goals: [], creed: [], scoring: [] };
  let current = null;
  for (const line of text.split(/\r?\n/)) {
    const heading = line.match(/^##\s+(.+?)\s*$/);
    if (heading) {
      const name = heading[1].toLowerCase();
      current = name === 'about' ? 'about' : name === 'goals' ? 'goals' : name === 'creed' ? 'creed' : name === 'scoring' ? 'scoring' : null;
      continue;
    }
    if (current) out[current].push(line);
  }
  return out;
}

function parseGoals(lines) {
  const goals = [];
  for (const line of lines) {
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

function parseCreed(lines) {
  return lines
    .map((line) => line.trim())
    .filter((line) => line.startsWith('- '))
    .map((line) => line.slice(2).trim())
    .filter(Boolean);
}

function parseScoring(lines) {
  const out = { ...DEFAULT_SCORING };
  for (const line of lines) {
    const match = line.match(/^\s*[-*]?\s*([A-Za-z]+)\s*:\s*(-?\d+(?:\.\d+)?)\s*$/);
    if (!match) continue;
    const key = match[1];
    const range = SCORING_RANGES[key];
    if (!range) continue;
    const value = Number(match[2]);
    if (!Number.isFinite(value)) continue;
    out[key] = Math.max(range[0], Math.min(range[1], value));
  }
  return out;
}

export function validateScoring(input) {
  const merged = { ...DEFAULT_SCORING, ...(input && typeof input === 'object' ? input : {}) };
  const out = {};
  for (const [key, [lo, hi]] of Object.entries(SCORING_RANGES)) {
    const raw = merged[key];
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new Error(`scoring ${key} must be a number`);
    if (value < lo || value > hi) throw new Error(`scoring ${key} must be within ${lo}–${hi}`);
    out[key] = Math.round(value * 100) / 100;
  }
  return out;
}

export function readProfile(L) {
  const path = profilePath(L);
  if (!existsSync(path)) {
    return { exists: false, about: '', goals: [], creed: [], scoring: { ...DEFAULT_SCORING } };
  }
  const parsed = sections(readFileSync(path, 'utf8'));
  return {
    exists: true,
    about: parsed.about.join('\n').trim(),
    goals: parseGoals(parsed.goals),
    creed: parseCreed(parsed.creed),
    scoring: parseScoring(parsed.scoring),
  };
}

export function validateGoals(goals) {
  if (!Array.isArray(goals)) throw new Error('goals must be an array');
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

const clean = (text) => String(text ?? '').replace(/\|/g, '/').trim();

/** Replace only the sections passed; the others keep their current content. */
export function writeProfile(L, { about, goals, creed, scoring } = {}) {
  const path = profilePath(L);
  const current = existsSync(path) ? readProfile(L) : { about: '', goals: [], creed: [], scoring: { ...DEFAULT_SCORING } };
  const nextAbout = about === undefined ? current.about : String(about).trim();
  const nextGoals = goals === undefined ? current.goals : validateGoals(goals);
  const nextCreed = creed === undefined
    ? current.creed
    : (Array.isArray(creed) ? creed : [creed]).map((line) => String(line).trim()).filter(Boolean);
  const nextScoring = scoring === undefined ? current.scoring : validateScoring({ ...current.scoring, ...scoring });
  const body = [
    `${PROFILE_HEAD}${ABOUT}`,
    nextAbout || '_(not set)_',
    '',
    GOALS,
    GOAL_TABLE + nextGoals.map((g) => `| ${g.id} | ${clean(g.title)} | ${g.weight} | ${clean(g.horizon)} |`).join('\n'),
    '',
    SCORING,
    Object.entries(nextScoring).map(([key, value]) => `- ${key}: ${value}`).join('\n'),
    '',
    CREED,
    nextCreed.length ? nextCreed.map((line) => `- ${line}`).join('\n') : '_(none)_',
    '',
  ].join('\n');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, body, 'utf8');
  return { about: nextAbout, goals: nextGoals, creed: nextCreed, scoring: nextScoring };
}
