import sqlite3, glob, pathlib, os
d = r"D:\Github\QQ bot\_wechat_export\out\plain"
for p in sorted(glob.glob(os.path.join(d, "*.db"))):
    name = os.path.basename(p)
    try:
        uri = pathlib.Path(p).as_uri() + "?mode=ro"
        con = sqlite3.connect(uri, uri=True)
        n = con.execute("select count(*) from sqlite_master where type='table'").fetchone()[0]
        t = con.execute("select count(*) from sqlite_master where type='table' and name like 'Msg_%'").fetchone()[0]
        print(f"{name}: tables={n} msg={t}")
        con.close()
    except Exception as e:
        print(f"{name}: ERROR {type(e).__name__}: {e}")
