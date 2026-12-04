#!/usr/bin/env python3
"""把「搜尋引擎看得到的內容」寫進 index.html、sitemap.xml、robots.txt。

宇宙島整個畫面是 3D 畫布，搜尋引擎看不到字。所以這裡根據 data/islands.json、data/catalog.json
產生一份文字版（每座島、每一集的標題，連結到 isle/島/、ep/代碼/ 靜態頁）和結構化資料（JSON-LD），
放在 index.html 的標記之間；每次目錄更新後由 GitHub Actions 重跑。
文字版是給螢幕閱讀器和搜尋引擎用的真實內容（視覺上收起來，內容和畫面上一致），不是另外塞的關鍵字。
"""
from __future__ import annotations

import html
import json
import re
from datetime import datetime, timezone
from pathlib import Path

from build_pages import ORG, published, write_pages

ROOT = Path(__file__).resolve().parent.parent
SITE = "https://play.kidsci.app/"
APPLE = "https://podcasts.apple.com/tw/podcast/id1812447277"
SPOTIFY = "https://open.spotify.com/show/1eyISRdcgDTwZqIqrP1qKv"
NAME = "科學好好聽"


def esc(s: str) -> str:
    return html.escape(s, quote=True)


def clean(title: str) -> str:
    return re.sub(r"^[〈\s]+|[〉\s]+$", "", title)


def isle_link(isl: dict) -> str:
    return "./" if isl["id"] == "studio" else f"isle/{esc(isl['id'])}/"


def assign(islands: list[dict], episodes: list[dict]) -> list[list[dict]]:
    def match(src: str, e: dict) -> bool:
        if src.startswith(("era:", "lane:")) or ":" not in src:
            return e["home"] == src
        h, z = src.split(":", 1)
        return e["home"] == h and e.get("zone") == z

    out = [[] for _ in islands]
    for e in episodes:
        for i, isl in enumerate(islands):
            if any(match(s, e) for s in isl["sources"]):
                out[i].append(e)
                break
    return out


def main() -> None:
    data = json.loads((ROOT / "data/islands.json").read_text(encoding="utf-8"))
    episodes = json.loads((ROOT / "data/catalog.json").read_text(encoding="utf-8"))["episodes"]
    islands = data["islands"]
    groups = {g["id"]: g for g in data.get("groups", [])}
    per = assign(islands, episodes)
    total = sum(len(x) for x in per)
    free = sum(1 for x in per for e in x if e["state"] == "public")
    # 動畫島（videos: true）：住的是有 YouTube 動畫的集數（分身，不算進總集數、不另外產生單集頁）
    video_eps = sorted((e for e in episodes if e.get("videos")), key=lambda e: (e["videos"][0].get("playlist", ""), int(re.sub(r"\D+", "", e["code"]) or 0)))
    live = [(i, video_eps if i.get("videos") else x) for i, x in zip(islands, per) if x or i['id'] == data['start'] or (i.get("videos") and video_eps)]

    # ---- 標題、描述（集數寫真的數字）----
    title = "科學好好聽-宇宙島｜兒童科普 Podcast 3D 互動地圖"
    desc = (f"科學好好聽-宇宙島：《科學好好聽》兒童科普 Podcast 的 3D 互動地圖，{total} 集科學故事變成小居民，住在動物、恐龍、太空、人體、物理的浮空島上。"
            "坐火箭到雨林、深海、月亮拜訪他們，點一下就能聽介紹、連到 Apple Podcasts 和 Spotify 收聽，親子一起學科學。")
    og_desc = f"{total} 個兒童科學故事變成小居民，住在浮在天上的島。坐火箭去拜訪恐龍、動物、太空和科學的故事島，點一下就能聽！"

    # ---- JSON-LD ----
    series = {
        "@type": "PodcastSeries", "@id": SITE + "#podcast", "name": NAME, "url": APPLE,
        "description": "給孩子的科學 Podcast：用故事講恐龍、太空、動物、人體、物理和科技。",
        "inLanguage": "zh-TW", "genre": ["兒童", "科學", "教育"], "audience": {"@type": "PeopleAudience", "suggestedMinAge": 4, "suggestedMaxAge": 12},
        "sameAs": [APPLE, SPOTIFY], "image": SITE + "assets/logo-banner.png", "publisher": {"@id": ORG["@id"]},
    }
    ld = [
        {"@context": "https://schema.org", "@type": "WebSite", "@id": SITE + "#site", "url": SITE, "name": "科學好好聽-宇宙島",
         "alternateName": ["宇宙島", f"{NAME} 宇宙島", "科學好好聽互動地圖"], "inLanguage": "zh-TW", "description": desc,
         "publisher": {"@id": ORG["@id"]}},
        {"@context": "https://schema.org", **series},
        {"@context": "https://schema.org", "@type": "ItemList", "name": "宇宙島的島", "numberOfItems": len(live),
         "itemListElement": [{"@type": "ListItem", "position": n + 1, "name": isl["name"], "description": isl["intro"],
                              "url": SITE if isl["id"] == data["start"] else f"{SITE}isle/{isl['id']}/"} for n, (isl, _) in enumerate(live)]},
        {"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": [
            {"@type": "Question", "name": "科學好好聽是什麼？", "acceptedAnswer": {"@type": "Answer", "text": "科學好好聽是給孩子聽的科普 Podcast，用有趣的故事介紹恐龍、太空、動物、人體、物理和科技。"}},
            {"@type": "Question", "name": "宇宙島怎麼玩？", "acceptedAnswer": {"@type": "Answer", "text": "每一集故事是一個住在浮空島上的小居民。拖曳轉動畫面、點小居民就能聽到這一集的介紹（還可以念出來），也可以按「去別的島」坐火箭到其他島。"}},
            {"@type": "Question", "name": "哪裡可以收聽科學好好聽？", "acceptedAnswer": {"@type": "Answer", "text": "在 Apple Podcasts 和 Spotify 都可以收聽。宇宙島上點一下小居民就會看到這一集的介紹，綠色的免費聽集數可以直接在卡片裡的 Apple Podcasts 播放器聽完整一集，也可以點按鈕到 Apple Podcasts 或 Spotify 收聽；金色皇冠是訂閱收聽的集數，在 Apple Podcasts 或 Spotify 訂閱「科學好好聽」就能聽完整集，訂閱第一個月免費。"}},
            {"@type": "Question", "name": "適合幾歲的孩子？", "acceptedAnswer": {"@type": "Answer", "text": "適合 4 到 12 歲的孩子，大人陪著一起聽也很有趣。"}},
        ]},
    ]
    ld.append({"@context": "https://schema.org", **ORG})  # 放最後：上面用 ld[3] 取常見問題
    ld_html = "\n".join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False, separators=(",", ":"))}</script>' for x in ld)

    head = f"""<!--seo-head:start-->
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="keywords" content="科學好好聽,兒童科普,兒童 Podcast,親子 Podcast,科學故事,孩子學科學,恐龍,太空,動物,人體,物理,科普互動地圖,宇宙島,科學好好聽宇宙島">
<meta name="robots" content="index,follow,max-image-preview:large,max-snippet:-1">
<meta property="og:type" content="website">
<meta property="og:locale" content="zh_TW">
<meta property="og:site_name" content="科學好好聽-宇宙島">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(og_desc)}">
<meta property="og:image" content="{SITE}assets/og-cover.jpg">
<meta property="og:image:type" content="image/jpeg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="科學好好聽-宇宙島：浮在天上的科學故事島，小居民就是一集一集的故事">
<meta property="og:url" content="{SITE}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(og_desc)}">
<meta name="twitter:image" content="{SITE}assets/og-cover.jpg">
<meta name="twitter:image:alt" content="科學好好聽-宇宙島：浮在天上的科學故事島">
<link rel="canonical" href="{SITE}">
{ld_html}
<!--seo-head:end-->"""

    # ---- 文字版 ----
    parts = [f'<!--seo-body:start-->\n<section class="text-version" id="text-version" aria-label="科學好好聽-宇宙島文字版">',
             "<h2>科學好好聽-宇宙島：兒童科普 Podcast 互動地圖</h2>",
             f"<p>《{NAME}》是給孩子聽的科普 Podcast。科學好好聽-宇宙島把 {total} 集科學故事變成住在浮空島上的小居民："
             f"拖曳轉動畫面、點一下小居民就能看到這一集的介紹，再到 "
             f'<a href="{APPLE}">Apple Podcasts</a> 或 <a href="{SPOTIFY}">Spotify</a> 收聽：其中 {free} 集免費聽，卡片裡就有播放器；其他 {total - free} 集是訂閱收聽，訂閱「科學好好聽」就能全部解鎖，第一個月免費。'
             "適合 4 到 12 歲的孩子，親子一起學恐龍、太空、動物、人體、物理和科技。"
             '聽完還可以到 <a href="https://lab.kidsci.app/">科學好好聽 實驗遊戲</a> 動手玩科學。</p>']
    for gid in [None] + list(groups):
        sel = [(i, x) for i, x in live if i.get("group") == gid] if gid else [(i, x) for i, x in live if not i.get("group")]
        if not sel:
            continue
        if gid:
            parts.append(f"<h3>{esc(groups[gid]['emoji'] + ' ' + groups[gid]['name'])}</h3>")
        for isl, eps in sel:
            count = '母島・玩法說明' if isl['id'] == data['start'] else f'{len(eps)} 集'
            parts.append(f'<h4><a href="{isle_link(isl)}">{esc(isl["emoji"] + " " + isl["name"])}</a>（{count}）</h4><p>{esc(isl["intro"])}</p>')
            for page in isl.get('tour', []):
                parts.append(f'<h5>{esc(page["title"])}</h5><p>{esc(page["text"])}</p>')
            parts[-1] += '<ul>'
            for e in eps:
                vip = "（👑 訂閱收聽）" if e["state"] == "subscriber" else ""
                intro = f"：{esc(e['intro'])}" if e.get("intro") else ""
                parts.append(f'<li><a href="ep/{esc(e["code"])}/">{esc(clean(e["title"]))}</a>{vip}{intro}</li>')
            parts.append("</ul>")
    parts.append("<h3>常見問題</h3><dl>")
    for q in ld[3]["mainEntity"]:
        parts.append(f"<dt>{esc(q['name'])}</dt><dd>{esc(q['acceptedAnswer']['text'])}</dd>")
    parts.append("</dl></section>\n<!--seo-body:end-->")
    body = "\n".join(parts)

    p = ROOT / "index.html"
    s = p.read_text(encoding="utf-8")
    s = re.sub(r"<!--seo-head:start-->.*?<!--seo-head:end-->", lambda m: head, s, flags=re.S) if "<!--seo-head:start-->" in s else s
    s = re.sub(r"<!--seo-body:start-->.*?<!--seo-body:end-->", lambda m: body, s, flags=re.S) if "<!--seo-body:start-->" in s else s
    p.write_text(s, encoding="utf-8")

    # 每一集、每一座島的靜態頁面（ep/、isle/），sitemap 全部列進去
    pages = write_pages(ROOT, SITE, NAME, islands, per, live, groups, data["start"], clean)
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    rows = [f"  <url><loc>{SITE}</loc><lastmod>{today}</lastmod><changefreq>daily</changefreq><priority>1.0</priority></url>"]
    rows += [f"  <url><loc>{esc(u)}</loc>{f'<lastmod>{d}</lastmod>' if d else ''}</url>" for u, d in sorted(pages, key=lambda p: "/ep/" in p[0])]  # 島在前
    (ROOT / "sitemap.xml").write_text(
        '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + "\n".join(rows) + "\n</urlset>\n", encoding="utf-8")
    (ROOT / "robots.txt").write_text(
        f"User-agent: *\nAllow: /\nDisallow: /mindmap.html\nDisallow: /knob.html\nDisallow: /zoom.html\n\nSitemap: {SITE}sitemap.xml\n", encoding="utf-8")
    write_llms(live, groups, data["start"], total, free, ld[3]["mainEntity"])
    print(f"SEO：{len(live)} 座島、{total} 集寫進文字版和結構化資料；靜態頁面與 sitemap {len(pages) + 1} 個網址")


def write_llms(live, groups, start, total, free, faq) -> None:
    """llms.txt（短）和 llms-full.txt（每一集）：給 ChatGPT、Perplexity、Claude、Gemini 這類 AI 搜尋看的說明（llmstxt.org 格式）。"""
    def day(e):
        dt = published(e)
        return dt.strftime("%Y-%m-%d") if dt else ""

    head = [f"# {NAME}-宇宙島", "",
            f"> 《{NAME}》是台灣的繁體中文兒童科普 Podcast，給 4 到 12 歲的孩子和家長。宇宙島（{SITE}）把 {total} 集科學故事"
            "變成住在 3D 浮空島上的小居民：一座島一個主題（恐龍、動物、深海、太空、人體、物理、科技…），每一集都有自己的介紹頁，"
            f"可以連到 Apple Podcasts、Spotify 收聽（{free} 集免費）。", "",
            f"- 收聽：[Apple Podcasts]({APPLE})、[Spotify]({SPOTIFY})",
            "- 每一集的介紹頁：https://play.kidsci.app/ep/<集數代碼>/（例如 https://play.kidsci.app/ep/117/）",
            "- 聽完動手玩：[科學好好聽 實驗遊戲](https://lab.kidsci.app/)，每個實驗遊戲都搭配一集（https://lab.kidsci.app/llms.txt）",
            "- 不用登入，手機和電腦的瀏覽器都能看", ""]
    short, full = list(head), list(head)
    for gid in [None] + list(groups):
        sel = [(i, x) for i, x in live if (i.get("group") == gid if gid else not i.get("group")) and i["id"] != start]
        if not sel:
            continue
        title = f"## {groups[gid]['emoji']} {groups[gid]['name']}" if gid else "## 島"
        short += [title, ""]
        for isl, eps in sel:
            short.append(f"- [{isl['emoji']} {isl['name']}]({SITE}isle/{isl['id']}/)：{isl['intro']}（{len(eps)} 集）")
            full += [f"## {isl['emoji']} {isl['name']}（{len(eps)} 集）", "", f"{isl['intro']}", f"島的頁面：{SITE}isle/{isl['id']}/", ""]
            if isl.get("videos"):  # 動畫島：只列動畫（每一集的詳細介紹在牠住的島那一節）
                for e in eps:
                    for v in e["videos"]:
                        full += [f"### {v['title']}", f"- YouTube 動畫：https://www.youtube.com/watch?v={v['id']}", f"- 搭配的單集：{clean(e['title'])}（{SITE}ep/{e['code']}/）", ""]
                continue
            for e in sorted(eps, key=lambda x: day(x), reverse=True):
                listen = e.get("listen") or {}
                bits = [day(e), "VIP 訂閱集數" if e["state"] == "subscriber" else "免費收聽"]
                if listen.get("duration"):
                    bits.append(f"{round(listen['duration'] / 60)} 分鐘")
                full += [f"### {clean(e['title'])}", f"- 介紹頁：{SITE}ep/{e['code']}/", f"- {'、'.join(b for b in bits if b)}"]
                if e.get("intro"):
                    full.append(f"- 介紹：{e['intro']}")
                games = [f"[{l['title']}]({l['url']})" for l in e.get("labs") or [] if l.get("url")]
                if games:
                    full.append(f"- 實驗遊戲：{'、'.join(games)}")
                full.append("")
        short.append("")
    tail = ["## 常見問題", ""] + [f"- {q['name']} {q['acceptedAnswer']['text']}" for q in faq] + [""]
    short += tail + ["## Optional", "", f"- [每一集的標題、介紹和連結]({SITE}llms-full.txt)", f"- [網站地圖]({SITE}sitemap.xml)", ""]
    full += tail
    (ROOT / "llms.txt").write_text("\n".join(short), encoding="utf-8")
    (ROOT / "llms-full.txt").write_text("\n".join(full), encoding="utf-8")


if __name__ == "__main__":
    main()
