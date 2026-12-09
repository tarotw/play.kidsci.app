// 🔔 宇宙島通知中心（像 Facebook 右上角的通知）：讓小朋友常常回來，每次都有新發現。
// 通知從哪裡來：
// - data/notifications.json（tools/build_notifications.py 每天產生）：新居民、新動畫、新實驗遊戲、新的島、新功能
// - 瀏覽器自己算、跟這個人有關的：今天的明星居民（每天換）、🔥 連續來訪天數、你去過的島有新居民、
//   你收藏的故事有新遊戲／動畫、第一次來的歡迎
// 記在這台裝置（localStorage）：看過（紅點消失）、點過（不再反白）、按掉（不再出現），跟記得走過哪些島一樣。
// 母島導覽的第一頁「🆕 宇宙島新鮮事」也在這裡（data/news.json 的 say，科學隊長一開始就說）。
// 不從 channel.js 匯入（那邊會碰到瀏覽器的東西，node 測試載不進來）
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const STATE_KEY = 'kidsci-universe-notify-v1'; // {first, seen:[], read:[], gone:[], days:[]}
const VISIT_KEY = 'kidsci-universe-visit'; // {at: 這次來的時間, since: 上一次來的時間}
const OLD_NEWS_KEY = 'kidsci-universe-news-seen'; // 上一版「新鮮事」看過的 id（搬到 seen）
const DAY = 864e5, SESSION = 3 * 36e5; // 3 小時內重新整理算同一次來
const FIRST_FRESH = 7 * DAY, FIRST_MAX = 5; // 第一次來：只有最近一週、最多 5 則算新的（不要一次塞滿）
const readJSON = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 停用儲存也能看，只是記不住 */ } };
const when = (e) => Date.parse(e.listen?.pubDate || '') || 0;
const short = (t) => { const s = String(t).split(/[：:｜|]/)[0].trim(); return s.length > 14 ? (s.match(/^.{4,}?[？?！!]/)?.[0] || s) : s; };
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const midnight = (d = new Date()) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

/** 今天的明星居民：用日期挑一位有介紹的免費聽故事（每天換、同一天大家一樣）。 */
export function dailyStar(episodes, date = new Date()) {
  const pool = episodes.filter((e) => e.state === 'public' && e.intro).sort((a, b) => a.code.localeCompare(b.code, 'en', { numeric: true }));
  if (!pool.length) return null;
  let h = 2166136261;
  for (const ch of dayKey(date)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return pool[h % pool.length];
}

/** 連續來訪幾天（days 是來過的日期 YYYY-MM-DD，今天要在裡面）。 */
export function streakOf(days, today = new Date()) {
  const set = new Set(days);
  let n = 0;
  for (let d = new Date(today); set.has(dayKey(d)); d.setDate(d.getDate() - 1)) n++;
  return n;
}

/** 幾分鐘前、幾小時前、昨天、幾天前、月/日。 */
export function ago(ms, now = Date.now()) {
  const s = Math.max(0, now - ms) / 1000;
  if (s < 60) return '剛剛';
  if (s < 3600) return `${Math.floor(s / 60)} 分鐘前`;
  if (s < 86400) return `${Math.floor(s / 3600)} 小時前`;
  if (s < 2 * 86400) return '昨天';
  if (s < 7 * 86400) return `${Math.floor(s / 86400)} 天前`;
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()}`;
}

/**
 * 第一次來的人：一週以前的通知先當作看過、點過（只有最新幾則亮紅點），不然一打開就是幾十則。
 * 回傳新的 state（不改原本的）。
 */
export function firstVisitState(items, now = Date.now()) {
  const fresh = items.filter((i) => Date.parse(i.at) > now - FIRST_FRESH).slice(0, FIRST_MAX).map((i) => i.id);
  const old = items.map((i) => i.id).filter((id) => !fresh.includes(id));
  return { first: now, seen: old, read: old, gone: [], days: [] };
}

export function createNews({ news, feed, episodes, isles, dialog, button, openEpisode, goIsle, openLab, getStamps, getVisited, getFavorites }) {
  const now = Date.now();
  // ---------- 上一次什麼時候來（「歡迎回來！多了 N 個新居民」） ----------
  const visit = readJSON(VISIT_KEY, {});
  const sameSession = visit.at && now - visit.at < SESSION;
  const since = sameSession ? visit.since ?? null : visit.at ?? null;
  writeJSON(VISIT_KEY, { at: now, since });

  const features = news?.items || [];
  const byCode = new Map(episodes.map((e) => [e.code, e]));
  const isleDef = (id) => isles.find((x) => x.def.id === id)?.def;
  const byNew = [...episodes].sort((a, b) => when(b) - when(a));
  const cut = since ?? now - 7 * DAY;
  const fresh = byNew.filter((e) => when(e) > cut);
  const freshVideos = episodes.flatMap((e) => e.videos || []).filter((v) => Date.parse(v.published || '') > cut);
  const gameEps = episodes.filter((e) => e.labs?.some((l) => l.game));
  const games = new Set(gameEps.flatMap((e) => e.labs.filter((l) => l.game).map((l) => l.url))).size;
  const star = dailyStar(episodes);
  const today = dayKey();

  // ---------- 這台裝置記得的事 ----------
  const server = (feed?.items || []).filter((i) => i.type !== 'ep' || byCode.has(i.code));
  let state = readJSON(STATE_KEY, null);
  const firstTime = !state;
  if (firstTime) {
    state = firstVisitState(server, now);
    readJSON(OLD_NEWS_KEY, []).forEach((id) => state.seen.push(`news:${id}`)); // 上一版看過的新鮮事
  }
  if (state.days?.at(-1) !== today) state.days = [...(state.days || []), today].slice(-60);
  const streak = streakOf(state.days);

  // ---------- 這個人的通知清單 ----------
  const mine = [];
  if (now - state.first < 30 * DAY) mine.push({ id: 'welcome', type: 'welcome', at: new Date(state.first).toISOString() }); // 按掉就記在 gone
  if (star) mine.push({ id: `star:${today}`, type: 'star', at: new Date(midnight() + 1000).toISOString(), code: star.code, title: star.title, img: star.artworkLocal });
  if (streak >= 2) mine.push({ id: `streak:${today}`, type: 'streak', at: new Date(midnight() + 2000).toISOString(), n: streak });
  const all = [...server, ...mine].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  const ids = new Set(all.map((i) => i.id));
  // 只留現在清單裡有的 id（舊的通知過期了就不用記）
  const keep = (list) => [...new Set(list || [])].filter((id) => ids.has(id));
  let seen = new Set(keep(state.seen)), read = new Set(keep(state.read)), gone = new Set(keep(state.gone));
  function save() { writeJSON(STATE_KEY, { first: state.first, days: state.days, seen: [...seen], read: [...read], gone: [...gone] }); }
  save();

  const visible = () => all.filter((i) => !gone.has(i.id));
  // 打開過那一集的故事卡，那一則「新居民」也算點過了
  const isRead = (i) => read.has(i.id) || (i.type === 'ep' && getStamps().seen.includes(i.code));
  const badgeItems = () => visible().filter((i) => !seen.has(i.id) && !isRead(i));
  const baseTitle = document.title.replace(/^\(\d+\+?\) /, '');
  const isCrawler = /bot|crawl|spider|slurp/i.test(navigator.userAgent || '');
  function paintBadge() {
    const n = badgeItems().length;
    const dot = button.querySelector('.news-dot');
    dot.hidden = !n;
    dot.textContent = n > 9 ? '9+' : n;
    button.setAttribute('aria-label', n ? `通知（${n} 則新的）` : '通知');
    if (!isCrawler) document.title = n ? `(${n > 9 ? '9+' : n}) ${baseTitle}` : baseTitle; // 像 Facebook：分頁標題也看得到
  }

  // ---------- 一則通知長什麼樣子 ----------
  const TYPE = { ep: '🐣', video: '🎬', game: '🎮', isle: '🏝️', news: '🆕', star: '⭐', streak: '🔥', welcome: '👋' };
  const favs = () => new Set(getFavorites());
  function describe(i) {
    const e = byCode.get(i.code);
    const fav = favs();
    const isFav = (codes) => codes.some((c) => fav.has(c));
    switch (i.type) {
      case 'ep': {
        const d = isleDef(i.isle);
        const where = d ? `${d.emoji} ${d.name}` : '宇宙島';
        const head = fav.has(i.code) ? '❤️ 你收藏的故事上架了！' : d && getVisited().has(d.id) ? `🐣 你去過的${where}搬來新居民！` : `🐣 新居民搬進${where}`;
        const tags = `${i.show === 'curiosity' ? '🚀 好奇號 ' : ''}${i.state === 'subscriber' ? '👑 訂閱收聽' : '▶ 免費聽'}`;
        return { head, text: i.title, tags, img: i.img };
      }
      case 'video': {
        const codes = (i.more || [i]).map((v) => v.code);
        const head = isFav(codes) ? '❤️ 你收藏的故事有動畫了！' : i.more ? `🎬 ${i.more.length} 支新動畫上映！` : '🎬 新動畫上映！';
        return { head, text: i.more ? i.more.map((v) => v.title.replace(/^.*?EP\.?\s*/i, 'EP.')).join('、') : i.title, img: i.img, chips: i.more?.map((v) => ({ label: `🎬 ${short(v.title.replace(/^.*?｜/, ''))}`, code: v.code })) };
      }
      case 'game': {
        const list = i.more || [i];
        const head = isFav(list.map((g) => g.code).filter(Boolean)) ? '❤️ 你收藏的故事有新遊戲了！' : i.more ? `🎮 ${list.length} 個新的實驗遊戲！` : '🎮 新的實驗遊戲！';
        const text = i.more ? `${list.slice(0, 3).map((g) => g.title.split('：')[0]).join('、')}${list.length > 3 ? `…還有 ${list.length - 3} 個` : ''}` : `${i.title}${i.ep ? `（聽完「${i.ep}」來玩）` : ''}`;
        return { head, text, img: i.img, chips: i.more?.slice(0, 8).map((g) => ({ label: `🎮 ${g.title.split('：')[0]}`, lab: g })) };
      }
      case 'isle': return { head: `🏝️ 新的島出現了：${i.title}`, text: i.text, emoji: i.title.split(' ')[0] };
      case 'news': return { head: `${i.emoji || '🆕'} ${i.title}`, text: i.text, emoji: i.emoji || '🆕' };
      case 'star': return { head: '⭐ 今天的明星居民', text: `${i.title}${e?.intro ? `：${e.intro.slice(0, 40)}…` : ''}`, img: i.img };
      case 'streak': return { head: `🔥 你連續 ${i.n} 天來宇宙島了！`, text: `明天再來就是 ${i.n + 1} 天！今天的明星居民在等你喔。`, emoji: '🔥' };
      case 'welcome': return { head: '👋 歡迎來到宇宙島！', text: '有新的故事、新的島、新遊戲，鈴鐺就會亮紅點。看過、按掉的通知，這台裝置都會記得喔！', emoji: '👋' };
      default: return { head: i.title || '', text: i.text || '' };
    }
  }

  function act(i) {
    read.add(i.id); seen.add(i.id); save(); paintBadge();
    if (i.type === 'game' && !i.more && i.url) { openLab(i.url, i.title, i.code); return; }
    if (i.type === 'game' && i.more?.[0]) { const g = i.more[0]; openLab(g.url, g.title, g.code); return; }
    if (i.type === 'isle') { goIsle(i.isle); return; }
    if (i.type === 'news') { run(i.go); return; }
    if (i.type === 'streak' && star) { openEpisode(star.code); return; }
    if (i.code && byCode.has(i.code)) openEpisode(i.code);
  }
  function run(go) {
    if (go?.isle) goIsle(go.isle);
    else if (go?.game && gameEps.length) openEpisode(gameEps[Math.floor(Math.random() * gameEps.length)].code);
    else if (go?.url) window.open(go.url, '_blank', 'noopener');
  }

  // ---------- 通知面板 ----------
  let filter = 'all';
  const row = (i) => {
    const d = describe(i), unread = !isRead(i);
    const pic = d.img ? `<img src="${esc(d.img)}" alt="" loading="lazy" decoding="async" onerror="this.replaceWith(Object.assign(document.createElement('span'),{className:'nt-emo',textContent:'${esc(d.emoji || TYPE[i.type] || '🔔')}'}))">` : `<span class="nt-emo">${esc(d.emoji || TYPE[i.type])}</span>`;
    const chips = d.chips?.length ? `<div class="nt-chips">${d.chips.map((c, n) => `<button type="button" class="nt-chip" data-nt-chip="${esc(i.id)}" data-n="${n}">${esc(c.label)}</button>`).join('')}</div>` : '';
    return `<li class="nt${unread ? ' unread' : ''}">
      <button type="button" class="nt-main" data-nt="${esc(i.id)}">
        <span class="nt-pic">${pic}<span class="nt-type" aria-hidden="true">${TYPE[i.type] || '🔔'}</span></span>
        <span class="nt-body"><span class="nt-head">${esc(d.head)}</span><span class="nt-text">${esc(d.text)}</span>
          <span class="nt-time">${ago(Date.parse(i.at), now)}${d.tags ? ` · ${esc(d.tags)}` : ''}</span></span>
        ${unread ? '<span class="nt-dot" aria-label="還沒看"></span>' : ''}
      </button>
      <button type="button" class="nt-x" data-nt-x="${esc(i.id)}" aria-label="不要再顯示這則通知">✕</button>${chips}</li>`;
  };
  function render() {
    const list = visible().filter((i) => filter === 'all' || !isRead(i));
    const fresh0 = list.filter((i) => !isRead(i)), older = list.filter((i) => isRead(i));
    const unreadN = visible().filter((i) => !isRead(i)).length;
    dialog.innerHTML = `<div class="inner">
      <div class="nt-top"><h2 id="news-title">🔔 通知</h2>
        <button class="close" type="button" data-close aria-label="關閉">✕</button></div>
      <div class="nt-bar" role="group" aria-label="篩選通知">
        <button type="button" class="nt-filter${filter === 'all' ? ' on' : ''}" data-nt-filter="all" aria-pressed="${filter === 'all'}">全部</button>
        <button type="button" class="nt-filter${filter === 'unread' ? ' on' : ''}" data-nt-filter="unread" aria-pressed="${filter === 'unread'}">未讀${unreadN ? ` ${unreadN}` : ''}</button>
        ${unreadN ? '<button type="button" class="nt-all-read" data-nt-allread>✓ 全部標為已讀</button>' : ''}</div>
      ${fresh0.length ? `<h3 class="nt-h">新的</h3><ul class="nt-list">${fresh0.map(row).join('')}</ul>` : ''}
      ${older.length && filter === 'all' ? `<h3 class="nt-h">較早</h3><ul class="nt-list">${older.map(row).join('')}</ul>` : ''}
      ${!list.length ? `<p class="nt-empty">${filter === 'unread' ? '🎉 通知都看完了！' : '還沒有通知。'}明天再來，看看今天的明星居民是誰！</p>` : ''}
      <p class="nt-foot">🔒 看過、按掉的通知只記在這台裝置的瀏覽器裡。${streak >= 2 ? `　🔥 連續 ${streak} 天` : ''}</p></div>`;
  }
  function openPanel() {
    render();
    if (!dialog.open) dialog.showModal();
    visible().forEach((i) => seen.add(i.id)); // 打開就算看過：紅點消失，沒點過的還是反白（跟 Facebook 一樣）
    save(); paintBadge();
  }
  dialog.addEventListener('click', (ev) => {
    const x = ev.target.closest('[data-nt-x]');
    if (x) { gone.add(x.dataset.ntX); save(); paintBadge(); render(); return; }
    const f = ev.target.closest('[data-nt-filter]');
    if (f) { filter = f.dataset.ntFilter; render(); return; }
    if (ev.target.closest('[data-nt-allread]')) { visible().forEach((i) => read.add(i.id)); save(); paintBadge(); render(); return; }
    const chip = ev.target.closest('[data-nt-chip]');
    if (chip) {
      const i = all.find((y) => y.id === chip.dataset.ntChip), c = describe(i).chips[Number(chip.dataset.n)];
      read.add(i.id); save(); paintBadge(); dialog.close();
      if (c.lab) openLab(c.lab.url, c.lab.title, c.lab.code); else openEpisode(c.code);
      return;
    }
    const main = ev.target.closest('[data-nt]');
    if (main) { const i = all.find((y) => y.id === main.dataset.nt); dialog.close(); if (i) act(i); }
  });
  button.addEventListener('click', openPanel);
  // 故事卡打開過的「新居民」也算點過：紅點跟著更新
  document.addEventListener('kidsci-story-open', () => setTimeout(paintBadge, 50));
  paintBadge();
  if (badgeItems().length) { button.classList.add('ring'); setTimeout(() => button.classList.remove('ring'), 2600); }

  // ---------- 母島導覽的第一頁：科學隊長一開始就說 ----------
  function tourPage() {
    // 隊長說的話要短（手機上一眼看完）：沒看過的新功能最多兩則（都看過就說最新的一則）、你不在時多了誰、今天的明星居民
    const say = (i) => (i.say || i.title).replace('{games}', games);
    const unseenFeatures = features.filter((i) => !seen.has(`news:${i.id}`));
    const tell = (unseenFeatures.length ? unseenFeatures : features).slice(0, since && fresh.length ? 1 : 2);
    const parts = [];
    if (since && fresh.length) parts.push(`歡迎回來！你不在的時候，多了 ${fresh.length} 個新居民${freshVideos.length ? `、${freshVideos.length} 支新動畫` : ''}。`);
    parts.push(...tell.map(say));
    // 沒有新居民、也只說一則新功能時，換成每天不一樣的「今天的明星居民」（手機上字才不會太多）
    const showStar = star && parts.length < 2;
    if (showStar) parts.push(`今天的明星居民是「${short(star.title)}」。`);
    const actions = tell.filter((i) => i.label).map((i) => ({ label: i.label, run: () => run(i.go) }));
    if (since && fresh.length) actions.push({ label: '👋 看新居民', run: () => openEpisode(fresh[0].code) });
    else if (showStar) actions.push({ label: '⭐ 明星居民', run: () => openEpisode(star.code) });
    tell.forEach((i) => seen.add(`news:${i.id}`)); save(); paintBadge();
    const n = badgeItems().length;
    actions.push({ label: `🔔 看通知${n ? `（${n > 9 ? '9+' : n}）` : ''}`, run: openPanel });
    return { title: '🆕 宇宙島新鮮事', text: parts.join(''), actions };
  }

  return { tourPage, openPanel, star, streak, unread: () => badgeItems().length };
}
