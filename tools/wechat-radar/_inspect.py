import json, os
p = os.path.join(os.environ["TEMP"], "wechat-radar", "schedule_candidates.json")
d = json.load(open(p, encoding="utf-8"))
print("count", d["count"])
for c in d["candidates"][:6]:
    print("---", c["when"], c["matched"], "score", c["score"])
    print("text:", repr(c["text"][:120]))
