import { createClientLogHandler, createIcsHandler, createInitHandler, createProjectionHandler, createSearchHandler, createTemplatesHandler } from './adapters/routes/panel.js';
import { createProfileHandler } from './adapters/routes/profile.js';
import { createArchiveHandler, createBackupHandler, createCompleteHandler, createDropHandler, createExportHandler, createRestoreHandler } from './adapters/routes/records.js';
import { createTaskCreateHandler, createTaskHandler } from './adapters/routes/tasks.js';
import { createOpenHandler, createPreviewHandler, createProbeHandler } from './adapters/routes/resources.js';
import { existsSync } from 'node:fs';
import { globalRoot } from './foundation/home.js';
import { notifyWindows } from './domain/notify-win.js';
import { DEFAULT_BEHAVIOR } from './foundation/defaults.js';
import { readProfile } from './domain/profile.js';
import { sectionBody } from './adapters/prompt.js';
import { buildReminderText, markAnnounced, readReminderState, reminderCandidates, selectUnannounced, writeReminderState } from './domain/reminders.js';
import { sessionAccounting, turnAccounting } from './primitives/accounting.js';
import { recordRoute } from './primitives/route-state.js';
import { activeTasks } from './primitives/task-io.js';
import { toolRank } from './foundation/tool-names.js';
import { layout } from './foundation/ledger-paths.js';
import { appendLog } from './primitives/log.js';
import { createAdminTools } from './adapters/tools/admin.js';
import { createContextTools } from './adapters/tools/context.js';
import { createMaterialsTools } from './adapters/tools/materials.js';
import { createProfileTools } from './adapters/tools/profile.js';
import { createScheduleTools } from './adapters/tools/schedule.js';
import { createTaskReadTools } from './adapters/tools/tasks-read.js';
import { createTaskWriteTools } from './adapters/tools/tasks-write.js';

export const name = 'lanes';

let config = {};
export const inject = ['tools', 'systemPrompt', 'webServer', 'sessions', 'workingDirectory'];

const SECTION_NAME = 'lanes';
const SECTION_ORDER = 180;

/**
 * The behaviour switches in force for one ledger: the profile's values over the
 * shipped defaults, with a broken profile falling back rather than taking the
 * section down. The injected prompt and the Settings preview must agree byte for
 * byte, so both read this — neither keeps its own copy of the merge.
 */
function resolveBehavior(root) {
  if (!root) return { ...DEFAULT_BEHAVIOR };
  try {
    return { ...DEFAULT_BEHAVIOR, ...(readProfile(layout(root)).behavior ?? {}) };
  } catch {
    return { ...DEFAULT_BEHAVIOR };
  }
}

/**
 * Every panel route is `auth: 'required'`, and the field is written out rather
 * than left to the host's default.
 *
 * The default *is* `required` — `webServer.authPolicy()` reads `auth ?? 'required'`
 * — so this changes no behaviour on any host that has the field at all. It is
 * spelled out because the field only exists from `0.2.3-0`: on `0.1.x` and on
 * `0.2.0`–`0.2.2` the server has no admission step whatsoever, no `auth`, and no
 * Host/Origin/`sec-fetch-site` fence. `engines.dsh` therefore refuses those hosts
 * outright; writing the policy here is what keeps the two facts from drifting
 * apart, and it is the line a reviewer of this file needs to see.
 */
function mountRoute(ctx, key, path, handler) {
  try {
    const dispose = ctx.webServer.register({ kind: 'prefix', path, auth: 'required', handler });
    recordRoute(key);
    if (typeof dispose === 'function' && typeof ctx.on === 'function') ctx.on('dispose', dispose);
  } catch (error) {
    recordRoute(key, error);
  }
}

function sessionCwd(ctx, holder) {
  const session = holder?.agent?.session;
  const wd = ctx.workingDirectory;
  if (session && typeof wd?.get === 'function') {
    try {
      const dir = wd.get(session);
      if (typeof dir === 'string' && dir) return dir;
    } catch {
      return process.cwd();
    }
  }
  return process.cwd();
}

/** DSH has used both object and scalar session handles across host surfaces. */
function sessionIdOf(holder) {
  const session = holder?.agent?.session;
  const candidates = [
    typeof session === 'string' ? session : undefined,
    session?.id,
    session?.sessionId,
    session?.key,
    holder?.agent?.sessionId,
    holder?.sessionId,
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string' || !candidate.trim() || /\r|\n/.test(candidate)) continue;
    return candidate.trim().slice(0, 300);
  }
  return undefined;
}

/**
 * The ledger root, in priority order: an explicit `root` argument, the mounted
 * `config.root`, `$LANES_ROOT`, then the global default `$DSH_HOME/lanes`.
 *
 * There is no upward search any more. A ledger that moves with the working
 * directory silently splits into one ledger per project; this one is global so
 * a task registered from anywhere shows up everywhere.
 */
function resolveRoot(ctx, cwd, explicit, { allowCwd = false } = {}) {
  if (typeof explicit === 'string' && explicit.trim()) return layout(explicit.trim()).root;
  const configured = config.root;
  if (typeof configured === 'string' && configured.trim()) return layout(configured.trim()).root;
  const home = globalRoot();
  if (typeof home === 'string' && home.trim()) return layout(home).root;
  if (allowCwd && typeof cwd === 'string' && cwd.trim()) return layout(cwd).root;
  return undefined;
}

function requireRoot(ctx, exec, args, options) {
  const cwd = sessionCwd(ctx, exec);
  const root = resolveRoot(ctx, cwd, args?.root, options);
  if (!root) {
    throw new Error('No ledger root resolved: set `root` on the lanes plugin config, or pass the `root` parameter.');
  }
  return layout(root);
}

const text = (t) => [{ type: 'text', text: t }];

const ROOT_PARAM = {
  root: { type: 'string', description: 'Ledger root (a directory containing `_todo/` or `todo/`). Omit to use the global ledger at `$DSH_HOME/lanes`.' },
};

function register(ctx, definition) {
  try {
    ctx.tools.register(definition);
  } catch {
    return;
  }
}

/** The rules + snapshot text for one turn's session. */
function renderSection(ctx, context) {
  try {
    const root = resolveRoot(ctx, sessionCwd(ctx, context), undefined);
    const behavior = resolveBehavior(root);
    // The owner switched the whole lanes section off in Settings.
    if (behavior.injectPrompt === false) return '';
    const stats = sessionAccounting(context);
    const sessionId = sessionIdOf(context);
    return sectionBody(root, behavior, { stats, sessionId, maxSnapshotChars: config.maxSnapshotChars });
  } catch {
    return '[lanes · section unavailable]\nThe prompt section could not be rendered; todo tools remain available.';
  }
}

export function apply(ctx, incoming = {}) {
  config = incoming;

  try {
    ctx.systemPrompt.section({
      name: SECTION_NAME,
      order: config.sectionOrder ?? SECTION_ORDER,
      text: (context) => renderSection(ctx, context),
    });
    recordRoute('promptSection');
  } catch (error) {
    recordRoute('promptSection', error);
  }

  // The panel and the tools read the same root. `rootFor` is evaluated per
  // request so a config change takes effect without remounting the routes.
  const rootFor = () => resolveRoot(ctx, sessionCwd(ctx), undefined);

  mountRoute(ctx, 'projection', '/lanes/projection', createProjectionHandler({ rootFor }));
  mountRoute(ctx, 'clientLog', '/lanes/client-log', createClientLogHandler({ rootFor }));

  mountRoute(ctx, 'complete', '/lanes/complete', createCompleteHandler({ rootFor }));

  mountRoute(ctx, 'profile', '/lanes/profile', createProfileHandler({ rootFor }));

  mountRoute(ctx, 'task', '/lanes/task', createTaskHandler({ rootFor }));

  mountRoute(ctx, 'taskCreate', '/lanes/task-create', createTaskCreateHandler({ rootFor }));
  mountRoute(ctx, 'templates', '/lanes/templates', createTemplatesHandler());

  mountRoute(ctx, 'init', '/lanes/init', createInitHandler({ rootFor }));

  mountRoute(ctx, 'archive', '/lanes/archive', createArchiveHandler({ rootFor }));

  mountRoute(ctx, 'taskDrop', '/lanes/task-drop', createDropHandler({ rootFor }));
  mountRoute(ctx, 'taskRestore', '/lanes/task-restore', createRestoreHandler({ rootFor }));
  mountRoute(ctx, 'search', '/lanes/search', createSearchHandler({ rootFor }));

  mountRoute(ctx, 'export', '/lanes/export', createExportHandler({ rootFor }));
  mountRoute(ctx, 'ics', '/lanes/ics', createIcsHandler({ rootFor }));

  // Resource pointers: probe (exists / type / size), inline preview (text /
  // image), and "open in the OS default app". All three only accept a target
  // that is a registered resource of a real task.
  mountRoute(ctx, 'resourceProbe', '/lanes/resource-probe', createProbeHandler({ rootFor }));
  mountRoute(ctx, 'resourcePreview', '/lanes/resource-preview', createPreviewHandler({ rootFor }));
  mountRoute(ctx, 'resourceOpen', '/lanes/resource-open', createOpenHandler({ rootFor }));

  mountRoute(ctx, 'backup', '/lanes/backup', createBackupHandler({ rootFor }));

  // Preview route: the exact section text the model receives for this ledger,
  // so the panel's Settings page can show it instead of guessing.
  mountRoute(ctx, 'section', '/lanes/section', (req, res) => {
    const answer = (status, body) => {
      try {
        res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
        res.end(JSON.stringify(body));
      } catch {
        // the response already closed
      }
    };
    try {
      const root = rootFor();
      const behavior = resolveBehavior(root);
      if (behavior.injectPrompt === false) {
        answer(200, { ok: true, kind: 'section', root: root ?? null, enabled: false, text: '' });
        return;
      }
      answer(200, { ok: true, kind: 'section', root: root ?? null, enabled: true, text: sectionBody(root, behavior) });
    } catch (error) {
      answer(500, { ok: false, kind: 'error', message: String(error?.message ?? error) });
    }
  });

  // Turn-end auto-log. A turn that wrote enough to matter records one line, so a
  // later session can see what happened without replaying the conversation. The
  // threshold and the "nothing in progress" exclusion are deliberate: an entry
  // for every three file edits would bury the log in turns that changed no state.
  const loggedTurns = new Map();
  try {
    ctx.on('agent/turn-stopping', (payload) => {
      try {
        const session = payload?.agent?.session;
        const stats = turnAccounting(payload);
        if (!stats || stats.writes < 3) return;
        const root = resolveRoot(ctx, sessionCwd(ctx, payload), undefined);
        if (!root) return;
        const key = String(session?.id ?? 'unknown');
        if (loggedTurns.get(key) === payload.turn) return;
        const L = layout(root);
        const inProgress = activeTasks(L).filter((task) => task.meta.status === 'doing').map((task) => task.meta.slug);
        if (stats.todoWrites === 0 && inProgress.length === 0) return;
        loggedTurns.set(key, payload.turn);
        const ledgerNote =
          stats.todoWrites === 0
            ? `no ledger update this turn while ${inProgress.slice(0, 3).join(', ')} is in progress`
            : stats.statusWrites === 0
              ? `ledger note only (${stats.todoWrites} write), state unchanged`
              : `state advanced ${stats.statusWrites}x`;
        appendLog(L, `[turn ${payload.turn}] ${stats.calls} tools (${stats.writes} write-class); ${ledgerNote}`);
      } catch {
        return;
      }
    });
  } catch {
    // a host without ctx.on() simply gets no turn log
  }

  // Off-conversation reminders: an hourly, unref'd timer that turns due tasks
  // into Windows toasts, so a deadline can reach the user when they are not in a
  // session. It reads the global ledger and a small state file; it never writes
  // tasks. `LANES_REMINDERS=off` disables it (the test runner sets this).
  let effectFn;
  try {
    effectFn = ctx.effect;
  } catch {
    effectFn = undefined;
  }
  if (typeof effectFn === 'function') {
    try {
      effectFn(() => {
        const tick = () => {
          try {
            if (process.env.LANES_REMINDERS === 'off' || process.platform !== 'win32') return;
            const root = globalRoot();
            if (!root) return;
            const L = layout(root);
            if (!existsSync(L.index)) return;
            const behavior = readProfile(L)?.behavior ?? {};
            if (behavior.deadlineAlarm === false) return;
            const alarmDays = Number.isFinite(behavior.alarmDays) ? behavior.alarmDays : DEFAULT_BEHAVIOR.alarmDays;
            const candidates = reminderCandidates(activeTasks(L), { alarmDays });
            const state = readReminderState(L);
            const due = selectUnannounced(candidates, state, { limit: 5 });
            if (!due.length) return;
            for (const candidate of due) {
              const message = buildReminderText(candidate);
              notifyWindows(message.title, message.body);
            }
            writeReminderState(L, markAnnounced(state, due));
          } catch {
            // a reminder tick must never disturb the host
          }
        };
        const timer = setInterval(tick, 60 * 60 * 1000);
        if (typeof timer.unref === 'function') timer.unref();
        const first = setTimeout(tick, 20 * 1000);
        if (typeof first.unref === 'function') first.unref();
        return () => {
          clearInterval(timer);
          clearTimeout(first);
        };
      });
    } catch {
      // a host without effect() simply gets no background reminders
    }
  }

  // Every tool domain registers through one loop. Adding a tool means adding a
  // definition to `lib/tools/<domain>.js`, not appending to this function. The
  // order is pinned in `tool-names.js#TOOL_ORDER` so that regrouping the
  // definitions never reshuffles the list the model reads every turn.
  const bridge = { register, requireRoot, sessionCwd, resolveRoot, sessionIdOf, text, ROOT_PARAM };
  const definitions = [
    createTaskReadTools,
    createTaskWriteTools,
    createScheduleTools,
    createMaterialsTools,
    createProfileTools,
    createContextTools,
    createAdminTools,
  ].flatMap((factory) => factory(ctx, bridge));
  for (const definition of definitions.sort((a, b) => toolRank(a.name) - toolRank(b.name))) {
    register(ctx, definition);
  }
}

export default { name, inject, apply };
