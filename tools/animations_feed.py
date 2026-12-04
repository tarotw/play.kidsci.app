#!/usr/bin/env python3
"""動畫島：抓 data/animation_playlists.json 裡每個 YouTube 播放清單，存成 data/animations.json。

用 YouTube 公開的播放清單 RSS（https://www.youtube.com/feeds/videos.xml?playlist_id=…，不用金鑰）。
每支影片對到一集：manual 指定的優先，不然用播放清單的 prefix＋標題裡的「EP.N」（恐龍探險系列 EP.3 → hd3）。
縮圖存到 assets/video-thumbs/<影片編號>.jpg（卡片和 3D 島上的大螢幕用，不用每次連 YouTube）。
哪個播放清單抓不到就保留上次的影片，不會讓動畫從網站上消失。
"""
from __future__ import annotations

import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "data" / "animation_playlists.json"
OUT = ROOT / "data" / "animations.json"
THUMBS = ROOT / "assets" / "video-thumbs"
NS = {"a": "http://www.w3.org/2005/Atom", "yt": "http://www.youtube.com/xml/schemas/2015", "m": "http://search.yahoo.com/mrss/"}
EP_RE = re.compile(r"EP\s*\.?\s*(\d+)", re.I)


def get(url: str, timeout: int = 30) -> bytes:
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read()


def parse_feed(xml: bytes) -> tuple[str, list[dict]]:
    root = ET.fromstring(xml)
    title = (root.findtext("a:title", "", NS) or "").strip()
    rows = []
    for e in root.findall("a:entry", NS):
        group = e.find("m:group", NS)
        rows.append({
            "id": e.findtext("yt:videoId", "", NS),
            "title": (e.findtext("a:title", "", NS) or "").strip(),
            "published": e.findtext("a:published", "", NS),
            "description": ((group.findtext("m:description", "", NS) if group is not None else "") or "").strip(),
        })
    return title, [r for r in rows if r["id"]]


def code_for(video: dict, playlist: dict, manual: dict) -> str | None:
    if video["id"] in manual:
        return manual[video["id"]]
    m = EP_RE.search(video["title"])
    return f"{playlist['prefix']}{int(m.group(1))}" if m and playlist.get("prefix") else None


def episode_number(title: str) -> int:
    m = EP_RE.search(title)
    return int(m.group(1)) if m else 10**6


def cache_thumb(video_id: str) -> str | None:
    """1280×720 的縮圖縮成 640×360 存起來（沒有 Pillow 時改存 YouTube 的 320×180）。"""
    path = THUMBS / f"{video_id}.jpg"
    if path.exists() and path.stat().st_size > 2000:
        return path.relative_to(ROOT).as_posix()
    try:
        from PIL import Image
    except ImportError:
        Image = None
    for name in (("hq720.jpg", "mqdefault.jpg") if Image else ("mqdefault.jpg",)):
        try:
            data = get(f"https://i.ytimg.com/vi/{video_id}/{name}")
        except Exception:  # noqa: BLE001 — 下一個尺寸再試
            continue
        if len(data) < 2000:
            continue
        THUMBS.mkdir(parents=True, exist_ok=True)
        if Image:
            import io
            img = Image.open(io.BytesIO(data)).convert("RGB")
            img.thumbnail((640, 360), Image.LANCZOS)
            img.save(path, "JPEG", quality=80, optimize=True, progressive=True)
        else:
            path.write_bytes(data)
        return path.relative_to(ROOT).as_posix()
    return None


def main() -> int:
    config = json.loads(CONFIG.read_text(encoding="utf-8"))
    manual = config.get("manual") or {}
    old = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {}
    old_by_list: dict[str, list[dict]] = {}
    for v in old.get("videos", []):
        old_by_list.setdefault(v.get("playlist", ""), []).append(v)
    old_names = {p["id"]: p.get("title") for p in old.get("playlists", [])}
    playlists, videos = [], []
    for pl in config.get("playlists", []):
        try:
            title, rows = parse_feed(get(f"https://www.youtube.com/feeds/videos.xml?playlist_id={pl['id']}"))
        except Exception as err:  # noqa: BLE001
            print(f"⚠ 播放清單 {pl['id']} 抓不到（{err}），沿用上次的 {len(old_by_list.get(pl['id'], []))} 支影片", file=sys.stderr)
            playlists.append({"id": pl["id"], "title": old_names.get(pl["id"]) or pl.get("name", ""), "url": f"https://www.youtube.com/playlist?list={pl['id']}"})
            videos += old_by_list.get(pl["id"], [])
            continue
        playlists.append({"id": pl["id"], "title": title or pl.get("name", ""), "url": f"https://www.youtube.com/playlist?list={pl['id']}"})
        for r in sorted(rows, key=lambda r: (episode_number(r["title"]), r["published"])):
            videos.append({**r, "playlist": pl["id"], "code": code_for(r, pl, manual),
                           "url": f"https://www.youtube.com/watch?v={r['id']}", "thumb": cache_thumb(r["id"])})
    # manual 也能重新指定已經抓到的影片
    for v in videos:
        if v["id"] in manual:
            v["code"] = manual[v["id"]]
    out = {"generated": datetime.now(timezone.utc).isoformat(timespec="seconds"), "playlists": playlists, "videos": videos}
    if {k: v for k, v in out.items() if k != "generated"} != {k: v for k, v in old.items() if k != "generated"}:
        OUT.write_text(json.dumps(out, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    missing = [v for v in videos if not v.get("code")]
    print(f"動畫：{len(playlists)} 個播放清單、{len(videos)} 支影片" + (f"；{len(missing)} 支對不到集數：" + "、".join(v["title"] for v in missing) if missing else ""))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
