import { readProjection } from './projection.js';
import { buildIcs } from './ics.js';
import { searchLedger } from './search.js';
import { getTemplate, listTemplates } from './templates.js';
import { cmdAccept, cmdAcceptDrop, cmdAdd, cmdEdit, cmdRestore, cmdSetMilestones, cmdSetResources, cmdSetSection, cmdStatus, appendLog, backupLedger, ensureLayout, exportBundle, layout, listArchived, listTrash, localStamp, readArchived, readTask, setLedgerLang, taskDetail } from './store.js';
import { DEFAULT_SCORING, readProfile, writeProfile } from './profile.js';

/**
 * The panel reads the same global ledger the tools write to. There is no
 * per-session root any more: one ledger per machine, live in every window.
 */
export function projectionBody(root) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { kind: 'unbound' };
    return readProjection(root);
  } catch (error) {
    return { kind: 'error', message: String(error?.message ?? error) };
  }
}

/**
 * Scaffold the ledger from the panel's first-run button. Same action the
 * `todo_init` tool takes, but reachable without a conversation: a brand-new
 * user who opens the sidebar on an empty machine gets a working ledger.
 */
export function initBody(root, payload) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const L = layout(root);
    ensureLayout(L, { scaffold: true });
    const language = payload?.language === 'zh' ? 'zh' : payload?.language === 'en' ? 'en' : undefined;
    if (language) setLedgerLang(L, language);
    appendLog(L, 'todo_init from panel');
    return { ok: true, kind: 'created', root: L.root };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function archiveBody(root, slug) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const L = layout(root);
    if (slug) {
      const record = readArchived(L, slug);
      if (!record) return { ok: false, kind: 'missing', message: `no archived task: ${slug}` };
      return { ok: true, kind: 'archived-task', slug, root: L.root, meta: record.meta, body: record.body };
    }
    return { ok: true, kind: 'archive', root: L.root, items: listArchived(L), trash: listTrash(L) };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function dropBody(root, payload) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const slug = String(payload?.slug ?? '').trim();
    if (!validSlug(slug)) return { ok: false, kind: 'invalid', message: 'invalid task slug' };
    const L = layout(root);
    if (!readTask(L, slug)) return { ok: false, kind: 'missing', message: `no such task: ${slug}` };
    const stamp = localStamp();
    const reason = typeof payload?.reason === 'string' && payload.reason.trim() ? payload.reason.trim() : 'dropped from the ledger panel';
    const result = cmdAcceptDrop(L, {
      slug,
      reason,
      evidence: `dropped from the ledger panel at ${stamp}`,
      signoff: `owner dropped it from the ledger panel at ${stamp}`,
    });
    appendLog(L, `panel: dropped ${slug} — ${reason}`);
    return { ok: true, kind: 'dropped', slug, result };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function exportBody(root) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    return { ok: true, ...exportBundle(layout(root)) };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function backupBody(root) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    return { ok: true, ...backupLedger(layout(root)) };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function completeBody(root, payload) {
  try {
    const slug = String(payload?.slug ?? '').trim();    if (!/^[a-z0-9][a-z0-9-]*$/.test(slug)) return { ok: false, kind: 'invalid', message: 'invalid task slug' };
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const L = layout(root);
    const task = readTask(L, slug);
    if (!task) return { ok: false, kind: 'missing', message: `no such task: ${slug}` };
    if (task.meta.status !== 'review') {
      return { ok: false, kind: 'not-review', message: `only a task awaiting review can be accepted (current: ${task.meta.status})` };
    }
    const stamp = localStamp();
    const signoff = typeof payload?.signoff === 'string' && payload.signoff.trim().length > 0
      ? payload.signoff.trim()
      : `accepted from the ledger panel at ${stamp}`;
    const evidence = typeof payload?.evidence === 'string' && payload.evidence.trim().length > 0
      ? payload.evidence.trim()
      : `owner accepted the task from the ledger panel at ${stamp}`;
    const files = Array.isArray(task.meta.files) ? task.meta.files.filter((file) => typeof file === 'string') : [];
    const result = cmdAccept(L, { slug, evidence, signoff, files });
    // Panel writes never pass through the agent's tools, so they leave their own
    // marked trace: the snapshot reports them as owner actions.
    appendLog(L, `panel: accepted ${slug}`);
    return { ok: true, kind: 'completed', slug, result };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

const TASK_META_KEYS = ['title', 'description', 'line', 'deadline', 'repeat', 'judge', 'files', 'priority', 'urgency', 'importance', 'effortHuman', 'effortAi', 'aiDoable', 'goals', 'matrixHidden'];

const validSlug = (slug) => /^[a-z0-9][a-z0-9-]*$/.test(String(slug ?? ''));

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
      priority: pick('priority'),
      urgency: pick('urgency'),
      importance: pick('importance'),
      effortHuman: pick('effortHuman'),
      effortAi: pick('effortAi'),
      aiDoable: pick('aiDoable'),
      goals: pick('goals'),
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

function methodOf(req) {
  return String(req?.method ?? 'GET').toUpperCase();
}

function queryOf(req) {
  try {
    const raw = typeof req?.url === 'string' ? req.url : '/';
    return Object.fromEntries(new URLSearchParams(raw.includes('?') ? raw.slice(raw.indexOf('?') + 1) : ''));
  } catch {
    return {};
  }
}

function sendJson(res, status, body) {
  try {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(body));
  } catch {}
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

export function profileBody(root) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const profile = readProfile(layout(root));
    // `root` and `defaults` let the panel — and the same page inside DSH's own
    // Settings dialog — show where the ledger lives and offer a reset without
    // duplicating the coefficient table in the browser.
    return { ok: true, kind: 'profile', root: layout(root).root, ...profile, defaults: { ...DEFAULT_SCORING } };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function saveProfileBody(root, payload) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    if (!payload || typeof payload !== 'object') return { ok: false, kind: 'invalid', message: 'empty profile payload' };
    const next = writeProfile(layout(root), { about: payload.about, goals: payload.goals, creed: payload.creed, scoring: payload.scoring, behavior: payload.behavior, colors: payload.colors });
    return { ok: true, kind: 'saved', ...next };
  } catch (error) {
    return { ok: false, kind: 'invalid', message: String(error?.message ?? error) };
  }
}

export function createProfileHandler({ rootFor } = {}) {
  return (req, res) => {
    const answer = (status, body) => {
      try {
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(body));
      } catch {}
    };
    const method = String(req?.method ?? 'GET').toUpperCase();
    if (method !== 'POST') {
      const body = profileBody(rootOf(rootFor));
      answer(body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
      return;
    }
    try {
      readJsonBody(req, (payload, error) => {
        if (error) {
          answer(400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
          return;
        }
        const body = saveProfileBody(rootOf(rootFor), payload);
        answer(body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
      });
    } catch (error) {
      answer(400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
    }
  };
}

function readJsonBody(req, done) {
  const chunks = [];
  let settled = false;
  const finish = () => {
    if (settled) return;
    settled = true;
    try {
      const text = Buffer.concat(chunks).toString('utf8');
      done(text.length > 0 ? JSON.parse(text) : {});
    } catch (error) {
      done(undefined, error);
    }
  };
  try {
    req.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
    req.on('end', finish);
    req.on('error', (error) => done(undefined, error));
  } catch (error) {
    done(undefined, error);
  }
}

/**
 * `rootFor` is a getter, not a value: the mounted config can change while the
 * server keeps running, and the panel must follow it.
 */
function rootOf(rootFor) {
  try {
    return typeof rootFor === 'function' ? rootFor() : rootFor;
  } catch {
    return undefined;
  }
}

export function createCompleteHandler({ rootFor } = {}) {
  return (req, res) => {
    const answer = (status, body) => {
      try {
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(body));
      } catch {}
    };
    const reply = (payload, error) => {
      if (error) {
        answer(400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
        return;
      }
      let query = {};
      try {
        const raw = typeof req?.url === 'string' ? req.url : '/';
        query = Object.fromEntries(new URLSearchParams(raw.includes('?') ? raw.slice(raw.indexOf('?') + 1) : ''));
      } catch {}
      const merged = { ...query, ...(payload ?? {}) };
      const body = completeBody(rootOf(rootFor), merged);
      answer(body.ok === true ? 200 : body.kind === 'error' ? 500 : 400, body);
    };
    try {
      readJsonBody(req, reply);
    } catch (error) {
      reply(undefined, error);
    }
  };
}

export function createProjectionHandler({ rootFor } = {}) {
  return (req, res) => {
    let body;
    try {
      body = projectionBody(rootOf(rootFor));
    } catch (error) {
      body = { kind: 'error', message: String(error?.message ?? error) };
    }
    try {
      res.writeHead(body.kind === 'error' ? 500 : 200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(body));
    } catch {
      return;
    }
  };
}

export function createInitHandler({ rootFor } = {}) {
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
        const body = initBody(rootOf(rootFor), payload);
        sendJson(res, body.ok ? 200 : body.kind === 'unbound' ? 400 : 500, body);
      });
    } catch (error) {
      sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
    }
  };
}

export function createArchiveHandler({ rootFor } = {}) {
  return (req, res) => {
    const body = archiveBody(rootOf(rootFor), queryOf(req).slug);
    sendJson(res, body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
  };
}

export function restoreBody(root, payload) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const slug = String(payload?.slug ?? '').trim();
    if (!validSlug(slug)) return { ok: false, kind: 'invalid', message: 'invalid task slug' };
    const L = layout(root);
    const result = cmdRestore(L, { slug, state: payload?.state });
    appendLog(L, `panel: restored ${slug}`);
    return { ok: true, kind: 'restored', slug, result, task: taskDetail(L, slug) };
  } catch (error) {
    return { ok: false, kind: 'invalid', message: String(error?.message ?? error) };
  }
}

export function createRestoreHandler({ rootFor } = {}) {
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
        const body = restoreBody(rootOf(rootFor), payload);
        sendJson(res, body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
      });
    } catch (error) {
      sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
    }
  };
}

export function createDropHandler({ rootFor } = {}) {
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
        const body = dropBody(rootOf(rootFor), payload);
        sendJson(res, body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
      });
    } catch (error) {
      sendJson(res, 400, { ok: false, kind: 'invalid', message: String(error?.message ?? error) });
    }
  };
}

export function templatesBody(params) {
  try {
    const lang = String(params?.lang ?? params?.language ?? 'en');
    return { ok: true, kind: 'templates', templates: listTemplates(lang) };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function createTemplatesHandler() {
  return (req, res) => {
    const body = templatesBody(queryOf(req));
    sendJson(res, body.ok ? 200 : 400, body);
  };
}

export function searchBody(root, params) {
  try {
    if (typeof root !== 'string' || !root.trim()) return { ok: false, kind: 'unbound' };
    const scopeRaw = String(params?.scope ?? 'all').toLowerCase();
    const scope = ['all', 'active', 'archived'].includes(scopeRaw) ? scopeRaw : 'all';
    const limit = params?.limit === undefined ? undefined : Number(params.limit);
    return { ok: true, ...searchLedger(root, { query: params?.q ?? params?.query, scope, limit }) };
  } catch (error) {
    return { ok: false, kind: 'error', message: String(error?.message ?? error) };
  }
}

export function createSearchHandler({ rootFor } = {}) {
  return (req, res) => {
    const body = searchBody(rootOf(rootFor), queryOf(req));
    sendJson(res, body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
  };
}

export function createExportHandler({ rootFor } = {}) {
  return (req, res) => {
    const body = exportBody(rootOf(rootFor));
    sendJson(res, body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
  };
}

/**
 * A subscribable calendar feed. Served as `text/calendar` so a phone can add
 * `/lanes/ics` as a subscription URL; nothing is written to the ledger.
 */
export function createIcsHandler({ rootFor } = {}) {
  return (req, res) => {
    try {
      const root = rootOf(rootFor);
      if (typeof root !== 'string' || !root.trim()) {
        res.writeHead(400, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('no ledger');
        return;
      }
      const text = buildIcs(layout(root));
      res.writeHead(200, {
        'content-type': 'text/calendar; charset=utf-8',
        'content-disposition': 'inline; filename="dsh-lanes.ics"',
      });
      res.end(text);
    } catch (error) {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(String(error?.message ?? error));
    }
  };
}

export function createBackupHandler({ rootFor } = {}) {
  return (req, res) => {
    if (methodOf(req) !== 'POST') {
      sendJson(res, 405, { ok: false, kind: 'invalid', message: 'POST required' });
      return;
    }
    const body = backupBody(rootOf(rootFor));
    sendJson(res, body.ok ? 200 : body.kind === 'error' ? 500 : 400, body);
  };
}
