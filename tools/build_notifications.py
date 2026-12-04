#!/usr/bin/env python3
"""通知中心（右上角 🔔）的資料：data/notifications.json。

最近 60 天的新東西，每一則都有固定的 id（瀏覽器記得看過、按掉哪些）：
- ep:代碼      新集數（上架日期）            → 打開那一集
- video:編號／videos:日期:支數  新動畫（同一天的合成一則）→ 打開那一集（卡片上有動畫）
- game:slug／games:日期:個數    新實驗遊戲（同一天的合成一則；data/firstseen.json 記第一次出現的時間，新的自動記今天）→ 直接開遊戲
- isle:島      新的島（第一集上架的日期）      → 坐火箭過去
- news:id      新功能（data/news.json）       → 照 go 走
「今天的明星居民」「連續來訪天數」「你去過的島有新居民」這些跟人有關的，由瀏覽器（news.js）自己算。
"""
from __future__ import annotations

import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

from build_pages import published

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
DAYS, LIMIT = 60, 80


def load(name: str, default=None):
    p = DATA / name
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else default


def iso(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


def parse(s: str | None) -> datetime | None:
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")) if s else None
    except ValueError:
        return None


def clean_video(t: str) -> str:
    t = re.sub(r"#\S+", "", t).strip()
    return t.strip("〈〉《》 ")


def tw_day(dt: datetime) -> str:
    return (dt.astimezone(timezone.utc) + timedelta(hours=8)).strftime("%Y-%m-%d")  # 台灣的日期


def short(t: str) -> str:
    return re.split(r"[：:｜|]", t)[0].strip()


def main() -> None:
    now = datetime.now(timezone.utc)
    cut = now - timedelta(days=DAYS)
    episodes = load("catalog.json")["episodes"]
    by_code = {e["code"]: e for e in episodes}
    data = load("islands.json")
    islands = data["islands"]

    def home_of(e: dict) -> dict | None:
        for isl in islands:
            for src in isl.get("sources", []):
                if src.startswith(("era:", "lane:")) or ":" not in src:
                    if e["home"] == src:
                        return isl
                else:
                    h, z = src.split(":", 1)
                    if e["home"] == h and e.get("zone") == z:
                        return isl
        return None

    items: list[dict] = []
    # 新集數
    first_of_isle: dict[str, datetime] = {}
    for e in episodes:
        dt = published(e)
        isl = home_of(e)
        if dt and isl:
            first_of_isle[isl["id"]] = min(dt, first_of_isle.get(isl["id"], dt))
        if not dt or dt < cut:
            continue
        items.append({"id": f"ep:{e['code']}", "type": "ep", "at": iso(dt), "code": e["code"],
                      "isle": isl["id"] if isl else None, "title": e["title"], "state": e["state"],
                      "show": e.get("show"), "img": e.get("artworkLocal")})
    # 新動畫：同一天上架的合成一則（id 帶支數，之後同一天又多了也會再通知）
    anim = next((i for i in islands if i.get("videos")), None)
    vids: dict[str, list[dict]] = {}
    for v in (load("animations.json", {}) or {}).get("videos", []):
        dt = parse(v.get("published"))
        if v.get("code") in by_code and dt:
            if anim:
                first_of_isle[anim["id"]] = min(dt, first_of_isle.get(anim["id"], dt))
            if dt >= cut:
                vids.setdefault(tw_day(dt), []).append({"id": v["id"], "code": v["code"], "title": clean_video(v["title"]), "img": v.get("thumb"), "at": iso(dt)})
    for day, vs in vids.items():
        vs.sort(key=lambda x: x["title"])
        items.append({"id": f"video:{vs[0]['id']}" if len(vs) == 1 else f"videos:{day}:{len(vs)}", "type": "video", "at": max(x["at"] for x in vs),
                      "code": vs[0]["code"], "title": vs[0]["title"], "img": vs[0]["img"], "more": vs if len(vs) > 1 else None})
    # 新實驗遊戲（第一次標成 game 的時間記在 firstseen.json）：同一天的合成一則
    seen = load("firstseen.json", {"games": {}})
    games = seen.setdefault("games", {})
    changed = False
    days: dict[str, list[dict]] = {}
    for lab in load("labs.json", []):
        if not lab.get("game"):
            continue
        if lab["slug"] not in games:
            games[lab["slug"]] = iso(now)
            changed = True
        dt = parse(games[lab["slug"]])
        if dt and dt >= cut:
            code = next((c for c in lab.get("episodes", []) if c in by_code), None)
            days.setdefault(tw_day(dt), []).append({"slug": lab["slug"], "title": lab["title"], "code": code, "url": lab["url"],
                                                   "ep": short(by_code[code]["title"]) if code else None, "img": lab["url"].rstrip("/") + "/og.jpg", "at": iso(dt)})
    for day, gs in days.items():
        gs.sort(key=lambda x: x["at"], reverse=True)
        g = gs[0]
        items.append({"id": f"game:{g['slug']}" if len(gs) == 1 else f"games:{day}:{len(gs)}", "type": "game", "at": g["at"], "code": g["code"],
                      "title": g["title"], "ep": g["ep"], "url": g["url"], "img": g["img"],
                      "more": [{k: x[k] for k in ("slug", "title", "code", "url")} for x in gs] if len(gs) > 1 else None})
    if changed:
        (DATA / "firstseen.json").write_text(json.dumps(seen, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    # 新的島（第一個居民搬進來的那天）；news.json 已經寫了要去這座島的新功能，就不重複通知
    news_items = (load("news.json", {}) or {}).get("items", [])
    announced = {(n.get("go") or {}).get("isle") for n in news_items}
    for isl in islands:
        if isl["id"] in announced:
            continue
        dt = first_of_isle.get(isl["id"])
        if dt and dt >= cut and isl["id"] != data.get("start"):
            items.append({"id": f"isle:{isl['id']}", "type": "isle", "at": iso(dt), "isle": isl["id"],
                          "title": f"{isl['emoji']} {isl['name']}", "text": isl.get("intro", "")})
    # 新功能
    for n in news_items:
        dt = parse((n.get("date") or "") + "T00:00:00+08:00")
        if dt and dt >= cut:
            items.append({"id": f"news:{n['id']}", "type": "news", "at": iso(dt), "title": n["title"], "text": n.get("text", ""),
                          "emoji": n.get("emoji"), "go": n.get("go"), "label": n.get("label")})
    items.sort(key=lambda x: x["at"], reverse=True)
    items = items[:LIMIT]
    out = {"items": items}
    path = DATA / "notifications.json"
    old = load("notifications.json")
    if old != out:
        path.write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    from collections import Counter
    print("通知：", len(items), "則", dict(Counter(i["type"] for i in items)))


if __name__ == "__main__":
    main()
