/**
 * Task routes: read one task, save it, and create one from the editor.
 *
 * One route family. Every handler takes a `rootFor` getter rather than a root,
 * because the mounted config can change while the server keeps running.
 */
import { methodOf, queryOf, readJsonBody, rootOf, sendJson } from '../http.js';
import { layout } from '../ledger-paths.js';
import { appendLog } from '../log.js';
import { validSlug } from '../slug.js';
import { taskDetail } from '../snapshot.js';
import { readTask } from '../task-io.js';
import { cmdEdit } from '../task-edit.js';
import { cmdAdd, cmdSetMilestones, cmdSetResources, cmdSetSection, cmdStatus } from '../task-repo.js';
import { getTemplate } from '../templates.js';

const TASK_META_KEYS = ['title', 'description', 'line', 'deadline', 'repeat', 'judge', 'kind', 'parent', 'files', 'priority', 'urgency', 'importance', 'effortHuman', 'effortAi', 'aiDoable', 'goals', 'matrixHidden'];

/** One task with everything the editor can change: meta, derived values, sections. */
export function taskBody(root, slug) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    if (!validSlug(slug)) return { ok: false, kind: 'invalid', message: 'invalid task slug' };
    const L = layout(root);
    const detail = taskDetail(L, slug);
    return { ok: true, kind: 'task', root: L.root, ...detail };
  } catch (error) {
    const message = String(error?.message ?? error);
    return { ok: false, kind: /not found/i.test(message) ? 'missing' : 'error', message };
  }
}

export function saveTaskBody(root, payload) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const slug = String(payload?.slug ?? '').trim();
    if (!validSlug(slug)) return { ok: false, kind: 'invalid', message: 'invalid task slug' };
    const L = layout(root);
    const task = readTask(L, slug);
    if (!task) return { ok: false, kind: 'missing', message: `no such task: ${slug}` };
    const applied = [];
    if (payload?.meta && typeof payload.meta === 'object') {
      const patch = { slug };
      for (const key of TASK_META_KEYS) if (payload.meta[key] !== undefined) patch[key] = payload.meta[key];
      if (Object.keys(patch).length > 1) applied.push(cmdEdit(L, patch));
    }
    if (payload?.status !== undefined && payload.status !== task.meta.status) {
      applied.push(cmdStatus(L, { slug, state: payload.status }));
    }
    const sections = payload?.sections && typeof payload.sections === 'object' ? payload.sections : {};
    for (const name of ['goal', 'acceptance', 'blocker', 'review']) {
      if (sections[name] !== undefined) applied.push(cmdSetSection(L, { slug, section: name, text: String(sections[name]) }));
    }
    if (sections.subtasks !== undefined) applied.push(cmdSetSection(L, { slug, section: 'subtasks', text: sections.subtasks }));
    if (payload?.milestones !== undefined) applied.push(cmdSetMilestones(L, { slug, milestones: payload.milestones }));
    if (payload?.resources !== undefined) applied.push(cmdSetResources(L, { slug, resources: payload.resources }));
    // Time rules are a body section with a dedicated write path (null/[] clears).
    if (payload?.schedule !== undefined) applied.push(cmdEdit(L, { slug, schedule: payload.schedule }));
    if (applied.length) appendLog(L, `panel: saved ${slug}`);
    return { ok: true, kind: 'saved', slug, applied, task: taskDetail(L, slug) };
  } catch (error) {
    return { ok: false, kind: 'invalid', message: String(error?.message ?? error) };
  }
}

export function createTaskBody(root, payload) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const slug = String(payload?.slug ?? '').trim();
    if (!validSlug(slug)) return { ok: false, kind: 'invalid', message: 'slug must be kebab-case, e.g. rebuild-store' };
    const L = layout(root);
    // A template only pre-fills the new task's sections; it is not stored.
    const template = getTemplate(payload?.template, payload?.language);
    // The editor sends the same `meta` envelope the save route takes; a caller
    // using the flat shape (top-level title / line / ...) keeps working too.
    const meta = payload?.meta && typeof payload.meta === 'object' ? payload.meta : {};
    const pick = (key) => (meta[key] !== undefined ? meta[key] : payload?.[key]);
    const files = pick('files');
    const result = cmdAdd(L, {
      slug,
      title: pick('title'),
      description: pick('description'),
      status: payload?.status,
      files: Array.isArray(files) ? files : [],
      line: pick('line') ?? template?.line,
      deadline: pick('deadline'),
      repeat: pick('repeat'),
      judge: pick('judge'),
      kind: pick('kind'),
      parent: pick('parent'),
      priority: pick('priority'),
      urgency: pick('urgency'),
      importance: pick('importance'),
      effortHuman: pick('effortHuman'),
      effortAi: pick('effortAi'),
      aiDoable: pick('aiDoable'),
      goals: pick('goals'),
      schedule: pick('schedule'),
      sourceSession: payload?.sourceSession,
    });
    if (Array.isArray(payload?.resources) && payload.resources.length) {
      cmdSetResources(L, { slug, resources: payload.resources });
    }
    if (template) {
      if (template.goal) cmdSetSection(L, { slug, section: 'goal', text: template.goal });
      if (Array.isArray(template.subtasks) && template.subtasks.length) {
        cmdSetSection(L, { slug, section: 'subtasks', text: template.subtasks.map((item) => `- [ ] ${item}`).join('\n') });
      }
      if (template.acceptance) cmdSetSection(L, { slug, section: 'acceptance', text: template.acceptance });
    }
    // The create form may carry body sections (a template pre-fill or typed
    // text); apply them the same way the save route does, after the template.
    const sections = payload?.sections && typeof payload.sections === 'object' ? payload.sections : {};
    for (const name of ['goal', 'acceptance', 'blocker', 'review']) {
      if (sections[name] !== undefined && sections[name] !== null) cmdSetSection(L, { slug, section: name, text: String(sections[name]) });
    }
    if (sections.subtasks !== undefined && sections.subtasks !== null) cmdSetSection(L, { slug, section: 'subtasks', text: sections.subtasks });
    appendLog(L, `panel: created ${slug}`);
    return { ok: true, kind: 'created', slug, result, task: taskDetail(L, slug) };
  } catch (error) {
    return { ok: false, kind: 'invalid', message: String(error?.message ?? error) };
  }
}

export function createTaskHandler({ rootFor } = {}) {
  return (req, res) => {
    if (methodOf(req) !== 'POST') {
      const body = taskBody(rootOf(rootFor), queryOf(req).slug);
      sendJson(res, body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
      return;
    }
    try {
      readJsonBody(req, (payload, error) => {
        if (error) {
          sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
          return;
        }
        const body = saveTaskBody(rootOf(rootFor), payload);
        sendJson(res, body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
      });
    } catch (error) {
      sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
    }
  };
}

export function createTaskCreateHandler({ rootFor } = {}) {
  return (req, res) => {
    if (methodOf(req) !== 'POST') {
      sendJson(res, 405, { ok: false, kind: 'invalid', message: 'POST required' });
      return;
    }
    try {
      readJsonBody(req, (payload, error) => {
        if (error) {
          sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
          return;
        }
        const body = createTaskBody(rootOf(rootFor), payload);
        sendJson(res, body.ok ? 200 : 400, body);
      });
    } catch (error) {
      sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
    }
  };
}
