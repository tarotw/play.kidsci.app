"""每一集、每一座島各一個靜態頁面（ep/<代碼>/、isle/<島>/），給搜尋引擎收錄和分享用。

宇宙島本身是 3D 畫布，?ch=代碼 的網址都指向首頁，搜尋引擎只會收首頁。
回到 3D 的按鈕用 /#ch=代碼、/#isle=島（# 後面搜尋引擎不當成另一個網址，不會浪費檢索；
index.html 開頭的小程式會把它換回 ?ch=／?isle=，宇宙島照舊運作）。
這裡替每一集產生一頁真的 HTML：標題、隊長介紹、封面、住在哪座島、Apple／Spotify 按鈕
（免費集數加 Apple 內嵌播放器），再用按鈕回到 3D 的宇宙島。由 build_seo.py 呼叫，
跟著每天的目錄更新一起重建；頁面裡不放當天日期，內容沒變就不會產生差異。
"""
from __future__ import annotations

import html
import json
import shutil
from datetime import datetime
from email.utils import parsedate_to_datetime
from pathlib import Path
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode

MARK = "<!-- 由 tools/build_pages.py 產生，請不要手動修改 -->"
# 出版者：和主站 科學好好聽.app 的 Organization 用同一個 @id，搜尋引擎／AI 搜尋才會把三個網站認成同一個品牌
ORG = {"@type": "Organization", "@id": "https://xn--5usa33m461dd8g.app/#organization", "name": "科學好好聽",
       "url": "https://xn--5usa33m461dd8g.app/", "logo": "https://play.kidsci.app/assets/logo-square.jpg",
       "sameAs": ["https://podcasts.apple.com/tw/podcast/id1812447277", "https://open.spotify.com/show/1eyISRdcgDTwZqIqrP1qKv",
                  "https://play.kidsci.app/", "https://lab.kidsci.app/"]}


def esc(s: str) -> str:
    return html.escape(s, quote=True)


def published(e: dict) -> datetime | None:
    raw = (e.get("listen") or {}).get("pubDate")
    if not raw:
        return None
    try:
        return parsedate_to_datetime(raw)
    except (TypeError, ValueError):
        try:
            return datetime.fromisoformat(raw.replace("Z", "+00:00"))
        except ValueError:
            return None


def newest(e: dict) -> float:
    """排序用：新的在前，沒有日期的放最後。"""
    dt = published(e)
    return -dt.timestamp() if dt else 0.0


def apple_embed(url: str | None) -> str | None:
    """Apple Podcasts 單集網址 → 內嵌播放器網址（和 channel.js 的 appleEmbed 一樣）。"""
    if not url:
        return None
    u = urlsplit(url)
    q = dict(parse_qsl(u.query))
    if u.hostname != "podcasts.apple.com" or not q.get("i"):
        return None
    q["theme"] = "light"
    return urlunsplit((u.scheme, "embed.podcasts.apple.com", u.path, urlencode(q), ""))


def emoji_icon(icons: dict, code: str) -> str:
    icon = (icons.get(code) or {}).get("icon") or ""
    return "" if ":" in icon else icon  # topic-art 的向量圖（animal:…）在靜態頁不畫


STYLE = """
:root{--bg:#171b34;--panel:#232948;--panel-2:#2b3256;--line:#3f4774;--text:#f7f1e6;--muted:#bec1d8;--orange:#f2b38a;--gold:#efcf8e;--teal:#a6dccf}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--text);font:17px/1.75 system-ui,-apple-system,"PingFang TC","Noto Sans TC","Microsoft JhengHei",sans-serif}
a{color:var(--teal)}
:focus-visible{outline:3px solid var(--gold);outline-offset:2px}
.wrap{max-width:760px;margin:0 auto;padding:16px}
header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
header img{display:block;width:180px;height:auto}
.hbtns{display:flex;gap:8px;flex-wrap:wrap}button.btn{font:inherit;font-weight:700;cursor:pointer}
nav.crumbs{font-size:15px;color:var(--muted);margin:14px 0 6px}
nav.crumbs a{color:var(--muted)}
.card{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:20px;margin:12px 0}
.hero{display:flex;gap:18px;align-items:flex-start;flex-wrap:wrap}
.hero img{width:180px;height:180px;border-radius:12px;object-fit:cover;flex:none}
.hero div{flex:1 1 260px;min-width:0}
h1{font-size:26px;line-height:1.4;margin:0 0 6px}
h2{font-size:20px;margin:0 0 10px}
.meta{color:var(--muted);font-size:15px;margin:0}
.meta .gift{display:block;margin-top:8px;padding:8px 12px;border-radius:12px;background:#3a2a10;border:1px solid #f2c06b;color:#ffd58a;font-size:16px}
.tag{display:inline-block;border-radius:99px;padding:1px 10px;font-size:14px;background:var(--panel-2);margin-right:6px}
.tag.vip{background:#5a4520;color:var(--gold)}
.captain{display:flex;gap:12px;align-items:flex-start}
.captain img{width:56px;height:56px;border-radius:50%;flex:none}
.captain p{margin:0}
.label{color:var(--orange);font-weight:700;font-size:15px;margin:0 0 4px}
iframe{width:100%;max-width:660px;height:175px;border:0;border-radius:12px;margin-top:6px;background:#fff}
.embed-facade{margin-top:10px}
.embed-facade button{display:inline-flex;align-items:center;gap:8px;padding:12px 20px;border:0;border-radius:12px;background:linear-gradient(90deg,#f6c27a,#f2b38a);color:#1b1d33;font:inherit;font-weight:700;cursor:pointer}
.embed-facade button:hover{filter:brightness(1.05)}
.video-facade{position:relative;display:block;width:100%;max-width:660px;padding:0;border:0;border-radius:12px;overflow:hidden;cursor:pointer;background:#000;margin-top:8px}
.video-facade img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;opacity:.92}
.video-facade span{position:absolute;inset:0;display:grid;place-items:center;background:linear-gradient(0deg,#0009,transparent 55%);color:#fff;font:700 18px/1 system-ui,sans-serif;text-shadow:0 2px 10px #000}
.buttons{display:flex;gap:10px;flex-wrap:wrap;margin-top:12px}
.btn{display:inline-block;padding:10px 18px;border-radius:12px;text-decoration:none;font-weight:700;color:#1b1d33;background:var(--teal)}
.btn.go{background:linear-gradient(90deg,#f6c27a,#f2b38a);font-size:18px}.btn .vip-lock{display:inline-block;margin-left:6px;padding:1px 8px;border-radius:999px;background:#2a1406;color:#ffd36b;font-size:12px;font-weight:800;white-space:nowrap}
.btn.alt{background:var(--panel-2);color:var(--text);border:1px solid var(--line)}
.btn.fav.on{border-color:#ff7a9a;color:#ffb3c4}
ul.eps{list-style:none;margin:0;padding:0}
ul.eps li{padding:10px 0;border-top:1px solid var(--line)}
ul.eps li:first-child{border-top:0}
ul.eps a{font-weight:700}
ul.eps p{margin:2px 0 0;color:var(--muted);font-size:15px}
iframe.video{height:auto;aspect-ratio:16/9;background:#000}
ul.videos{list-style:none;margin:14px 0 0;padding:0;display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
ul.videos a{display:block;font-weight:700;font-size:14px;color:inherit}
ul.videos img{display:block;width:100%;height:auto;aspect-ratio:16/9;object-fit:cover;border-radius:10px;margin-bottom:4px}
footer{color:var(--muted);font-size:14px;margin:24px 0 8px}
"""


def page(*, title: str, desc: str, url: str, image: str, image_alt: str, ld: list[dict], body: str, og_type: str = "website", fav: str = "") -> str:
    # 單集頁：「♡ 收藏」和宇宙島的「我的最愛」共用同一份（favorites.js 的 FAVORITES_KEY）；瀏覽器不能存就不顯示
    fav_btn = f'<button class="btn alt fav" type="button" data-fav="{esc(fav)}" aria-pressed="false" hidden>♡ 收藏</button> ' if fav else ""
    ld_html = "\n".join(f'<script type="application/ld+json">{json.dumps(x, ensure_ascii=False, separators=(",", ":"))}</script>' for x in ld)
    return f"""<!doctype html>
{MARK}
<html lang="zh-Hant-TW">
<head>
<meta charset="utf-8">
<!-- Google tag (gtag.js)：設定和事件在 analytics.js -->
<script async src="https://www.googletagmanager.com/gtag/js?id=G-TCSFN9XXEL"></script>
<script src="/analytics.js"></script>
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{esc(title)}</title>
<meta name="description" content="{esc(desc)}">
<meta name="robots" content="index,follow,max-image-preview:large">
<link rel="canonical" href="{url}">
<meta property="og:type" content="{og_type}">
<meta property="og:locale" content="zh_TW">
<meta property="og:site_name" content="科學好好聽-宇宙島">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:url" content="{url}">
<meta property="og:image" content="{image}">
<meta property="og:image:alt" content="{esc(image_alt)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="{esc(title)}">
<meta name="twitter:description" content="{esc(desc)}">
<meta name="twitter:image" content="{image}">
<link rel="icon" href="/assets/logo-square.jpg">
{ld_html}
<style>{STYLE}</style>
</head>
<body>
<div class="wrap">
<header><a href="/" aria-label="科學好好聽-宇宙島首頁"><img src="/assets/logo-banner.png" alt="科學好好聽" width="210" height="84"></a>
<span class="hbtns">{fav_btn}<button class="btn alt" type="button" data-share="{url}">🔗 分享</button> <a class="btn alt" href="/">🚀 打開宇宙島</a></span></header>
{body}
<footer>《科學好好聽》是給 4 到 12 歲孩子聽的科普 Podcast。前往 <a href="https://xn--5usa33m461dd8g.app/">科學好好聽官網（科普伴讀）</a>，或在 <a href="https://podcasts.apple.com/tw/podcast/id1812447277">Apple Podcasts</a>、<a href="https://open.spotify.com/show/1eyISRdcgDTwZqIqrP1qKv">Spotify</a> 收聽。<br><a href="/">科學好好聽-宇宙島</a>：每一集故事都是住在浮空島上的小居民。聽完到 <a href="https://lab.kidsci.app/">科學好好聽 實驗遊戲</a> 動手玩科學。</footer>
</div>
<script>
// 點擊才載入第三方播放器（Apple Podcasts / YouTube），讓靜態頁秒開、不卡 Googlebot 檢索
document.addEventListener('click', (ev) => {{
  const b = ev.target.closest('[data-embed-src]'); if (!b) return;
  const f = document.createElement('iframe');
  f.title = b.dataset.embedTitle || '播放器';
  f.src = b.dataset.embedSrc;
  if (b.dataset.embedVideo) {{
    f.className = 'video';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    b.replaceWith(f);
  }} else {{
    f.allow = 'autoplay *; encrypted-media *; clipboard-write';
    f.setAttribute('sandbox', 'allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation');
    b.parentNode.replaceWith(f);
  }}
}});
// 分享：手機打開系統分享選單（LINE、Facebook……），電腦複製網址；分享的是這一頁的正式網址
document.addEventListener('click', (ev) => {{
  const b = ev.target.closest('[data-share]'); if (!b) return;
  const url = b.dataset.share, title = document.title, label = b.textContent;
  const done = () => {{ b.textContent = '✅ 連結已複製，貼到 LINE 或 Facebook'; setTimeout(() => {{ b.textContent = label; }}, 2600); }};
  const copy = () => navigator.clipboard ? navigator.clipboard.writeText(url).then(done, () => prompt('複製這個連結：', url)) : prompt('複製這個連結：', url);
  if (navigator.share) navigator.share({{ title, text: title, url }}).catch((e) => {{ if (!e || e.name !== 'AbortError') copy(); }});
  else copy();
}});
// 收藏：存在這台裝置的瀏覽器裡，宇宙島右上角的 ❤️ 看得到全部
(() => {{
  const b = document.querySelector('[data-fav]'); if (!b) return;
  const KEY = 'kidsci-universe-favorites', code = b.dataset.fav;
  const load = () => {{ try {{ const v = JSON.parse(localStorage.getItem(KEY)); return Array.isArray(v) ? v.filter((c) => typeof c === 'string') : []; }} catch {{ return []; }} }};
  const paint = (on) => {{ b.textContent = on ? '❤️ 已收藏' : '♡ 收藏'; b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); }};
  try {{ localStorage.setItem(KEY + '-test', '1'); localStorage.removeItem(KEY + '-test'); }} catch {{ return; }}
  b.hidden = false; paint(load().includes(code));
  b.addEventListener('click', () => {{
    const list = load(), on = !list.includes(code);
    try {{ localStorage.setItem(KEY, JSON.stringify(on ? [code, ...list] : list.filter((c) => c !== code))); }} catch {{ b.textContent = '⚠️ 這個瀏覽器不能存收藏'; return; }}
    paint(on);
    if (on) b.title = '在宇宙島右上角的 ❤️ 看全部收藏';
  }});
  window.addEventListener('storage', (ev) => {{ if (ev.key === KEY) paint(load().includes(code)); }});
}})();
</script>
</body>
</html>
"""


def write_pages(root: Path, site: str, name: str, islands: list[dict], per: list[list[dict]], live: list, groups: dict, start: str, clean) -> list[tuple[str, str]]:
    """寫出所有頁面，回傳 sitemap 要列的 (網址, lastmod)。"""
    icons = (json.loads((root / "data/episode-icon-review.json").read_text(encoding="utf-8")).get("episodes") or {})
    home_of = {e["code"]: isl for isl, eps in zip(islands, per) for e in eps}
    series = {"@type": "PodcastSeries", "name": name, "url": "https://podcasts.apple.com/tw/podcast/id1812447277", "publisher": {"@id": ORG["@id"]}}
    catalog = json.loads((root / "data/catalog.json").read_text(encoding="utf-8"))
    curiosity = (catalog.get("shows") or {}).get("curiosity") or {}
    curiosity_series = {"@type": "PodcastSeries", "name": curiosity.get("name") or "科學好好聽：好奇號・宇宙大冒險",
                        "url": curiosity.get("apple") or "https://podcasts.apple.com/tw/podcast/id6829081115", "publisher": {"@id": ORG["@id"]}}
    urls: list[tuple[str, str]] = []
    keep_ep, keep_isle = set(), set()
    n_sub = sum(1 for eps in per for e in eps if e["state"] == "subscriber")  # 訂閱收聽的集數（單集頁用來吸引訂閱）

    def day(dt: datetime | None) -> str:
        return dt.strftime("%Y-%m-%d") if dt else ""

    def ep_item(e: dict, show_intro: bool = True) -> str:
        icon = emoji_icon(icons, e["code"])
        vip = ' <span class="tag vip">👑 訂閱收聽</span>' if e["state"] == "subscriber" else ' <span class="tag">▶ 免費聽</span>'
        vip += ' <span class="tag">🚀 好奇號</span>' if e.get("show") == "curiosity" else ""
        intro = f"<p>{esc(e['intro'])}</p>" if show_intro and e.get("intro") else ""
        return f'<li><a href="/ep/{e["code"]}/">{esc((icon + " ") if icon else "")}{esc(clean(e["title"]))}</a>{vip}{intro}</li>'

    anim = next((i for i, _ in live if i.get("videos")), None)

    def video_grid(eps: list[dict]) -> str:
        return '<ul class="videos">' + "".join(
            f'<li><a href="/ep/{e["code"]}/"><img src="/{esc(v["thumb"])}" alt="{esc(v["title"])}" width="320" height="180" loading="lazy"><span>{esc(v["title"])}</span></a></li>'
            for e in eps for v in e["videos"] if v.get("thumb")) + "</ul>"

    def video_ld(v: dict, title: str) -> dict:
        ld = {"@type": "VideoObject", "name": v["title"], "description": f"《{title}》的動畫", "embedUrl": f"https://www.youtube.com/embed/{v['id']}",
              "url": f"https://www.youtube.com/watch?v={v['id']}", "thumbnailUrl": [site + v["thumb"] if v.get("thumb") else f"https://i.ytimg.com/vi/{v['id']}/hqdefault.jpg"],
              "inLanguage": "zh-TW", "publisher": {"@id": ORG["@id"]}}
        if v.get("published"):
            ld["uploadDate"] = v["published"]
        return ld

    # ---- 每一集 ----
    for isl, eps in zip(islands, per):
        for e in eps:
            code, title = e["code"], clean(e["title"])
            url = f"{site}ep/{code}/"
            dt = published(e)
            listen = e.get("listen") or {}
            icon = emoji_icon(icons, code)
            vip = e["state"] == "subscriber"
            intro = e.get("intro") or ""
            cover = f"/{e['artworkLocal']}" if e.get("artworkLocal") else "/assets/logo-square.jpg"
            meta = [dt.strftime("%Y/%-m/%-d") if dt else "", f"{round(listen['duration'] / 60)} 分鐘" if listen.get("duration") else ""]
            tags = '<span class="tag vip">👑 訂閱收聽</span>' if vip else '<span class="tag">▶ 免費聽</span>'
            from_curiosity = e.get("show") == "curiosity"
            if from_curiosity:
                tags = f'<span class="tag">🚀 好奇號・宇宙大冒險{esc("・" + e["series"]) if e.get("series") else ""}</span>' + tags
            embed = apple_embed(listen.get("apple")) if not vip else None
            player = (f'<div class="embed-facade"><button type="button" data-podcast data-embed-src="{esc(embed)}" data-embed-title="用 Apple Podcasts 收聽：{esc(title)}">▶ 在網頁直接播放這一集（Apple Podcasts）</button></div>') if embed else ""
            buttons = "".join(f'<a class="btn" href="{esc(listen[k])}" rel="noopener">{label}{" 訂閱收聽" if vip else ""}</a>' for k, label in (("apple", "🍎 Apple Podcasts"), ("spotify", "🟢 Spotify")) if listen.get(k))
            how = (f"👑 這一集是訂閱收聽：在 Apple Podcasts 或 Spotify 訂閱「{name}」，就能聽完整集，還能解鎖全部 {n_sub} 集訂閱收聽的故事。<strong class=\"gift\">🎁 訂閱第一個月免費，先聽聽看再決定！</strong>" if vip
                   else f"▶ 免費聽！直接在這裡播放，或到 App 按「追蹤」，新的一集就會自己出現。另外還有 {n_sub} 集訂閱收聽的故事，訂閱第一個月免費。")
            games = (f'<section class="card"><h2>🎮 聽完來玩實驗遊戲</h2><p class="meta">闖關、收集、破案！動手玩，就知道故事裡的科學是怎麼回事。</p><div class="buttons">'
                     + "".join(f'<a class="btn go" href="{esc(lab["url"])}">🎮 {esc(lab["title"])}{" <span class=\"vip-lock\">🔒 訂閱者專屬</span>" if lab.get("vip") else ""}</a>' for lab in e.get("labs") or [] if lab.get("game"))
                     + '</div></section>\n') if any(lab.get("game") for lab in e.get("labs") or []) else ""
            videos = e.get("videos") or []
            watch = (f'<section class="card"><h2>🎬 看這一集的動畫</h2>'
                     + "".join(f'<button type="button" class="video-facade" data-video="{esc(code)}" data-code="{esc(code)}" data-embed-video="1" data-embed-src="https://www.youtube-nocookie.com/embed/{esc(v["id"])}?autoplay=1&rel=0" data-embed-title="{esc(v["title"])}"><img src="{esc("/" + v["thumb"] if v.get("thumb") else "https://i.ytimg.com/vi/" + v["id"] + "/hqdefault.jpg")}" alt="{esc(v["title"])}" width="640" height="360" loading="lazy"><span>▶ 點擊播放動畫</span></button>'
                               f'<p class="meta"><a href="https://www.youtube.com/watch?v={esc(v["id"])}" rel="noopener">在 YouTube 看：{esc(v["title"])}</a></p>' for v in videos)
                     + (f'<p class="meta">更多動畫住在 <a href="/isle/{anim["id"]}/">{esc(anim["emoji"])} {esc(anim["name"])}</a></p>' if anim else "") + '</section>\n') if videos else ""
            others = sorted((x for x in eps if x["code"] != code), key=newest)[:12]
            more = (f'<section class="card"><h2>{esc(isl["emoji"])} {esc(isl["name"])}的其他故事</h2><ul class="eps">'
                    + "".join(ep_item(x, False) for x in others)
                    + f'</ul><p><a href="/isle/{isl["id"]}/">看{esc(isl["name"])}全部 {len(eps)} 集 →</a></p></section>') if others else ""
            body = f"""<nav class="crumbs" aria-label="位置"><a href="/">宇宙島</a> › <a href="/isle/{isl['id']}/">{esc(isl['emoji'])} {esc(isl['name'])}</a></nav>
<main>
<article class="card">
<div class="hero"><img src="{cover}" alt="《{esc(title)}》封面" width="180" height="180">
<div><h1>{esc((icon + " ") if icon else "")}{esc(title)}</h1>
<p class="meta">{tags}{esc(" · ".join(x for x in meta if x))}</p>
<p class="meta">住在 <a href="/isle/{isl['id']}/">{esc(isl['emoji'])} {esc(isl['name'])}</a>{f'，也住在 <a href="/isle/{anim["id"]}/">{esc(anim["emoji"])} {esc(anim["name"])}</a>' if videos and anim else ''}</p></div></div>
</article>
<section class="card"><div class="captain"><img src="/assets/avatar-captain.png" alt="科學隊長" width="56" height="56"><div><p class="label">科學隊長的小介紹</p><p>{esc(intro)}</p></div></div></section>
{watch}<section class="card"><h2>🎧 收聽這一集</h2><p class="meta">{how}</p>{player}<div class="buttons">{buttons}</div></section>
{games}<section class="card"><h2>🚀 到宇宙島找這位小居民</h2><p class="meta">每一集故事都住在浮空島上。坐火箭到{esc(isl['name'])}，拖曳轉動畫面，還能拜訪其他故事。</p>
<div class="buttons"><a class="btn go" href="/#ch={code}">到宇宙島看這一集</a></div></section>
{more}
</main>"""
            if intro:
                if len(intro) <= 145:
                    desc = intro
                else:
                    cut = intro[:145]
                    for sep in ("。", "！", "？"):
                        pos = cut.rfind(sep)
                        if pos >= 70:
                            desc = cut[:pos + 1]
                            break
                    else:
                        desc = cut.rstrip("，、；： ") + "…"
            else:
                desc = f"《{name}》兒童科普 Podcast：{title}"
            ep_ld = {"@context": "https://schema.org", "@type": "PodcastEpisode", "@id": url + "#episode", "url": url, "name": title,
                     "description": intro, "inLanguage": "zh-TW", "image": site + cover.lstrip("/"), "partOfSeries": curiosity_series if from_curiosity else series,
                     "isAccessibleForFree": not vip, "sameAs": [listen[k] for k in ("apple", "spotify") if listen.get(k)]}
            ep_ld["publisher"] = ORG
            ep_ld["audience"] = {"@type": "PeopleAudience", "suggestedMinAge": 4, "suggestedMaxAge": 12}
            games_ld = [{"@type": "LearningResource", "@id": lab["url"] + "#game", "url": lab["url"], "name": lab["title"]}
                        for lab in e.get("labs") or [] if lab.get("url", "").startswith("https://lab.kidsci.app/")]
            if games_ld:
                ep_ld["subjectOf"] = games_ld  # 這一集延伸出來的實驗遊戲（實驗頁那邊用 isBasedOn 指回來）
            if videos:
                ep_ld["video"] = [video_ld(v, title) for v in videos]  # 這一集的 YouTube 動畫
            if dt:
                ep_ld["datePublished"] = dt.strftime("%Y-%m-%d")
            if listen.get("duration"):
                ep_ld["timeRequired"] = f"PT{round(listen['duration'] / 60)}M"
            crumbs = {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
                {"@type": "ListItem", "position": 1, "name": "科學好好聽-宇宙島", "item": site},
                {"@type": "ListItem", "position": 2, "name": isl["name"], "item": f"{site}isle/{isl['id']}/"},
                {"@type": "ListItem", "position": 3, "name": title, "item": url}]}
            out = root / "ep" / code / "index.html"
            out.parent.mkdir(parents=True, exist_ok=True)
            out.write_text(page(title=f"{title}｜{name}-宇宙島", desc=desc, url=url, image=site + cover.lstrip("/"), image_alt=f"《{title}》封面",
                                ld=[ep_ld, crumbs], body=body, og_type="article", fav=code), encoding="utf-8")
            keep_ep.add(code)
            urls.append((url, day(dt)))

    # ---- 每一座島 ----
    for isl, eps in live:
        if isl["id"] == start:
            continue
        url = f"{site}isle/{isl['id']}/"
        eps = eps if isl.get("videos") else sorted(eps, key=newest)  # 動畫島照 EP 順序
        group = groups.get(isl.get("group") or "")
        group_line = f"{esc(group['emoji'])} {esc(group['name'])}的一座島 · " if group else ""
        tour = "".join(f"<h3>{esc(p['title'])}</h3><p>{esc(p['text'])}</p>" for p in isl.get("tour", []))
        body = f"""<nav class="crumbs" aria-label="位置"><a href="/">宇宙島</a> › {esc(isl['emoji'])} {esc(isl['name'])}</nav>
<main>
<section class="card"><h1>{esc(isl['emoji'])} {esc(isl['name'])}</h1><p class="meta">{group_line}{f'{len(eps)} 集故事有動畫' if isl.get('videos') else f'住著 {len(eps)} 集故事'}</p>
<p>{esc(isl['intro'])}</p>{tour}{video_grid(eps) if isl.get('videos') else ''}
<div class="buttons"><a class="btn go" href="/#isle={isl['id']}">🚀 坐火箭到{esc(isl['name'])}</a></div></section>
<section class="card"><h2>島上的故事</h2><ul class="eps">{"".join(ep_item(e) for e in eps)}</ul></section>
<section class="card"><h2>其他的島</h2><p>{" · ".join(f'<a href="/isle/{o["id"]}/">{esc(o["emoji"])} {esc(o["name"])}</a>' for o, _ in live if o["id"] not in (start, isl["id"]))}</p></section>
</main>"""
        latest = max((published(e) for e in eps if published(e)), default=None)
        ld = [{"@context": "https://schema.org", "@type": "CollectionPage", "url": url, "name": f"{isl['name']}｜{name}-宇宙島", "description": isl["intro"], "inLanguage": "zh-TW", "publisher": {"@id": ORG["@id"]},
               "mainEntity": {"@type": "ItemList", "numberOfItems": len(eps), "itemListElement": [
                   {"@type": "ListItem", "position": n + 1, "url": f"{site}ep/{e['code']}/", "name": clean(e["title"])} for n, e in enumerate(eps)]}},
              {"@context": "https://schema.org", "@type": "BreadcrumbList", "itemListElement": [
                  {"@type": "ListItem", "position": 1, "name": "科學好好聽-宇宙島", "item": site},
                  {"@type": "ListItem", "position": 2, "name": isl["name"], "item": url}]}]
        out = root / "isle" / isl["id"] / "index.html"
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(page(title=f"{isl['name']}：{len(eps)} 集兒童科學故事｜{name}-宇宙島", desc=f"{isl['intro']} {len(eps)} 集《{name}》兒童科普 Podcast 住在這座島上，點一下就能聽。",
                            url=url, image=f"{site}assets/og-cover.jpg", image_alt=f"科學好好聽-宇宙島：{isl['name']}", ld=ld, body=body), encoding="utf-8")
        keep_isle.add(isl["id"])
        urls.append((url, day(latest)))

    # 已經下架或改代碼的集數：拿掉舊頁面（只刪這支程式產生的）
    for folder, keep in (("ep", keep_ep), ("isle", keep_isle)):
        for d in (root / folder).iterdir():
            f = d / "index.html"
            if d.is_dir() and d.name not in keep and f.exists() and MARK in f.read_text(encoding="utf-8"):
                shutil.rmtree(d)
    return urls
