# Task resources: pointers, not copies

A task's Resources section answers one question: *where can I find the things
related to this task?* It stores references only. No file, conversation, image
or document is ever copied into the ledger — a moved file shows up as a path the
owner can fix, never as stale content.

## The two concepts

Everything lives in one place: the task's own `## Resources` / `## 资料` section.
There are three storage kinds, but the panel presents them as **two concepts**:

1. **Related conversations.** The DSH sessions relevant to the task. This merges
   what used to be two UI concepts:
   - the `sourceSession` frontmatter field (the session that created the task),
     and
   - `session:` resource rows.

   Both open with the same "open session" action, so the board shows one
   *Related conversations* group: the source session plus every `session:`
   row, deduplicated by id. Source text pasted into a conversation is **not**
   copied into the ledger — the conversation id is the route back to it.

2. **Path references & links.** Files, images, folders and web URLs, all as
   pointers:
   - `file:` rows accept a path (relative to the ledger root **or** absolute),
     a folder path (trailing `/`), or an image/document filename, with an
     optional `(friendly title)` after whitespace. The panel infers a
     resource-manager-style icon from the suffix and offers "copy full path"
     (absolute targets pass through; relative targets resolve against the
     ledger root). Nothing is previewed or copied.
   - `[title](https://…)` rows are web links, opened in a new tab.

Relative paths are preferred because they survive a machine change, but absolute
paths are accepted because paths harvested from a conversation are often
absolute. The owner decides; a broken path is expected and acceptable — the
ledger indexes pointers, it does not back up files.

## On-disk shape

```
## Resources
- [Spec](https://example.test/spec)
- file: docs/notes.md
- file: <drive>:/data/figure.png (Result figure)
- file: docs/archive/
- session: session-abc (Planning chat)
```

`RESOURCE_KINDS = link | file | session`. `parseResources` / `renderResources`
(`lib/primitives/ledger-markdown.js`) are the only place this grammar is read and written.
`cmdSetResources` (`lib/state/task-repo.js`) validates: a link must be HTTP(S); a path
may be relative or absolute; duplicates fold by (`kind`, normalised target),
with links compared case-insensitively.

## Fields retired / kept

- `meta.files` is a **read-time projection** of the `file` rows, kept for the
  tools, export and the accept/backup paths. It is no longer a write entry point:
  `cmdSetResources` clears it before writing so the body is the single source of
  truth, and `writeTaskAt` re-derives it from the body. Legacy frontmatter
  `files:` and `## Related files` are still read and migrated, never written.
- `sections.files` (a joined string) had no consumer and was removed from the
  task detail. Use `sections.resources` instead.
- `sourceSession` stays in frontmatter: it is the task's creation origin and is
  captured automatically for session routing. The board merely shows it inside
  the merged *Related conversations* group; storage is unchanged.
- `todo_material` (`_todo/materials/YYYY-MM-DD.md`) is a separate, date-indexed
  view of references and is intentionally left as-is.

## Validation and UI behaviour

- Adding a resource validates inline (link prefix, non-empty target) and
  rejects duplicates before saving, so bad entries never round-trip through the
  server just to come back as an error.
- kind labels are localised (`链接 / 路径 / 会话`), not raw `link/file/session`.
- Icons: 💬 session, 🔗 link, 📁 trailing-slash folder, 🖼️ image suffix, 📄
  document suffix, 🗜️ archive, 📎 otherwise. All inferred from the target;
  no kind field was added for file vs image vs folder.
- **Light probe.** When the board opens, each path resource is `stat`ed through
  `/lanes/resource-probe`. A path that no longer exists (or cannot be read) is
  greyed out and struck through with a reason instead of looking live; a folder
  says so, a file shows its size. The probe never reads content and never fails
  the render.
- **Inline preview.** A text or image resource can be previewed in the sidebar:
  text comes back as JSON, an image is streamed from `/lanes/resource-preview`
  with its content type. It is a live view of the path, so a changed file shows
  its new content — nothing is copied into the ledger.
- **Open in the default app.** `/lanes/resource-open` hands a path to the OS
  opener (`Start-Process` on Windows, `open`/`xdg-open` elsewhere). The host
  first checks the target is really one of that task's registered, existing
  resources, so a query string can never open an arbitrary path; when the OS
  cannot open it the panel falls back to copying the full path.
- The editor's old "Related files" textarea is gone: resources are edited in one
  place (the board), so there is no second UI racing the first over the same
  `## Resources` section.
