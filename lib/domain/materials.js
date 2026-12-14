import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { readTask } from '../primitives/task-io.js';
import { appendLog } from '../primitives/log.js';
import { DAY_RE, isDayKey, localDay, localStamp } from '../primitives/dates.js';
import { validSlug } from '../foundation/slug.js';

const ID_PATTERN = /^M[1-9]\d*$/;

const FIELD_PATTERN = /^- (target|note|slug|sourceSession|createdAt): (.*)$/;

export function assertMaterialDay(value, label = 'date') {
  const date = String(value ?? '').trim();
  if (!isDayKey(date)) throw new Error(`${label} must be a real YYYY-MM-DD day`);
  const [year, month, day] = date.split('-').map(Number);
  const probe = new Date(year, month - 1, day);
  if (probe.getFullYear() !== year || probe.getMonth() !== month - 1 || probe.getDate() !== day) {
    throw new Error(`${label} is not a real calendar date: ${date}`);
  }
  return date;
}

function text(value, label, { required = false, max = 500 } = {}) {
  const result = typeof value === 'string' ? value.trim() : '';
  if (required && !result) throw new Error(`${label} is required`);
  if (/\r|\n/.test(result)) throw new Error(`${label} must be a single line`);
  if (result.length > max) throw new Error(`${label} must be at most ${max} characters`);
  return result;
}

function target(value) {
  const raw = text(value, 'target', { required: true, max: 2000 });
  if (/^https?:\/\//i.test(raw)) {
    const url = new URL(raw);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('only HTTP/HTTPS links are supported');
    return raw;
  }
  if (/^[a-zA-Z]:[\\/]/.test(raw) || raw.startsWith('/') || raw.startsWith('\\')) {
    throw new Error('local material targets must be ledger-relative paths, not absolute paths');
  }
  if (/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(raw)) throw new Error('only HTTP/HTTPS links or ledger-relative paths are supported');
  const normalized = raw.replace(/\\/g, '/');
  const parts = normalized.split('/');
  if (parts.includes('..')) throw new Error('local material targets cannot leave the ledger root');
  const result = parts.filter((part) => part !== '.').join('/');
  if (!result) throw new Error('target is required');
  return result;
}

function materialPath(L, date) {
  return join(L.materials, `${date}.md`);
}

function parseField(raw, label) {
  try {
    const value = JSON.parse(raw);
    if (typeof value !== 'string') throw new Error('not a string');
    return value;
  } catch {
    throw new Error(`invalid ${label} field in material file`);
  }
}

/** Parse one tool-managed daily Markdown file without touching its source targets. */
export function parseMaterialDay(source, date) {
  const day = assertMaterialDay(date);
  const entries = [];
  const ids = new Set();
  let current;
  for (const line of String(source).split(/\r?\n/)) {
    const heading = line.match(/^## (M[1-9]\d*) · (.*)$/);
    if (heading) {
      if (ids.has(heading[1])) throw new Error(`duplicate material id ${heading[1]} in ${day}`);
      ids.add(heading[1]);
      current = { id: heading[1], date: day, title: text(heading[2], 'material title', { required: true, max: 200 }) };
      entries.push(current);
      continue;
    }
    const field = line.match(FIELD_PATTERN);
    if (!field || !current) continue;
    current[field[1]] = parseField(field[2], field[1]);
  }
  for (const entry of entries) {
    entry.target = target(entry.target);
    entry.note = text(entry.note, 'note', { max: 1000 }) || undefined;
    entry.slug = text(entry.slug, 'slug', { max: 200 }) || undefined;
    entry.sourceSession = text(entry.sourceSession, 'sourceSession', { max: 300 }) || undefined;
    entry.createdAt = text(entry.createdAt, 'createdAt', { required: true, max: 40 });
    for (const key of Object.keys(entry)) if (entry[key] === undefined) delete entry[key];
  }
  return entries;
}

function renderMaterialDay(date, entries) {
  const lines = [
    `# Materials · ${date}`,
    '',
    '> Maintained by `todo_material`. Targets and source sessions are references; no file or conversation content is copied here.',
    '',
  ];
  for (const entry of entries) {
    lines.push(`## ${entry.id} · ${entry.title}`);
    lines.push(`- target: ${JSON.stringify(entry.target)}`);
    if (entry.note) lines.push(`- note: ${JSON.stringify(entry.note)}`);
    if (entry.slug) lines.push(`- slug: ${JSON.stringify(entry.slug)}`);
    if (entry.sourceSession) lines.push(`- sourceSession: ${JSON.stringify(entry.sourceSession)}`);
    lines.push(`- createdAt: ${JSON.stringify(entry.createdAt)}`, '');
  }
  return lines.join('\n');
}

export function readMaterialDay(L, value) {
  const date = assertMaterialDay(value);
  const path = materialPath(L, date);
  if (!existsSync(path)) return [];
  return parseMaterialDay(readFileSync(path, 'utf8'), date);
}

export function readMaterials(L) {
  if (!existsSync(L.materials)) return [];
  const entries = [];
  const dates = readdirSync(L.materials)
    .filter((name) => name.endsWith('.md') && DAY_RE.test(name.slice(0, -3)))
    .sort();
  for (const name of dates) entries.push(...readMaterialDay(L, name.slice(0, -3)));
  return entries.sort((a, b) => a.date.localeCompare(b.date) || Number(a.id.slice(1)) - Number(b.id.slice(1)));
}

function nextId(entries) {
  const highest = entries.reduce((value, entry) => Math.max(value, Number(entry.id.slice(1)) || 0), 0);
  return `M${highest + 1}`;
}

export function addMaterial(L, input = {}) {
  const date = assertMaterialDay(input.date || localDay());
  const title = text(input.title, 'title', { required: true, max: 200 });
  const slug = text(input.slug, 'slug', { max: 200 });
  if (slug) {
    if (!validSlug(slug)) throw new Error('slug must be kebab-case');
    if (!readTask(L, slug) && !existsSync(join(L.archived, `${slug}.md`))) throw new Error(`Task not found: ${slug}`);
  }
  const entry = {
    id: '',
    date,
    title,
    target: target(input.target),
    createdAt: localStamp(),
  };
  const note = text(input.note, 'note', { max: 1000 });
  const sourceSession = text(input.sourceSession, 'sourceSession', { max: 300 });
  if (note) entry.note = note;
  if (slug) entry.slug = slug;
  if (sourceSession) entry.sourceSession = sourceSession;
  const entries = readMaterialDay(L, date);
  entry.id = nextId(entries);
  entries.push(entry);
  mkdirSync(L.materials, { recursive: true });
  writeFileSync(materialPath(L, date), renderMaterialDay(date, entries), 'utf8');
  appendLog(L, `todo_material add ${date} ${entry.id} — ${title}${slug ? ` · ${slug}` : ''}`);
  return entry;
}

export function removeMaterial(L, input = {}) {
  const date = assertMaterialDay(input.date);
  const id = text(input.id, 'id', { required: true, max: 20 });
  if (!ID_PATTERN.test(id)) throw new Error('id must look like M1');
  const entries = readMaterialDay(L, date);
  const index = entries.findIndex((entry) => entry.id === id);
  if (index < 0) throw new Error(`Material not found: ${date} ${id}`);
  const [removed] = entries.splice(index, 1);
  const path = materialPath(L, date);
  if (entries.length === 0) unlinkSync(path);
  else writeFileSync(path, renderMaterialDay(date, entries), 'utf8');
  appendLog(L, `todo_material remove ${date} ${id} — ${removed.title}`);
  return removed;
}
