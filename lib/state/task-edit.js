/**
 * `todo_edit` — the metadata edit command.
 *
 * One function, because an edit is one atomic rewrite: every field is compared
 * against the current frontmatter, collected into a change list, and written
 * once with the index, queue and log all updated together. Split out of
 * `task-repo.js` only because it is the longest single command there; the
 * behaviour is unchanged.
 */
import { EXPLORE_LANE_CAP, KINDS, LANES, laneId, laneLetter } from '../foundation/defaults.js';
import { PRIORITIES, daysUntil, localDay, parseDeadline } from '../primitives/dates.js';
import { ledgerLang } from '../primitives/language.js';
import { appendLog } from '../primitives/log.js';
import { existsSync } from 'node:fs';
import { loadState, saveState } from './ledger-state.js';
import { parseResources, removeSection, renderResources, replaceSection } from '../primitives/ledger-markdown.js';
import { validSlugLike } from '../foundation/slug.js';
import { goalTagsValue, hoursValue, repeatValue, scoreValue } from '../domain/task-fields.js';
import { activeTasks, displayText, readTask, taskPath, writeTaskAt } from '../primitives/task-io.js';
import { renderRules, rulesFromLines } from '../domain/task-schedule.js';

/**
 * Edit the scheduling metadata of an existing task in place.
 *
 * This is the write path for everything that is fixed at creation time but
 * changes over a task's life: the lane, the deadline, who judges it, the file
 * list, and the human priority override. Before this existed the only way to
 * move a deadline was to hand-edit the frontmatter, which is exactly the kind
 * of write the ledger is supposed to keep away from the agent.
 *
 * Pass `undefined` to leave a field alone, `null` to clear it.
 */
export function cmdEdit(L, { slug, title, description, line, deadline, repeat, judge, kind, parent, files, priority, urgency, importance, effortHuman, effortAi, aiDoable, goals, matrixHidden, schedule }) {
  if (!validSlugLike(slug)) throw new Error('invalid task slug');
  const t = readTask(L, slug);
  if (!t) throw new Error(`Task not found: ${slug}`);
  const meta = t.meta;
  const changes = [];

  if (title !== undefined) {
    const next = typeof title === 'string' ? title.trim() : '';
    if (!next) throw new Error('title must be a non-empty string');
    if (next !== meta.title) {
      meta.title = next;
      // Keep the body's `# heading` in step with the frontmatter title.
      t.body = t.body.replace(/^#\s+.*$/m, () => `# ${next}`);
      changes.push(`title → ${next}`);
    }
  }

  if (description !== undefined) {
    if (description !== null) {
      const next = typeof description === 'string' ? description.trim() : '';
      if (!next) throw new Error('description must be a non-empty string (pass null to clear it)');
      if (next !== meta.description) {
        meta.description = next;
        changes.push(`description → ${next}`);
      }
    } else if (meta.description !== undefined) {
      delete meta.description;
      changes.push('description cleared');
    }
  }

  if (kind !== undefined) {
    if (kind === null) {
      if (meta.kind !== undefined) {
        delete meta.kind;
        changes.push('kind cleared');
      }
    } else {
      const k = String(kind).trim().toLowerCase();
      if (!KINDS.includes(k)) throw new Error(`kind must be one of ${KINDS.join(' / ')}`);
      if (meta.kind !== k) {
        meta.kind = k;
        changes.push(`kind → ${k}`);
      }
    }
  }

  if (parent !== undefined) {
    if (parent === null) {
      if (meta.parent !== undefined) {
        delete meta.parent;
        changes.push('parent cleared');
      }
    } else {
      const p = String(parent).trim();
      if (!validSlugLike(p)) throw new Error('parent must be a task slug');
      if (p === slug) throw new Error('a task cannot be its own parent');
      if (!existsSync(taskPath(L, p)) && !existsSync(taskPath(L, p, 'archived'))) throw new Error(`parent task not found: ${p}`);
      if (meta.parent !== p) {
        meta.parent = p;
        changes.push(`parent → ${p}`);
      }
    }
  }

  if (line !== undefined) {
    if (line === null) {
      if (meta.line !== undefined) {
        delete meta.line;
        changes.push('line cleared');
      }
    } else {
      const lane = laneId(line);
      if (!lane) throw new Error(`line must be one of ${LANES.join(' / ')}`);
      const current = laneId(meta.line);
      if (lane === 'explore' && current !== 'explore') {
        const running = activeTasks(L).filter(
          (other) => other.meta.slug !== slug && laneId(other.meta.line) === 'explore',
        );
        if (running.length >= EXPLORE_LANE_CAP) {
          throw new Error(
            `The explore lane is full (cap ${EXPLORE_LANE_CAP}): ${running.map((o) => o.meta.slug).join(', ')}. Close one, or move this task to graded / main / creative.`,
          );
        }
      }
      // Leaving the no-judge lane clears the placeholder judge unless one is set explicitly.
      if (lane !== 'explore' && meta.judge === 'none' && judge === undefined) {
        delete meta.judge;
        changes.push('judge cleared (left the explore lane)');
      }
      if (lane !== current) {
        meta.line = laneLetter(lane);
        changes.push(`lane → ${lane}`);
      }
      if (lane === 'explore' && !meta.judge) {
        meta.judge = 'none';
        changes.push('judge → none (explore lane default)');
      }
    }
  }

  if (deadline !== undefined) {
    if (deadline === null) {
      if (meta.deadline !== undefined) {
        delete meta.deadline;
        changes.push('deadline cleared');
      }
    } else {
      const parsed = parseDeadline(deadline);
      if (!parsed) throw new Error('deadline must be YYYY-MM-DD or YYYY-MM-DD HH:mm (pass null to clear it)');
      if (parsed.text !== meta.deadline) {
        meta.deadline = parsed.text;
        const left = daysUntil({ deadline: parsed.text });
        changes.push(`deadline → ${parsed.text} (${left < 0 ? `overdue ${-left}d` : left === 0 ? 'due today' : `in ${left}d`})`);
      }
    }
  }

  if (repeat !== undefined) {
    if (repeat === null) {
      if (meta.repeat !== undefined) {
        delete meta.repeat;
        changes.push('repeat cleared');
      }
    } else {
      const rule = repeatValue(repeat);
      if (!rule) {
        if (meta.repeat !== undefined) {
          delete meta.repeat;
          changes.push('repeat cleared');
        }
      } else if (rule !== meta.repeat) {
        meta.repeat = rule;
        changes.push(`repeat → ${rule}`);
      }
    }
  }

  if (judge !== undefined) {
    if (judge === null) {
      if (meta.judge !== undefined) {
        delete meta.judge;
        changes.push('judge cleared');
      }
    } else {
      const next = String(judge).trim();
      if (!next) throw new Error('judge must be a non-empty string (pass null to clear it)');
      if (next !== meta.judge) {
        meta.judge = next;
        changes.push(`judge → ${next}`);
      }
    }
  }

  for (const [key, raw, label] of [['urgency', urgency, 'urgency'], ['importance', importance, 'importance']]) {
    if (raw === undefined) continue;
    if (raw === null) {
      if (meta[key] !== undefined) {
        delete meta[key];
        changes.push(`${label} cleared`);
      }
      continue;
    }
    const next = scoreValue(raw, label);
    if (String(next) !== String(meta[key])) {
      meta[key] = next;
      changes.push(`${label} → ${next}`);
    }
  }

  for (const [key, raw, label] of [['effortHuman', effortHuman, 'effortHuman'], ['effortAi', effortAi, 'effortAi']]) {
    if (raw === undefined) continue;
    if (raw === null) {
      if (meta[key] !== undefined) {
        delete meta[key];
        changes.push(`${label} cleared`);
      }
      continue;
    }
    const next = hoursValue(raw, label);
    if (String(next) !== String(meta[key])) {
      meta[key] = next;
      changes.push(`${label} → ${next}h`);
    }
  }

  if (goals !== undefined) {
    const nextTags = goalTagsValue(L, goals);
    if (nextTags === null) {
      if (Array.isArray(meta.goals) && meta.goals.length) {
        delete meta.goals;
        changes.push('goals cleared');
      }
    } else if (JSON.stringify(nextTags) !== JSON.stringify(meta.goals ?? [])) {
      meta.goals = nextTags;
      changes.push(nextTags.length ? `goals → ${nextTags.join(', ')}` : 'goals cleared');
    }
  }

  if (aiDoable !== undefined) {
    if (aiDoable === null) {
      if (meta.aiDoable !== undefined) {
        delete meta.aiDoable;
        changes.push('aiDoable cleared');
      }
    } else if (typeof aiDoable !== 'boolean') {
      throw new Error('aiDoable must be true or false (pass null to clear it)');
    } else if (meta.aiDoable !== aiDoable && String(meta.aiDoable) !== String(aiDoable)) {
      meta.aiDoable = aiDoable;
      changes.push(`aiDoable → ${aiDoable}`);
    }
  }

  // A task can be kept off the Eisenhower matrix without leaving the ledger.
  if (matrixHidden !== undefined) {
    if (matrixHidden === null) {
      if (meta.matrixHidden !== undefined) {
        delete meta.matrixHidden;
        changes.push('matrixHidden cleared');
      }
    } else if (typeof matrixHidden !== 'boolean') {
      throw new Error('matrixHidden must be true or false (pass null to clear it)');
    } else if (meta.matrixHidden !== matrixHidden && String(meta.matrixHidden) !== String(matrixHidden)) {
      meta.matrixHidden = matrixHidden;
      changes.push(`matrixHidden → ${matrixHidden}`);
    }
  }

  if (files !== undefined) {
    const next = files === null ? [] : Array.isArray(files) ? files.map((f) => String(f).trim()).filter(Boolean) : null;
    if (next === null) throw new Error('files must be an array of paths');
    const resources = parseResources(t.body);
    const current = resources.filter((r) => r.kind === 'file').map((r) => r.target);
    if (JSON.stringify(next) !== JSON.stringify(current)) {
      const others = resources.filter((r) => r.kind !== 'file');
      const merged = [...others, ...next.map((f) => ({ kind: 'file', target: f, title: f }))];
      t.body = replaceSection(t.body, 'resources', renderResources(merged), ledgerLang(L));
      meta.files = next;
      changes.push(next.length ? `files → ${next.join(', ')}` : 'files cleared');
    }
    // The legacy `## Related files` body section is retired so the two can never drift.
    const stripped = removeSection(t.body, 'files');
    if (stripped !== t.body) {
      t.body = stripped;
      if (!changes.length) changes.push('legacy Related-files body section dropped');
    }
  }

  if (priority !== undefined) {
    if (priority === null || String(priority).trim().toLowerCase() === 'derived') {
      if (meta.priority !== undefined || meta.prioritySource !== undefined) {
        delete meta.priority;
        delete meta.prioritySource;
        changes.push('priority override cleared (back to the deadline-derived ladder)');
      }
    } else {
      const level = String(priority).trim().toUpperCase();
      if (!PRIORITIES.includes(level)) throw new Error(`priority must be one of ${PRIORITIES.join(' / ')} or "derived"`);
      if (meta.priority !== level || meta.prioritySource !== 'human') {
        meta.priority = level;
        meta.prioritySource = 'human';
        changes.push(`priority → ${level} (human override)`);
      }
    }
  }

  if (schedule !== undefined) {
    const rules = rulesFromLines(schedule);
    if (!rules || rules.length === 0) {
      const stripped = removeSection(t.body, 'schedule');
      if (stripped !== t.body) {
        t.body = stripped;
        changes.push('schedule cleared');
      }
    } else {
      t.body = replaceSection(t.body, 'schedule', renderRules(rules), ledgerLang(L));
      changes.push(`schedule → ${rules.length} rule(s)`);
    }
  }

  if (!changes.length) return `${slug}: nothing to change`;
  meta.updated = localDay();
  writeTaskAt(L, t.path, meta, t.body);

  const { indexItems, queueRefs } = loadState(L);
  const idx = indexItems.find((i) => i.slug === slug);
  const shown = displayText(meta) || meta.title || slug;
  if (idx) idx.title = shown;
  else indexItems.push({ status: meta.status, slug, title: shown, link: `tasks/${slug}.md` });
  saveState(L, { indexItems, queueRefs });
  appendLog(L, `todo_edit ${slug} — ${changes.join('; ')}`);
  return `${slug}: ${changes.join('; ')}`;
}
