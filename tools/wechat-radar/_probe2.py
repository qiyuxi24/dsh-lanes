import sqlite3, os, shutil, tempfile
src = r"D:\Github\QQ bot\_wechat_export\out\plain\m0_merged.db"
tmpd = tempfile.mkdtemp(prefix="radar-probe-")
dst = os.path.join(tmpd, "m.db")
shutil.copy2(src, dst)
for ext in ("-wal", "-shm"):
    if os.path.exists(src + ext):
        shutil.copy2(src + ext, dst + ext)
con = sqlite3.connect(dst)
try:
    tabs = [r[0] for r in con.execute("select name from sqlite_master where type='table' and name like 'Msg_%'")]
    print("msg tables:", len(tabs))
    ok = 0
    for t in tabs[:5]:
        try:
            n = con.execute(f"select count(*) from {t}").fetchone()[0]
            print(t[:20], "rows", n)
            ok += 1
        except Exception as e:
            print(t[:20], "ERR", type(e).__name__, e)
    print("opened ok", ok)
finally:
    con.close()
    shutil.rmtree(tmpd, ignore_errors=True)
