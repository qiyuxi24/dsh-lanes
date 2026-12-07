# WeChat schedule radar (optional local adapter)

> **Not part of the `dsh-lanes` plugin bundle.** `package.json`'s `files` list does not include
> `tools/`, so nothing here ships to npm. This is a local helper you run yourself on your own machine.

## What it is

A read-only poller over the **already decrypted** WeChat 4.x message databases (the `out/plain/*.db`
produced by the export tool in `D:\Github\QQ bot\_wechat_export`). It scans new text messages for
schedule-shaped ones — a date ("今天 / 明天 / 周五 / 12月3日") plus a time or an action word
("开会 / 交 / 截止 / 面试 / 组会 / 答辩 ...") — and writes a JSON list of candidates.

It is a **recall filter**, not an oracle: it surfaces messages worth a look, and a human (or the
agent, via the ledger) confirms them. Regex will always have false positives.

## What it deliberately does NOT do

- **Never decrypts, never reads process memory.** Decryption and key recovery stay in the QQ-bot
  export tool. Point `--db-dir` at plaintext files only.
- **Never copies message bodies into a repository or the cloud.** The candidate file defaults to the
  OS temp directory; it is not written under this repo.
- **Never writes** to WeChat's databases. It copies a `.db` (+ `-wal`/`-shm`) to a scratch dir so a
  normal read-only SQLite connection can replay the WAL, then deletes the copy.

## Usage

Run with an interpreter that has `zstandard` installed — the export tool's venv already does:

```powershell
$py = "D:\Github\QQ bot\_wechat_export\.venv\Scripts\python.exe"
& $py tools/wechat-radar/scan_schedule.py --db-dir "D:\Github\QQ bot\_wechat_export\out\plain" --days-back 60
```

Output (default `<temp>/wechat-radar/schedule_candidates.json`):

```json
{
  "generated_at": "2026-12-07 18:00:00",
  "count": 25,
  "candidates": [
    { "time": "2026-10-12 09:00:00", "from": "wxid_...", "when": {"date": "2026-10-12", "time": "11:30"},
      "title": "明天早上下课后11点半", "score": 7, "matched": ["date:明天","time:11:30","action"], "text": "..." }
  ]
}
```

Options:

| Flag | Meaning |
|---|---|
| `--db-dir` | directory of decrypted `*.db` files (required) |
| `--out` | candidate JSON path (default: `<temp>/wechat-radar/schedule_candidates.json`) |
| `--days-back` | first-run lookback in days (default 30) |
| `--watch N` | poll every N seconds instead of one shot |
| `--peer WXID` | keep only these senders (repeatable) — e.g. the one conversation you care about |
| `--limit` | max candidates per run (default 200) |

Progress is kept in `.radar_cursor.json` next to the output, so a `--watch` loop only reports new
messages.

## Recommended flow

1. The QQ-bot export tool decrypts and keeps `out/plain/` fresh (run it on login, or after a message
   burst).
2. This radar polls that folder and writes candidates.
3. The ledger turns confirmed candidates into tasks / timetable entries — either by hand, or through
   the agent reading the candidate file. (A dedicated importer tool is the next step; for now the
   agent can read the JSON and call `todo_add` / `todo_schedule`.)

## Caveats

- WeChat 4.x schema is version-sensitive; a WeChat upgrade may change `message_content` encoding or
  table names. `WCDB_CT_message_content == 4` content is zstd; plain text needs no decompression.
- Some conversation tables in a merged/`_wal` database can be individually corrupt; the scanner skips
  a bad table and keeps going.
- This touches your own private messages. Keep `--out` on a local, non-synced path and never commit
  the candidate JSON.
