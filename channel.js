// 科學好好聽-宇宙島：頻道卡（介紹對話＋到 Apple Podcasts、Spotify 收聽）、實驗、航行日誌。萬物旋鈕版（app.js）與放大縮小版（zoom.js）共用。
import { iconFor } from './explorer.js';
import { iconMarkup } from './topic-art.js';
import { speakLines, stopSpeaking, pauseSpeaking, resumeSpeaking, canSpeak } from './speech.js';

import { shortIntro } from './episode-intro.js';
import { episodeArtwork, episodeArtworkSources, episodeMeta } from './episode-profile.js';
import { loadFavorites, isFavorite, toggleFavorite, removeFavorite, FAVORITES_EVENT, FAVORITES_KEY } from './favorites.js';

const LAB_ORIGIN = 'https://lab.kidsci.app';
const SITE = 'https://play.kidsci.app/';
const LAB_STAMP_SECONDS = 60;
// 訂閱的第一個月免費（Apple Podcasts、Spotify 都是）：吸引大人訂閱
export const FREE_MONTH = '🎁 訂閱第一個月免費';

const $ = (sel) => document.querySelector(sel);
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (_, k) => vars[k] ?? '');
export const pick = (list) => list[Math.floor(Math.random() * list.length)];

export function stateBadge(e) {
  if (e.state === 'subscriber') return '<span class="badge vip">👑 訂閱收聽</span>';
  return '<span class="badge can">▶ 免費聽</span>';
}

/**
 * byCode：代碼 → 集數；lines：dialogue.json；getStamps()：目前的星章；
 * addStamp(kind, code)：蓋章（seen／ear／hand）；onOpen(code)：打開頻道卡時；onClear()：清除航行日誌。
 */
export function createChannels({ byCode, lines, getStamps, addStamp, onOpen = () => {}, onClear = () => {} }) {
  let labTimer = null;
  const subCount = [...byCode.values()].filter((x) => x.state === 'subscriber').length;

  const stampMarks = (code) => {
    const st = getStamps();
    return (st.ear.includes(code) ? '👂' : '') + (st.hand.includes(code) ? '✋' : '');
  };

  // 每次打開、關掉都換一個號碼：還在讀資料時被關掉（或又點了別人），就不要再跳出來
  let openSeq = 0;
  // close 事件會延後送達；快速開了下一集時，不讓上一張卡片的事件清掉新播放器。
  $('#channel').addEventListener('close', () => { if (!$('#channel').open) openSeq++; });
  async function openChannel(code) {
    const e = byCode.get(code);
    if (!e) return;
    window.kidsciTrack?.episode(e);
    const mine = ++openSeq;
    stopTalk();
    $('#channel .embed iframe')?.remove();
    document.dispatchEvent(new CustomEvent('kidsci-story-open'));
    onOpen(code);
    addStamp('seen', code);
    let content = null;
    if (e.content) {
      try { content = await (await fetch(e.content)).json(); } catch { content = null; }
    }
    if (mine !== openSeq) return;
    const listen = e.listen || {};
    // 收聽：Apple Podcasts、Spotify（點一下就在新分頁打開）
    const platform = (url, icon, name, cls) => (url ? `<a class="btn pf ${cls}" href="${esc(url)}" target="_blank" rel="noopener" data-ear="${esc(code)}">${icon} ${esc(name)}</a>` : '');
    // 訂閱收聽的集數：按鈕直接寫「訂閱收聽」，讓大人知道訂閱就能聽
    const sub = e.state === 'subscriber' ? ' 訂閱收聽' : '';
    const pf = platform(listen.apple, '🍎', 'Apple Podcasts' + sub, 'apple') + platform(listen.spotify, '🟢', 'Spotify' + sub, 'spotify');
    // 免費的集數：卡片裡直接放 Apple Podcasts 的播放器（音檔從 Firstory 播，算進 Firstory 的下載數）
    const embedUrl = e.state === 'public' ? appleEmbed(listen.apple) : null;
    podcastUrl = embedUrl;
    podcastTitle = e.title;
    podcastArtwork = episodeArtwork(e);
    artworkSources = episodeArtworkSources(e);
    const embed = embedUrl ? '<div class="embed" data-podcast-host></div>' : '';
    const cap = e.state === 'subscriber'
      ? '👑 這一集是訂閱收聽：在 Apple Podcasts 或 Spotify 訂閱「科學好好聽」，就能聽完整集，還能解鎖所有訂閱集數'
      : embedUrl ? '▶ 免費聽！直接按播放，或到 App 按「追蹤」，新的一集就會自己出現' : '▶ 免費聽：到 Apple Podcasts 或 Spotify 收聽';
    // 吸引訂閱：訂閱集數大大寫「第一個月免費」；免費集數下面小小提醒還有多少訂閱集數
    const gift = e.state === 'subscriber'
      ? `<span class="pf-gift">${FREE_MONTH}，先聽聽看再決定！</span>`
      : `<span class="pf-more">👑 還有 ${subCount} 集訂閱收聽的故事：在 App 訂閱「科學好好聽」，${FREE_MONTH.replace('🎁 訂閱', '')}</span>`;
    const platforms = pf ? `<div class="platforms" aria-label="收聽這一集"><span class="pf-cap${e.state === 'subscriber' ? ' sub' : ''}">${cap}</span>${e.state === 'subscriber' ? gift : ''}${pf}${e.state === 'subscriber' ? '' : gift}</div>` : '';
    // 新版的實驗遊戲用橘色大按鈕；還沒重做的舊實驗維持原本的樣子
    const labs = e.labs.map((lab) => `<button class="btn ${lab.game ? 'game' : 'alt'}" type="button" data-lab="${esc(lab.url)}" data-lab-title="${esc(lab.title)}" data-code="${esc(code)}">${lab.game ? '🎮' : '🧪'} ${esc(lab.title)}${lab.vip ? ' <span class="vip-lock">🔒 訂閱者專屬</span>' : ''}</button>`).join('');
    const hasGame = e.labs.some((lab) => lab.game);
    const takeaways = content?.takeaways?.length
      ? `<h3>重點句</h3><ol class="takeaways" id="takeaways">${content.takeaways.map((t) =>
        `<li>${esc(t.emoji)} ${esc(t.text)}</li>`).join('')}</ol>` : '';
    const card = content?.card
      ? `<div class="card"><h3>🃏 ${esc(content.card.name)}</h3><p>${esc(content.card.description)}</p><ul>${content.card.knowledge.map((k) => `<li>${esc(k)}</li>`).join('')}</ul></div>` : '';
    const question = content?.question
      ? `<div class="question"><strong>科學隊長問你：</strong>${esc(content.question.text)}</div>` : '';
    // 動畫：有 YouTube 動畫的集數先放縮圖，點了才載入播放器（不點就不連 YouTube）
    const videos = (e.videos || []).map((v) => `<button type="button" class="video-thumb" data-video="${esc(v.id)}" data-code="${esc(code)}" aria-label="播放動畫：${esc(v.title)}">
        <img src="${esc(v.thumb || `https://i.ytimg.com/vi/${v.id}/mqdefault.jpg`)}" alt="" width="640" height="360" loading="lazy" decoding="async">
        <span class="video-play" aria-hidden="true">▶</span></button>`).join('');
    const anim = videos ? `<section class="anim-box" aria-label="這一集的動畫"><p class="anim-cap">🎬 這一集有動畫！點一下就能看</p>${videos}</section>` : '';
    talk = shortIntro(e, content);
    currentCode = code;
    const captain = lines.cast.captain;
    const avatar = canSpeak() ? `<button type="button" class="captain-play" data-talk aria-label="播放科學隊長介紹" aria-pressed="false">
      <img src="${esc(captain.avatar)}" alt=""><span class="captain-play-icon" aria-hidden="true">▶</span></button>`
      : `<img class="captain-still" src="${esc(captain.avatar)}" alt="科學隊長">`;
    const intro = `<div class="captain-intro">${avatar}<div><p class="captain-intro-label">科學隊長的小介紹</p><p class="captain-intro-text">${esc(talk)}</p>
      <p class="captain-intro-status" data-intro-status role="status">點隊長圖像，聽她說故事</p></div></div>`;

    $('#channel').innerHTML = `<div class="inner">
      <button class="close" type="button" data-close aria-label="關閉">✕</button>
      <section class="episode-player${embedUrl ? ' has-podcast' : ''}" aria-labelledby="ch-title">
      <header class="episode-profile">
        <img class="episode-cover" data-episode-artwork src="${esc(episodeArtwork(e))}" alt="${esc(e.title)}的單集封面" width="120" height="120" decoding="async">
        <div class="episode-profile-copy"><p class="episode-show">${e.show === 'curiosity' ? '🚀 好奇號・宇宙大冒險' : '科學好好聽'} · 單集預覽</p>
          <h2 id="ch-title">${esc(e.title)}</h2>
          <p class="episode-meta">${esc(episodeMeta(e))}</p>
          <p class="hint">${iconMarkup(iconFor(e))} ${esc(code)} 台 ${stateBadge(e)} ${stampMarks(code)}</p>
          <p class="share-line">${favButton(code)}<button type="button" class="btn share" data-share="${SITE}ep/${esc(code)}/" data-share-title="${esc(e.title)}｜科學好好聽">🔗 分享這一集</button></p>
        </div>
      </header>
      ${embed}</section>
      ${anim}${intro}${platforms}${labs ? (hasGame ? `<div class="actions games" aria-label="實驗遊戲"><span class="game-cap">🎮 聽完來玩實驗遊戲</span>${labs}</div>` : `<div class="actions">${labs}</div>`) : ''}${takeaways}${card}${question}</div>`;
    watchArtwork($('#channel'));
    if (!$('#channel').open) $('#channel').showModal();
    mountPodcast(); // 故事卡保持安靜；介紹只由孩子點隊長圖像播放。
    const params = new URLSearchParams(location.search);
    params.set('ch', code);
    history.replaceState(null, '', `?${params}`);
  }

  // Apple Podcasts 單集網址 → 內嵌播放器網址（同一條路徑，換成 embed 的主機）
  function appleEmbed(url) {
    try {
      const u = new URL(url);
      if (u.hostname !== 'podcasts.apple.com' || !u.searchParams.get('i')) return null;
      u.hostname = 'embed.podcasts.apple.com';
      u.searchParams.set('theme', 'light');
      return u.toString();
    } catch { return null; }
  }
  // 按了內嵌播放器（焦點跑進 iframe）：停下科學隊長的朗讀、蓋耳朵章
  window.addEventListener('blur', () => {
    setTimeout(() => {
      const f = document.activeElement;
      if (f?.tagName === 'IFRAME' && f.closest('#channel .embed') && $('#channel').open) {
        stopTalk();
        if (currentCode) addStamp('ear', currentCode);
      }
    }, 0);
  });

  // ---------- 隊長圖像播放器：手動播放／暫停／繼續，和 Podcast 互斥 ----------
  let talk = '', currentCode = null, podcastUrl = null, podcastTitle = '', podcastArtwork = '', artworkSources = [];
  // 快取圖片失敗時先試原始單集封面，最後才退回節目封面；每個來源只試一次。
  function watchArtwork(root) {
    const sources = [...artworkSources];
    root.querySelectorAll('[data-episode-artwork]').forEach((img) => {
      let index = 0;
      img.onerror = () => {
        const next = sources[++index];
        if (!next) { img.onerror = null; return; }
        if (next === 'assets/logo-square.jpg') img.alt = '科學好好聽節目封面';
        img.src = next;
      };
    });
  }
  let introState = 'idle', introFinished = false, introFailed = false, introRun = 0;
  function renderIntro() {
    const button = $('#channel [data-talk]'), status = $('#channel [data-intro-status]');
    if (!button) return;
    const playing = introState === 'playing';
    button.dataset.state = introState;
    button.disabled = introState === 'loading';
    button.setAttribute('aria-pressed', String(playing));
    button.setAttribute('aria-label', playing ? '暫停科學隊長介紹' : introState === 'paused' ? '繼續科學隊長介紹' : '播放科學隊長介紹');
    button.querySelector('.captain-play-icon').textContent = playing ? 'Ⅱ' : introState === 'loading' ? '…' : '▶';
    if (status) status.textContent = playing ? '隊長介紹中・點圖像暫停' : introState === 'paused' ? '已暫停・點圖像繼續'
      : introState === 'loading' ? '準備播放…' : introFailed ? '這次沒有播出聲音，請再點隊長試一次' : introFinished ? '介紹完了・再點一次重聽' : '點隊長圖像，聽她說故事';
  }
  function mountPodcast() {
    const host = $('#channel [data-podcast-host]');
    if (!host || !podcastUrl || host.querySelector('iframe')) return;
    host.innerHTML = `<iframe title="用 Apple Podcasts 收聽：${esc(podcastTitle)}" src="${esc(podcastUrl)}" height="175" loading="lazy"
      allow="autoplay *; encrypted-media *; fullscreen *; clipboard-write"
      sandbox="allow-forms allow-popups allow-same-origin allow-scripts allow-storage-access-by-user-activation allow-top-navigation-by-user-activation"></iframe>`;
  }
  function unmountPodcast() {
    const host = $('#channel [data-podcast-host]');
    if (!host) return;
    host.innerHTML = `<button type="button" class="podcast-return" data-podcast><img class="podcast-return-cover" data-episode-artwork src="${esc(podcastArtwork)}" alt="" width="72" height="72"><span aria-hidden="true">▶</span><span>聽完整 Podcast<small>播放完整故事</small></span></button>`;
    watchArtwork(host);
  }
  function playTalk() {
    unmountPodcast(); // 移除跨網域播放器，確實結束另一個聲音，不猜測它是否在播放。
    const mine = ++introRun;
    introFinished = false; introFailed = false;
    speakLines([{ text: talk }], {
      onState: (state) => { if (mine === introRun) { introState = state; renderIntro(); } },
      onDone: (finished) => { if (mine === introRun) { introState = 'idle'; introFinished = finished; introFailed = !finished; renderIntro(); } },
    });
  }
  function stopTalk() {
    introRun++;
    stopSpeaking();
    introState = 'idle'; introFinished = false; introFailed = false;
    renderIntro();
  }
  function toggleTalk() {
    if (introState === 'playing') pauseSpeaking();
    else if (introState === 'paused') resumeSpeaking();
    else playTalk();
  }

  // ---------- 分享 ----------
  // 手機打開系統分享選單（LINE、Facebook……）；電腦複製網址，按鈕上直接顯示「已複製」（對話框蓋在最上層，一般的提示框會被擋住）
  // 點動畫縮圖：換成 YouTube 播放器（youtube-nocookie，不看就不設 cookie），停下隊長的介紹、蓋耳朵章
  function playVideo(btn) {
    const id = btn.dataset.video;
    if (!/^[\w-]{11}$/.test(id)) return;
    stopTalk();
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1&modestbranding=1`;
    f.title = btn.getAttribute('aria-label') || '動畫';
    f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    f.allowFullscreen = true;
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.className = 'video-frame';
    btn.replaceWith(f);
    addStamp('ear', btn.dataset.code);
  }
  function shareLink(btn) {
    const url = btn.dataset.share, title = btn.dataset.shareTitle || document.title;
    if (!url) return;
    const label = btn.dataset.label || (btn.dataset.label = btn.innerHTML);
    const done = () => { btn.innerHTML = '✅<span class="t">&nbsp;連結已複製</span>'; setTimeout(() => { btn.innerHTML = label; }, 2600); };
    const copy = () => (navigator.clipboard ? navigator.clipboard.writeText(url).then(done, () => prompt('複製這個連結：', url)) : prompt('複製這個連結：', url));
    if (navigator.share) navigator.share({ title, text: title, url }).catch((err) => { if (!err || err.name !== 'AbortError') copy(); });
    else copy();
  }

  // ---------- 實驗遊戲 ----------
  function openLab(url, title, code) {
    stopTalk();
    unmountPodcast();
    $('#lab-title').textContent = title;
    $('#lab-frame').src = url;
    // 框架裡看不到網址：上方給「分享」和「新分頁打開」
    $('#lab-share').dataset.share = url;
    $('#lab-share').dataset.shareTitle = `${title}｜科學好好聽實驗遊戲`;
    $('#lab-open').href = url;
    $('#lab').dataset.code = code;
    $('#lab').showModal();
    clearTimeout(labTimer);
    labTimer = setTimeout(() => addStamp('hand', code), LAB_STAMP_SECONDS * 1000);
  }
  function closeLab() {
    clearTimeout(labTimer);
    $('#lab-frame').src = 'about:blank';
    $('#lab').close();
  }

  // ---------- 我的最愛 ----------
  function favButton(code) {
    const on = isFavorite(code);
    return `<button type="button" class="btn fav${on ? ' on' : ''}" data-fav="${esc(code)}" aria-pressed="${on}">${on ? '❤️ 已收藏' : '♡ 收藏'}</button>`;
  }
  function paintFavButtons(code, on) {
    document.querySelectorAll(`[data-fav="${CSS.escape(code)}"]`).forEach((b) => {
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', String(on));
      b.textContent = on ? '❤️ 已收藏' : '♡ 收藏';
    });
  }
  function paintFavCount() {
    const n = loadFavorites().filter((c) => byCode.has(c)).length;
    const badge = $('#fav-count');
    if (badge) { badge.textContent = n; badge.hidden = !n; }
    $('#fav-btn')?.setAttribute('aria-label', n ? `我的最愛，收藏了 ${n} 集` : '我的最愛');
  }
  function openFavorites() {
    const favs = loadFavorites().filter((c) => byCode.has(c));
    const row = (code) => {
      const e = byCode.get(code);
      return `<li class="fav-row"><button type="button" class="jl" data-open-ch="${esc(code)}">${iconMarkup(iconFor(e))} ${esc(code)} 台｜${esc(e.title)}</button>
        ${stateBadge(e)}<button type="button" class="fav-x" data-unfav="${esc(code)}" aria-label="把「${esc(e.title)}」移出我的最愛">✕</button></li>`;
    };
    $('#journal').innerHTML = `<div class="inner">
      <button class="close" type="button" data-close aria-label="關閉">✕</button>
      <h2 id="journal-title">❤️ 我的最愛</h2>
      ${favs.length
        ? `<p>收藏了 ${favs.length} 集，點一下就能再聽一次。</p><ul class="fav-list">${favs.map(row).join('')}</ul>`
        : '<p class="hint">還沒有收藏。打開一集故事，按「♡ 收藏」，喜歡的故事就會住進這裡！</p>'}
      <p class="hint fav-note">收藏存在這台裝置的瀏覽器裡；換手機、換瀏覽器或清除網站資料就看不到了。</p></div>`;
    if (!$('#journal').open) $('#journal').showModal();
  }
  document.addEventListener(FAVORITES_EVENT, (ev) => { paintFavButtons(ev.detail.code, ev.detail.on); paintFavCount(); });
  // 另一個分頁（例如單集頁）改了收藏：這裡的按鈕和數字跟著更新
  window.addEventListener('storage', (ev) => {
    if (ev.key !== FAVORITES_KEY) return;
    const favs = new Set(loadFavorites());
    document.querySelectorAll('[data-fav]').forEach((b) => paintFavButtons(b.dataset.fav, favs.has(b.dataset.fav)));
    paintFavCount();
  });
  $('#fav-btn')?.addEventListener('click', openFavorites);
  paintFavCount();

  // ---------- 航行日誌 ----------
  function openJournal() {
    const st = getStamps();
    const line = (code) => { const e = byCode.get(code); return e ? `<li><button type="button" class="jl" data-open-ch="${esc(code)}">${iconMarkup(iconFor(e))} ${esc(code)} 台｜${esc(e.title)}</button></li>` : ''; };
    $('#journal').innerHTML = `<div class="inner">
      <button class="close" type="button" data-close aria-label="關閉">✕</button>
      <h2 id="journal-title">📔 航行日誌</h2>
      <p>👂 耳朵章 ${st.ear.length} 枚 · ✋ 小手章 ${st.hand.length} 枚 · 🏅 任務勳章 ${st.missions.length} 枚 · 🧠 猜對 ${st.guess} 題 · 🔭 拜訪過 ${st.seen.length} 台</p>
      <p><button type="button" class="btn fav" data-open-favs>❤️ 我的最愛 ${loadFavorites().filter((c) => byCode.has(c)).length} 集</button></p>
      <h3>去聽過的故事</h3><ul>${st.ear.map(line).join('') || '<li class="hint">還沒有，找一個發光的東西聽聽看！</li>'}</ul>
      <h3>玩過的實驗遊戲和實驗</h3><ul>${st.hand.map(line).join('') || '<li class="hint">還沒有</li>'}</ul>
      <button class="btn alt" type="button" id="clear-stamps">清除航行日誌</button></div>`;
    $('#journal').showModal();
  }

  // ---------- 事件 ----------
  document.addEventListener('click', (ev) => {
    const t = ev.target;
    const lab = t.closest('[data-lab]');
    if (lab) { openLab(lab.dataset.lab, lab.dataset.labTitle, lab.dataset.code); return; }
    const video = t.closest('[data-video]');
    if (video) { playVideo(video); return; }
    const shareBtn = t.closest('[data-share]');
    if (shareBtn) { shareLink(shareBtn); return; }
    const favBtn = t.closest('[data-fav]');
    if (favBtn) {
      const { on, saved } = toggleFavorite(favBtn.dataset.fav);
      if (on) { favBtn.classList.remove('pop'); void favBtn.offsetWidth; favBtn.classList.add('pop'); }
      if (!saved) favBtn.textContent = '⚠️ 這個瀏覽器不能存收藏';
      return;
    }
    const unfav = t.closest('[data-unfav]');
    if (unfav) { removeFavorite(unfav.dataset.unfav); openFavorites(); return; }
    if (t.closest('[data-open-favs]')) { openFavorites(); return; }
    if (t.closest('[data-close]')) { t.closest('dialog').close(); return; }
    if (t.closest('[data-podcast]')) { stopTalk(); mountPodcast(); return; }
    const talkBtn = t.closest('[data-talk]');
    if (talkBtn) { toggleTalk(); return; }
    const ear = t.closest('[data-ear]'); // 點了 Apple／Spotify 去聽：蓋耳朵章（連結本身照常打開）
    if (ear) { stopTalk(); unmountPodcast(); addStamp('ear', ear.dataset.ear); }
    const again = t.closest('[data-open-ch]'); // 航行日誌：點一台再打開它
    if (again) { $('#journal').close(); openChannel(again.dataset.openCh); return; }
    if (t.id === 'clear-stamps' && confirm('要清除全部的星章和紀錄嗎？清除後就找不回來了。')) { onClear(); $('#journal').close(); }
  });
  $('#channel').addEventListener('close', () => {
    if ($('#channel').open) return;
    stopTalk();
    $('#channel .embed')?.remove(); // 關掉卡片：播放器一起拿掉，聲音才會停
    $('#channel .anim-box')?.remove();
    window.kidsciTrack?.closeEpisode();
    const params = new URLSearchParams(location.search);
    params.delete('ch');
    history.replaceState(null, '', params.toString() ? `?${params}` : location.pathname);
  });
  $('#lab-close').addEventListener('click', closeLab);
  $('#lab').addEventListener('cancel', closeLab);
  window.addEventListener('message', (ev) => {
    // lab 頁面加上 kidsci-bridge.js 後，第一次有意義的操作會送 {type: 'kidsci-lab-done'}。
    if (ev.origin === LAB_ORIGIN && ev.data?.type === 'kidsci-lab-done' && $('#lab').open) addStamp('hand', $('#lab').dataset.code);
  });

  return { openChannel, openJournal, openFavorites, stampMarks, openLab };
}
