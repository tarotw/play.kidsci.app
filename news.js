// 宇宙島新鮮事：讓常回來的小朋友每次都有新發現。
// - 新功能：data/news.json（動畫島、實驗遊戲…），沒看過的會亮紅點
// - 你上次來之後新上架的居民、新動畫（自動，從 catalog.json 的上架日期算）
// - 今天的明星居民：每天換一位免費聽的故事（同一天大家看到的一樣）
// 母島導覽的第一頁就是新鮮事（科學隊長一開始就會說），右上角 📰 按鈕打開完整的新鮮事。
import { esc } from './channel.js';
import { iconMarkup } from './topic-art.js';
import { iconFor } from './explorer.js';

const SEEN_KEY = 'kidsci-universe-news-seen'; // 看過的新功能 id
const VISIT_KEY = 'kidsci-universe-visit'; // {at: 這次來的時間, since: 上一次來的時間, ack: 打開新鮮事的時間}
const DAY = 864e5, SESSION = 3 * 36e5; // 3 小時內重新整理算同一次來
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 停用儲存也能看 */ } };
const when = (e) => Date.parse(e.listen?.pubDate || '') || 0;
const short = (t) => { const s = String(t).split(/[：:｜|]/)[0].trim(); return s.length > 14 ? (s.match(/^.{4,}?[？?！!]/)?.[0] || s) : s; };
const ymd = (ms) => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()}`; };

/** 今天的明星居民：用日期挑一位有介紹的免費聽故事（每天換、同一天固定）。 */
export function dailyStar(episodes, date = new Date()) {
  const pool = episodes.filter((e) => e.state === 'public' && e.intro).sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
  if (!pool.length) return null;
  const key = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
  let h = 2166136261;
  for (const ch of key) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return pool[h % pool.length];
}

export function createNews({ news, episodes, dialog, button, openEpisode, goIsle }) {
  const now = Date.now();
  const visit = read(VISIT_KEY, {});
  const sameSession = visit.at && now - visit.at < SESSION;
  const since = sameSession ? visit.since ?? null : visit.at ?? null; // 上一次來的時間（第一次來是 null）
  write(VISIT_KEY, { at: now, since, ack: sameSession ? visit.ack : 0 });
  let ack = sameSession ? visit.ack || 0 : 0;
  const items = news?.items || [];
  let seen = new Set(read(SEEN_KEY, []));
  const cut = since ?? now - 7 * DAY; // 第一次來：最近一週上架的算新的
  const byNew = [...episodes].sort((a, b) => when(b) - when(a));
  const fresh = byNew.filter((e) => when(e) > cut);
  const videos = episodes.flatMap((e) => (e.videos || []).map((v) => ({ ...v, code: e.code, at: Date.parse(v.published || '') || 0 }))).sort((a, b) => b.at - a.at);
  const freshVideos = videos.filter((v) => v.at > cut);
  const gameEps = episodes.filter((e) => e.labs?.some((l) => l.game));
  const games = new Set(gameEps.flatMap((e) => e.labs.filter((l) => l.game).map((l) => l.url))).size;
  const star = dailyStar(episodes);

  const unseen = () => items.filter((i) => !seen.has(i.id));
  const freshForDot = () => (since ? fresh.filter((e) => when(e) > Math.max(since, ack)).length : 0);
  function paintDot() {
    const n = unseen().length + freshForDot();
    const dot = button.querySelector('.news-dot');
    dot.hidden = !n;
    dot.textContent = n > 9 ? '9+' : n;
    button.setAttribute('aria-label', n ? `宇宙島新鮮事（${n} 則新的）` : '宇宙島新鮮事');
  }
  function markSeen(ids) { ids.forEach((id) => seen.add(id)); write(SEEN_KEY, [...seen]); paintDot(); }

  function run(item) {
    if (item.go?.isle) goIsle(item.go.isle);
    else if (item.go?.game && gameEps.length) openEpisode(gameEps[Math.floor(Math.random() * gameEps.length)].code);
    else if (item.go?.url) window.open(item.go.url, '_blank', 'noopener');
  }

  /** 母島導覽的第一頁：新功能、你不在時多了誰、今天的明星居民。 */
  function tourPage() {
    // 隊長說的話要短（手機上一眼看完）：沒看過的新功能最多兩則（都看過就說最新的一則）、你不在時多了誰、今天的明星居民
    const say = (i) => (i.say || i.title).replace('{games}', games);
    const tell = (unseen().length ? unseen() : items).slice(0, since && fresh.length ? 1 : 2);
    const parts = [];
    if (since && fresh.length) parts.push(`歡迎回來！你不在的時候，多了 ${fresh.length} 個新居民${freshVideos.length ? `、${freshVideos.length} 支新動畫` : ''}。`);
    parts.push(...tell.map(say));
    // 沒有新居民、也只說一則新功能時，換成每天不一樣的「今天的明星居民」（手機上字才不會太多）
    const showStar = star && parts.length < 2;
    if (showStar) parts.push(`今天的明星居民是「${short(star.title)}」。`);
    const actions = tell.filter((i) => i.label).map((i) => ({ label: i.label, run: () => run(i) }));
    if (since && fresh.length) actions.push({ label: '👋 看新居民', run: () => openEpisode(fresh[0].code) });
    else if (showStar) actions.push({ label: '⭐ 明星居民', run: () => openEpisode(star.code) });
    actions.push({ label: '📰 全部新鮮事', run: openPanel });
    markSeen(tell.map((i) => i.id));
    return { title: '🆕 宇宙島新鮮事', text: parts.join(''), actions };
  }

  const isNew = (e) => when(e) > cut;
  const epRow = (e, extra = '') => `<li><button type="button" class="news-ep" data-news-ep="${esc(e.code)}">
      <span class="ic">${iconMarkup(iconFor(e))}</span><span class="tt">${esc(e.title)}</span>
      <span class="meta">${when(e) ? ymd(when(e)) : ''}${isNew(e) ? ' <b class="new">NEW</b>' : ''}${e.show === 'curiosity' ? ' 🚀 好奇號' : ''}${extra}</span></button></li>`;

  function openPanel() {
    const fresh0 = new Set(unseen().map((i) => i.id));
    const feature = items.map((i) => `<li class="news-item"><span class="em" aria-hidden="true">${esc(i.emoji || '🆕')}</span><div>
        <h3>${esc(i.title)}${fresh0.has(i.id) ? ' <b class="new">NEW</b>' : ''}</h3><p>${esc(i.text)}</p>
        ${i.label ? `<button type="button" class="btn game" data-news-go="${esc(i.id)}">${esc(i.label)}</button>` : ''}<p class="when">${esc(i.date || '')}</p></div></li>`).join('');
    const vids = videos.slice(0, 4).map((v) => `<li><button type="button" class="news-video" data-news-ep="${esc(v.code)}" aria-label="看動畫：${esc(v.title)}">
        <img src="${esc(v.thumb || `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`)}" alt="" width="320" height="180" loading="lazy">${v.at > cut ? '<b class="new">NEW</b>' : ''}</button></li>`).join('');
    dialog.innerHTML = `<div class="inner">
      <button class="close" type="button" data-close aria-label="關閉">✕</button>
      <p class="hero" aria-hidden="true">📰</p>
      <h2 id="news-title">宇宙島新鮮事</h2>
      <p class="hint">${since && fresh.length ? `歡迎回來！你上次來是 ${ymd(since)}，之後多了 ${fresh.length} 個新居民。` : '宇宙島常常有新居民、新動畫和新遊戲，記得常回來看看！'}</p>
      ${star ? `<h3 class="news-h">⭐ 今天的明星居民 <small>每天換一位</small></h3><ul class="eps news-eps star">${epRow(star)}</ul>` : ''}
      <h3 class="news-h">🆕 新功能</h3><ul class="news-items">${feature}</ul>
      ${vids ? `<h3 class="news-h">🎬 最新動畫 <small>點了就能看</small></h3><ul class="news-videos">${vids}</ul>` : ''}
      <h3 class="news-h">🐣 最新上架的居民</h3><ul class="eps news-eps">${byNew.slice(0, 8).map((e) => epRow(e)).join('')}</ul>
      <p class="hint news-foot">🎮 已經有 ${games} 個實驗遊戲，聽完故事點卡片上的橘色按鈕就能玩！</p></div>`;
    markSeen(items.map((i) => i.id));
    ack = now; write(VISIT_KEY, { at: now, since, ack });
    paintDot();
    if (!dialog.open) dialog.showModal();
  }

  dialog.addEventListener('click', (ev) => {
    const ep = ev.target.closest('[data-news-ep]');
    if (ep) { dialog.close(); openEpisode(ep.dataset.newsEp); return; }
    const go = ev.target.closest('[data-news-go]');
    if (go) { const item = items.find((i) => i.id === go.dataset.newsGo); dialog.close(); if (item) run(item); }
  });
  button.addEventListener('click', openPanel);
  paintDot();
  return { tourPage, openPanel, star, fresh, unseen };
}
