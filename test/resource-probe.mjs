// Resource pointers are resolved and probed, never copied. The preview/open
// helpers must classify a path from its extension, report a missing path as
// missing instead of throwing, and only ever open a registered resource.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { isAbsoluteTarget, previewKindOf, probeTarget, probeTargets, readPreview, resolveTargetPath } from '../lib/domain/resource-probe.js';
import { approvedTargetPath, openWithDefaultApp } from '../lib/domain/resource-open.js';

const root = mkdtempSync(join(tmpdir(), 'lanes-resource-probe-'));
try {
  mkdirSync(join(root, 'docs'), { recursive: true });
  writeFileSync(join(root, 'docs', 'note.md'), '# hello\n', 'utf8');
  writeFileSync(join(root, 'docs', 'pic.png'), 'not-a-real-png', 'utf8');

  // Path resolution: relative joins the root, absolute passes through.
  assert.equal(resolveTargetPath(root, 'docs/note.md'), join(root, 'docs', 'note.md'));
  assert.equal(resolveTargetPath(root, 'C:/x/y.png'), 'C:\\x\\y.png');
  assert.equal(resolveTargetPath(root, ''), null);
  assert.equal(isAbsoluteTarget('C:\\a'), true);
  assert.equal(isAbsoluteTarget('\\\\srv\\share'), true);
  assert.equal(isAbsoluteTarget('docs/a.md'), false);

  // Preview kind by extension.
  assert.equal(previewKindOf('a/b.PNG'), 'image');
  assert.equal(previewKindOf('a/b.md'), 'text');
  assert.equal(previewKindOf('a/b.exe'), 'other');

  // A probe reports type and size; a directory reports `dir`.
  const fileProbe = probeTarget(root, 'docs/note.md');
  assert.equal(fileProbe.exists, true);
  assert.equal(fileProbe.kind, 'file');
  assert.equal(fileProbe.size, 8);
  assert.equal(fileProbe.preview, 'text');
  assert.equal(probeTarget(root, 'docs').kind, 'dir');

  // A missing path is reported, not thrown.
  const gone = probeTarget(root, 'docs/missing.md');
  assert.equal(gone.exists, false);
  assert.equal(gone.reason, 'missing');
  assert.equal(gone.ok, true, 'a probe never fails the batch');

  // Text preview returns the content; images are classified for streaming.
  const text = readPreview(root, 'docs/note.md');
  assert.equal(text.ok, true);
  assert.equal(text.text, '# hello\n');
  assert.equal(readPreview(root, 'docs/pic.png').kind, 'image');
  assert.equal(readPreview(root, 'docs/missing.md').ok, false);

  // Batch probe keeps order and never throws.
  const batch = probeTargets(root, ['docs/note.md', 'docs/missing.md']);
  assert.equal(batch.items.length, 2);
  assert.equal(batch.items[1].exists, false);

  // "Open" only approves a registered, existing, non-link/non-session target.
  const resources = [
    { kind: 'link', target: 'https://x.test' },
    { kind: 'session', target: 'session-1' },
    { kind: 'file', target: 'docs/note.md' },
    { kind: 'file', target: 'docs/absent.md' },
  ];
  const resolveFor = (value) => resolveTargetPath(root, value);
  assert.equal(approvedTargetPath(resources, 'docs/note.md', resolveFor), join(root, 'docs', 'note.md'));
  assert.equal(approvedTargetPath(resources, 'docs/absent.md', resolveFor), null, 'a missing path is not openable');
  assert.equal(approvedTargetPath(resources, 'https://x.test', resolveFor), null, 'a link is never opened as a file');
  assert.equal(approvedTargetPath(resources, 'docs/other.md', resolveFor), null, 'an unregistered path is refused');
  assert.equal(approvedTargetPath(resources, 'C:/Windows/system32', resolveFor), null, 'no traversal outside the registered set');

  // The spawn wrapper reports success for a platform without shelling out, and
  // degrades to a failure result (never throws) for an empty path.
  const calls = [];
  const fakeSpawn = (cmd, args) => {
    calls.push([cmd, ...args]);
    return { on() {}, unref() {} };
  };
  assert.equal(openWithDefaultApp(join(root, 'docs', 'note.md'), { platform: 'win32', spawnImpl: fakeSpawn }).ok, true);
  assert.equal(calls[0][0], 'powershell.exe');
  // `Start-Process -FilePath '<path>'` in one -Command string: no `-LiteralPath`
  // (Start-Process has no such parameter) and the path survives spaces.
  const command = calls[0].join(' ');
  assert.match(command, /Start-Process -FilePath '/);
  assert.doesNotMatch(command, /-LiteralPath/);
  assert.ok(command.includes(join(root, 'docs', 'note.md').replace(/'/g, "''")), 'the path is embedded, so spaces survive');
  assert.equal(openWithDefaultApp('', { platform: 'linux', spawnImpl: fakeSpawn }).ok, false);

  // A single quote in a path is escaped by doubling, not left to break out.
  calls.length = 0;
  openWithDefaultApp("C:/a/it's b.txt", { platform: 'win32', spawnImpl: fakeSpawn });
  assert.ok(calls[0].join(' ').includes("'C:/a/it''s b.txt'"), 'a quote in the path is escaped for PowerShell');

  console.log('resource-probe: ok');
} finally {
  rmSync(root, { recursive: true, force: true });
}
