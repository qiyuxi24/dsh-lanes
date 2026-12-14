/**
 * Windows system notifications — the reminder channel.
 *
 * Windows PowerShell 5.1 (`powershell.exe`) exposes the WinRT toast API and
 * shows a real Action-Center notification; PowerShell 7 (`pwsh`) does not, so we
 * always shell out to `powershell.exe`. The script is passed as UTF-16 base64
 * (`-EncodedCommand`) so a title with quotes, emoji or newlines cannot break the
 * command line. Everything here is best-effort: a missing toast must never
 * disturb the plugin.
 */
import { spawn } from 'node:child_process';

/** Escape a value for a single-quoted PowerShell string literal. */
function psQuote(value) {
  return String(value ?? '')
    .replace(/\r?\n/g, ' ')
    .replace(/'/g, "''");
}

/** The PowerShell program that shows one toast. Pure, so it can be asserted. */
export function buildToastScript(title, body) {
  return [
    '$ErrorActionPreference = "Stop"',
    'try {',
    '  [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null',
    '  $t = [Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent([Windows.UI.Notifications.ToastTemplateType]::ToastText02)',
    "  $n = $t.GetElementsByTagName('text')",
    `  $n.Item(0).AppendChild($t.CreateTextNode('${psQuote(title)}')) | Out-Null`,
    `  $n.Item(1).AppendChild($t.CreateTextNode('${psQuote(body)}')) | Out-Null`,
    '  $toast = [Windows.UI.Notifications.ToastNotification]::new($t)',
    "  [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('Microsoft.PowerShell').Show($toast)",
    '} catch { }',
  ].join('\n');
}

/**
 * Show one toast. Returns true when a notification process was started.
 * No-op unless this is Windows, so the same code runs on a macOS/Linux host.
 */
export function notifyWindows(title, body) {
  if (process.platform !== 'win32') return false;
  if (process.env.LANES_REMINDERS === 'off') return false;
  try {
    const encoded = Buffer.from(buildToastScript(title, body), 'utf16le').toString('base64');
    const child = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-EncodedCommand', encoded], {
      stdio: 'ignore',
      windowsHide: true,
      detached: true,
    });
    if (typeof child.unref === 'function') child.unref();
    return true;
  } catch {
    return false;
  }
}
