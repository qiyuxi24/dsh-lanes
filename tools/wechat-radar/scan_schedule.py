#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""WeChat schedule radar — a LOCAL, read-only adapter.

What it does
------------
Polls an *already decrypted* WeChat message database directory (the
`out/plain/` folder produced by the QQ-bot export tool) for new text messages
and extracts schedule-shaped ones: a relative/absolute date plus a time or an
action word (开会 / 交 / 截止 / 面试 / 组会 ...). It writes a small JSON list of
candidates that a human (or the ledger importer) can turn into tasks.

What it deliberately does NOT do
--------------------------------
* It never decrypts anything and never reads process memory — decryption stays
  in the QQ-bot export tool. Point `--db-dir` at plaintext SQLite files only.
* It never copies message bodies into a repository or a cloud. By default the
  candidate file lives under the OS temp directory.
* It is one-way: it only reads, and writes one JSON file.

The database shape is WeChat 4.x: every conversation is a `Msg_<md5>` table
with `local_id / create_time / local_type / real_sender_id / message_content /
WCDB_CT_message_content`, and a `Name2Id(rowid, user_name)` map. Text messages
are `local_type & 0xffffffff == 1`; content may be zstd-compressed bytes
(needs the optional `zstandard` module) or plain TEXT.

Usage
-----
    python scan_schedule.py --db-dir <.../out/plain> [--days-back 30]
    python scan_schedule.py --db-dir <.../out/plain> --watch 20

Run it with an interpreter that has `zstandard` (the export tool's `.venv`).
"""
from __future__ import annotations

import argparse
import glob
import json
import os
import re
import shutil
import sqlite3
import sys
import tempfile
import time
from datetime import datetime, timedelta
from pathlib import Path

try:  # optional: only needed when WCDB_CT_message_content == 4
    import zstandard as zstd
    _ZSTD = zstd.ZstdDecompressor()
except Exception:  # pragma: no cover - depends on interpreter
    _ZSTD = None

# ---- signal vocabulary ------------------------------------------------------
DATE_WORDS = {"今天": 0, "明天": 1, "后天": 2, "大后天": 3}
WEEKDAY = {"一": 0, "二": 1, "三": 2, "四": 3, "五": 4, "六": 5, "日": 6, "天": 6,
           "1": 0, "2": 1, "3": 2, "4": 3, "5": 4, "6": 5, "7": 6}
ACTION = re.compile(
    r"(开会|会议|例会|组会|见面|见个面|聚餐|吃饭|交|提交|截止|ddl|deadline|报名|面试|考试|"
    r"答辩|上课|实验|汇报|报告|作业|签到|讲座|活动|出发|集合|约|面谈|面试|面试|课|验收|"
    r"评审|复盘|讨论|面基|接我|送|机场|车站|医院|体检|拍照)", re.I)
IMPERATIVE = re.compile(r"(要|得|需要|记得|别忘|安排|定在|改到|约在|约到|统一|务必|提前|提醒)")

CN_NUM = {"零": 0, "一": 1, "二": 2, "两": 2, "三": 3, "四": 4, "五": 5, "六": 6,
          "七": 7, "八": 8, "九": 9, "十": 10}


def cn_int(s: str) -> int | None:
    s = s.strip()
    if not s:
        return None
    if s.isdigit():
        return int(s)
    if s == "十":
        return 10
    if "十" in s:
        a, _, b = s.partition("十")
        tens = CN_NUM.get(a, 0) if a else 1
        ones = CN_NUM.get(b, 0) if b else 0
        return tens * 10 + ones
    return CN_NUM.get(s)


DATE_CN = re.compile(r"(\d{1,2}|[一二两三四五六七八九十]{1,3})\s*月\s*(\d{1,2}|[一二两三四五六七八九十]{1,3})\s*[日号]")
DATE_ISO = re.compile(r"(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})")
DATE_SLASH = re.compile(r"(?<!\d)(\d{1,2})[/.](\d{1,2})(?!\d)")
TIME = re.compile(r"(上午|下午|晚上|中午|早上|傍晚|凌晨)?\s*(\d{1,2})\s*[:：点时]\s*(\d{1,2})?\s*分?")
WEEK_REL = re.compile(r"(下|本|这|下一个)?\s*(?:周|星期|礼拜)\s*([一二三四五六日天1-7])")


def resolve_date(text: str, base: datetime):
    """Return (date_obj, raw_match) for the first date expression, or (None, None)."""
    for word, delta in DATE_WORDS.items():
        if word in text:
            return base + timedelta(days=delta), word
    m = WEEK_REL.search(text)
    if m:
        prefix, wd = m.group(1), m.group(2)
        target = WEEKDAY[wd]
        delta = (target - base.weekday()) % 7
        if prefix == "下":
            delta += 7 if delta <= 6 else 0
            if delta <= 0:
                delta += 7
        elif delta == 0:
            delta = 7 if prefix in ("下一个",) else 0
        return base + timedelta(days=delta), m.group(0)
    m = DATE_CN.search(text)
    if m:
        mo, day = cn_int(m.group(1)), cn_int(m.group(2))
        if mo and day and 1 <= mo <= 12 and 1 <= day <= 31:
            year = base.year + (1 if (mo, day) < (base.month, base.day) else 0)
            try:
                return datetime(year, mo, day), m.group(0)
            except ValueError:
                return None, None
    m = DATE_ISO.search(text)
    if m:
        try:
            return datetime(int(m.group(1)), int(m.group(2)), int(m.group(3))), m.group(0)
        except ValueError:
            return None, None
    m = DATE_SLASH.search(text)
    if m:
        mo, day = int(m.group(1)), int(m.group(2))
        if 1 <= mo <= 12 and 1 <= day <= 31:
            year = base.year + (1 if (mo, day) < (base.month, base.day) else 0)
            try:
                return datetime(year, mo, day), m.group(0)
            except ValueError:
                return None, None
    return None, None


def resolve_time(text: str):
    m = TIME.search(text)
    if not m:
        return None
    hour, minute = int(m.group(2)), m.group(3)
    period = m.group(1) or ""
    if period in ("下午", "晚上", "傍晚") and hour < 12:
        hour += 12
    if period == "中午" and hour < 11:
        hour += 12
    if hour > 23:
        return None
    mm = int(minute) if minute else 0
    if mm > 59:
        return None
    return f"{hour:02d}:{mm:02d}"


def decode_content(value, ct):
    if value is None:
        return ""
    if isinstance(value, (bytes, bytearray)):
        if _ZSTD is not None:
            try:
                return _ZSTD.decompress(bytes(value), max_output_size=16 << 20).decode("utf-8", "replace")
            except Exception:
                return ""
        try:
            return bytes(value).decode("utf-8", "replace")
        except Exception:
            return ""
    return str(value)


def extract(text: str, ts: datetime):
    text = re.sub(r"\s+", " ", text or "").strip()
    if not text or len(text) > 800 or len(text) < 4:
        return None
    if "://" in text and not ACTION.search(text):
        return None  # bare links are not schedules
    date_obj, date_raw = resolve_date(text, ts)
    has_action = bool(ACTION.search(text))
    when_time = resolve_time(text)
    has_imperative = bool(IMPERATIVE.search(text))
    if not date_obj:
        return None
    # A date alone is too weak; require an action verb, or a clock time plus an
    # imperative ("记得三点…"). This is what keeps birthday mentions out.
    if not has_action and not (when_time and has_imperative):
        return None
    score = 0
    matched = []
    score += 3; matched.append(f"date:{date_raw}")
    if when_time:
        score += 2; matched.append(f"time:{when_time}")
    if has_action:
        score += 2; matched.append("action")
    if has_imperative:
        score += 1; matched.append("imperative")
    if score < 5:  # a bare date ("12月3日" as a birthday) is not enough
        return None
    if not (has_action or when_time):
        return None
    pos = text.find(date_raw) if date_raw else -1
    if pos >= 0:
        snippet = text[max(0, pos - 12): pos + 50]
    else:
        snippet = text[:48]
    title = re.sub(r"[。！!？?\n]+$", "", snippet).strip()
    return {
        "when": {"date": date_obj.strftime("%Y-%m-%d"), "time": when_time},
        "title": title,
        "score": score,
        "matched": matched,
    }


def text_tables(con):
    cur = con.execute("SELECT name FROM sqlite_master WHERE type='table' AND name LIKE 'Msg_%'")
    return [r[0] for r in cur.fetchall()]


def sender_map(con):
    try:
        return {r[0]: r[1] for r in con.execute("SELECT rowid, user_name FROM Name2Id")}
    except sqlite3.Error:
        return {}


def scan_db(path, since_ts, since_epoch):
    out = []
    con = sqlite3.connect(path)
    con.row_factory = sqlite3.Row
    try:
        tables = text_tables(con)
        senders = sender_map(con)
        for table in tables:
            try:
                cols = {r[1] for r in con.execute(f"PRAGMA table_info({table})")}
                if not {"local_id", "create_time", "local_type", "message_content"}.issubset(cols):
                    continue
                ct_col = "WCDB_CT_message_content" if "WCDB_CT_message_content" in cols else "NULL"
                sql = (f"SELECT local_id, create_time, local_type, real_sender_id, "
                       f"message_content, {ct_col} AS ct FROM {table} "
                       f"WHERE create_time >= ? ORDER BY create_time")
                rows = con.execute(sql, (since_epoch,)).fetchall()
            except sqlite3.DatabaseError as exc:
                # A single corrupted conversation table must not sink the run.
                print(f"[radar] skip {os.path.basename(path)}::{table}: {exc}", file=sys.stderr)
                continue
            for r in rows:
                if r["create_time"] <= since_ts:
                    continue
                if (int(r["local_type"]) & 0xFFFFFFFF) != 1:  # text only
                    continue
                text = decode_content(r["message_content"], r["ct"])
                # Group messages are stored as "<wxid>:\n<content>"; that prefix
                # would otherwise be parsed as a clock ("...j22:" -> 22:00).
                prefix_wxid = ""
                m = re.match(r"^(wxid_[A-Za-z0-9]+)\s*:\s*\n?", text)
                if m:
                    prefix_wxid = m.group(1)
                    text = text[m.end():]
                ts = datetime.fromtimestamp(r["create_time"])
                cand = extract(text, ts)
                if not cand:
                    continue
                wxid = prefix_wxid or senders.get(r["real_sender_id"], "")
                out.append({
                    "db": os.path.basename(path),
                    "table": table,
                    "local_id": r["local_id"],
                    "ts": int(r["create_time"]),
                    "time": ts.strftime("%Y-%m-%d %H:%M:%S"),
                    "from": wxid,
                    "text": text,
                    **cand,
                })
    finally:
        con.close()
    return out


def materialize(path, workdir):
    """Copy a db and its WAL/SHM into a scratch dir so SQLite can open it writable.

    The export tool leaves read-only `-wal`/`-shm` files beside the database; a
    `mode=ro` connection cannot recover them and reports "malformed". Copying the
    sidecars and opening the copy normally lets SQLite replay the WAL safely —
    the original is never modified.
    """
    dst = os.path.join(workdir, os.path.basename(path))
    shutil.copy2(path, dst)
    for ext in ("-wal", "-shm"):
        if os.path.exists(path + ext):
            shutil.copy2(path + ext, dst + ext)
    return dst


def run_once(db_dir, days_back, cursor_path):
    now = int(time.time())
    since_ts = 0
    if os.path.exists(cursor_path):
        try:
            with open(cursor_path, "r", encoding="utf-8") as f:
                since_ts = int(json.load(f).get("last_ts", 0))
        except Exception:
            since_ts = 0
    floor = now - days_back * 86400
    effective = max(since_ts, floor) if since_ts else floor
    candidates = []
    files = sorted(glob.glob(os.path.join(db_dir, "*.db")))
    for path in files:
        workdir = tempfile.mkdtemp(prefix="wechat-radar-")
        try:
            copy = materialize(path, workdir)
            candidates.extend(scan_db(copy, effective, effective))
        except (sqlite3.Error, OSError) as exc:
            print(f"[radar] skip {os.path.basename(path)}: {exc}", file=sys.stderr)
        finally:
            shutil.rmtree(workdir, ignore_errors=True)
    # The export folder often holds both message_0.db and a merged copy of it;
    # the same row then appears twice. Dedup on (table, local_id, ts).
    seen = set()
    uniq = []
    for c in sorted(candidates, key=lambda x: x["ts"]):
        key = (c["table"], c["local_id"], c["ts"])
        if key in seen:
            continue
        seen.add(key)
        uniq.append(c)
    candidates = uniq
    candidates.sort(key=lambda c: c["ts"])
    max_ts = max((c["ts"] for c in candidates), default=effective)
    os.makedirs(os.path.dirname(cursor_path) or ".", exist_ok=True)
    with open(cursor_path, "w", encoding="utf-8") as f:
        json.dump({"last_ts": max_ts}, f)
    return candidates, effective, max_ts, len(files)


def main(argv=None):
    ap = argparse.ArgumentParser(description="Local WeChat schedule radar (read-only).")
    ap.add_argument("--db-dir", required=True, help="directory holding decrypted message_*.db files")
    ap.add_argument("--out", default=None, help="candidate JSON path (default: <temp>/wechat-radar/schedule_candidates.json)")
    ap.add_argument("--days-back", type=int, default=30, help="on first run, how far back to scan (default 30)")
    ap.add_argument("--watch", type=int, default=0, help="poll every N seconds (0 = one shot)")
    ap.add_argument("--limit", type=int, default=200, help="max candidates per run")
    ap.add_argument("--peer", action="append", default=None, help="only keep candidates from these wxids (repeatable)")
    args = ap.parse_args(argv)

    out = args.out or os.path.join(tempfile.gettempdir(), "wechat-radar", "schedule_candidates.json")
    cursor = os.path.join(os.path.dirname(out), ".radar_cursor.json")
    os.makedirs(os.path.dirname(out), exist_ok=True)

    def once():
        cands, eff, mx, nfiles = run_once(args.db_dir, args.days_back, cursor)
        if args.peer:
            keep = set(args.peer)
            cands = [c for c in cands if c["from"] in keep]
        cands = cands[-args.limit:]
        payload = {
            "generated_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            "db_dir": args.db_dir,
            "files": nfiles,
            "scanned_from": datetime.fromtimestamp(eff).strftime("%Y-%m-%d %H:%M:%S"),
            "count": len(cands),
            "candidates": cands,
        }
        tmp = out + ".part"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)
        os.replace(tmp, out)
        print(f"[radar] {len(cands)} candidate(s) from {nfiles} db(s) -> {out}")
        for c in cands[:10]:
            print(f"  - {c['when']['date']} {c['when'].get('time') or ''}  {c['title'][:24]}  (score {c['score']})")
        return payload

    if args.watch and args.watch > 0:
        print(f"[radar] watching {args.db_dir} every {args.watch}s (Ctrl+C to stop)")
        while True:
            once()
            time.sleep(args.watch)
    else:
        once()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
