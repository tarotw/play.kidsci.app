// Google Analytics（GA4，資源 kidsci-play）：宇宙島和單集頁、島頁共用。
// 看得到孩子從哪裡來、去了哪座島、打開哪一集、有沒有按下收聽、玩實驗遊戲。
//
// - 3D 宇宙島是同一個網址，換島、打開故事卡時送「虛擬網頁」：/isle/島/、/ep/代碼/（和靜態頁同一個路徑，報表裡一起看）。
//   content_group 分得出是在 3D 裡（app）還是靜態頁（ep_page／isle_page）。
// - GA 後台要關掉「依據瀏覽器記錄事件變更網頁」（加強型評估），不然網址參數每變一次就多算一次瀏覽。
// - 網頁標題前面的通知數字「(3) 」拿掉，報表才不會把同一頁拆成好幾列。
// - 事件與參數的說明在 README.md 的「Google Analytics」。只記操作，不記任何個人資料。
(function () {
  var ID = 'G-TCSFN9XXEL';
  var PIXEL_ID = '1913391600020209';
  var LAB = 'https://lab.kidsci.app';
  window.dataLayer = window.dataLayer || [];
  function gtag() { window.dataLayer.push(arguments); }
  window.gtag = window.gtag || gtag;

  // Meta Pixel（科學好好聽 網站 Pixel，不收個資，只送匿名收聽／實驗轉換事件；排除本機與 CI 測試）
  var isLocalHost = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  if (!isLocalHost) {
    (function (f, b, e, v, n, t, s) {
      if (f.fbq) return;
      n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n;
      n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
      t = b.createElement(e); t.async = true; t.src = v;
      s = b.getElementsByTagName(e)[0];
      if (s && s.parentNode) s.parentNode.insertBefore(t, s); else b.head.appendChild(t);
    })(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    try {
      window.fbq('init', PIXEL_ID);
      window.fbq('track', 'PageView');
    } catch (e) {}
  }

  var fbListenSent = {};
  function fbSend(name, p) {
    if (typeof window.fbq !== 'function') return;
    try {
      if (name === 'listen_click' || name === 'podcast_embed_play' || name === 'podcast_embed_open') {
        var epKey = (p.episode_code || state.ep || location.pathname) + ':' + (name === 'listen_click' ? (p.platform || 'link') : 'embed');
        if (fbListenSent[epKey]) return;
        fbListenSent[epKey] = 1;
        window.fbq('trackCustom', 'ListenPlay', {
          source_event: name,
          platform: p.platform || 'apple_embed',
          episode_code: p.episode_code || state.ep || '',
          placement: p.placement || '',
        });
      } else if (name === 'lab_open') {
        window.fbq('trackCustom', 'LabOpen', {
          lab_slug: p.lab_slug || '',
          episode_code: p.episode_code || state.ep || '',
          placement: p.placement || '',
        });
      } else if (name === 'episode_open') {
        window.fbq('track', 'ViewContent', {
          content_type: 'podcast_episode',
          content_ids: p.episode_code ? [p.episode_code] : [],
          content_category: p.isle_id || '',
        });
      }
    } catch (e) {}
  }

  var path = location.pathname;
  var group = /^\/ep\//.test(path) ? 'ep_page' : /^\/isle\//.test(path) ? 'isle_page'
    : /\.html$/.test(path) ? path.replace(/^\/|\.html$/g, '') : 'app';
  var staticCode = (path.match(/^\/ep\/([\w-]+)\/?$/) || [])[1] || '';
  var started = Date.now();
  var state = { isle: '', ep: staticCode, page: '' };

  function title(t) { return String(t || document.title).replace(/^\(\d+\)\s*/, ''); }
  function send(name, params) {
    var p = { content_group: group };
    if (state.ep) p.episode_code = state.ep;
    if (state.isle) p.isle_id = state.isle;
    for (var k in params) if (params[k] !== undefined && params[k] !== '') p[k] = params[k];
    gtag('event', name, p);
    fbSend(name, p);
  }

  gtag('js', new Date());
  // 第一次瀏覽自己送：網址保留 utm／fbclid，來源才算得對
  gtag('config', ID, { send_page_view: false, page_title: title(), content_group: group });
  gtag('event', 'page_view', { page_title: title(), page_location: location.href, content_group: group });
  if (group === 'ep_page' && staticCode) {
    fbSend('episode_open', { episode_code: staticCode });
  }

  /** 3D 裡的虛擬網頁；同一頁連續送只算一次 */
  function page(p, t, extra) {
    if (p === state.page) return;
    state.page = p;
    var loc = location.origin + p;
    gtag('set', { page_location: loc, page_title: title(t), content_group: group });
    send('page_view', Object.assign({ page_location: loc, page_title: title(t) }, extra || {}));
  }

  var api = {
    event: send,
    /** 到了一座島（null＝看全部的島） */
    isle: function (def) {
      if (!def) { state.isle = ''; page('/map/', '全部的島｜科學好好聽-宇宙島'); return; }
      state.isle = def.id; state.ep = '';
      page('/isle/' + def.id + '/', def.name + '｜科學好好聽-宇宙島');
    },
    /** 打開一集的故事卡 */
    episode: function (e, via) {
      state.ep = e.code;
      var extra = { access: e.state === 'public' ? 'free' : e.state === 'subscriber' ? 'vip' : e.state, show: e.show || 'main', placement: via };
      page('/ep/' + e.code + '/', e.title + '｜科學好好聽-宇宙島', extra);
      send('episode_open', extra);
    },
    /** 關掉故事卡：回到島上 */
    closeEpisode: function () {
      state.ep = '';
      if (state.isle) { var p = '/isle/' + state.isle + '/'; state.page = p; gtag('set', { page_location: location.origin + p }); }
    },
    ready: function (extra) { send('app_ready', Object.assign({ load_ms: Date.now() - started }, extra || {})); },
  };
  window.kidsciTrack = api;

  function platformOf(host) {
    if (/podcasts\.apple\.com$/.test(host)) return 'apple';
    if (/spotify\.com$/.test(host)) return 'spotify';
    if (/youtube\.com$|youtu\.be$|youtube-nocookie\.com$/.test(host)) return 'youtube';
    return '';
  }
  function slugOf(url) { try { return new URL(url).pathname.split('/').filter(Boolean)[0] || 'home'; } catch (e) { return ''; } }
  function where(el) {
    return el.closest('#channel') ? 'story_card' : el.closest('#news') ? 'notification' : el.closest('#lab') ? 'lab_dialog'
      : el.closest('footer') ? 'footer' : el.closest('header') ? 'header' : group;
  }

  // 一個監聽器看全部的點擊：網站其他程式不用改，新按鈕只要用一樣的 data- 屬性就會被記到
  document.addEventListener('click', function (ev) {
    var t = ev.target && ev.target.closest ? ev.target : null;
    if (!t) return;
    var el;
    if ((el = t.closest('[data-lab]'))) {
      send('lab_open', { episode_code: el.dataset.code, lab_slug: slugOf(el.dataset.lab), placement: where(el) });
      return;
    }
    if ((el = t.closest('[data-video]'))) { send('video_play', { episode_code: el.dataset.code, placement: where(el) }); return; }
    if ((el = t.closest('[data-share]'))) {
      send('share', { method: navigator.share ? 'native' : 'copy', content_type: /\/ep\//.test(el.dataset.share) ? 'episode' : /lab\./.test(el.dataset.share) ? 'lab' : 'page', item_id: el.dataset.share, placement: where(el) });
      return;
    }
    if (t.closest('[data-podcast]')) { send('podcast_embed_open', { placement: where(t) }); return; }
    if (t.closest('[data-talk]')) { send('captain_talk', {}); return; }
    if (t.closest('#news-btn')) { send('notification_panel_open', {}); return; }
    if ((el = t.closest('[data-nt],[data-nt-chip]'))) { send('notification_click', { notif_id: el.dataset.nt || el.dataset.ntChip }); return; }
    if ((el = t.closest('[data-fav]')) && group !== 'app') {
      // 單集頁的收藏（3D 裡的收藏聽 kidsci-favorites-change）；點完才知道是收藏還是取消
      setTimeout(function () { send(el.getAttribute('aria-pressed') === 'true' ? 'favorite_add' : 'favorite_remove', { episode_code: el.dataset.fav, placement: where(el) }); }, 0);
      return;
    }
    if (!(el = t.closest('a[href]'))) return;
    var u;
    try { u = new URL(el.href, location.href); } catch (e) { return; }
    var pf = platformOf(u.hostname);
    if (pf) { send('listen_click', { platform: pf, episode_code: el.dataset.ear || state.ep, placement: where(el) }); return; }
    if (u.origin === LAB) { send('lab_open', { lab_slug: slugOf(u.href), placement: where(el), link_type: 'new_tab' }); return; }
    if (u.origin === location.origin && group !== 'app' && (u.pathname === '/' || u.pathname === '/index.html')) {
      send('open_app', { placement: where(el), target: (u.hash || u.search).slice(1) });
    }
  }, true);

  document.addEventListener('kidsci-favorites-change', function (ev) {
    var d = ev.detail || {};
    send(d.on ? 'favorite_add' : 'favorite_remove', { episode_code: d.code });
  });

  // 內嵌的 Apple Podcasts 播放器：在別的網域裡，按播放看不到；點進播放器時整個視窗會失去焦點，就當作「按了播放」
  var embedSent = {};
  window.addEventListener('blur', function () {
    setTimeout(function () {
      var f = document.activeElement;
      if (!f || f.tagName !== 'IFRAME') return;
      var src = f.src || '';
      var kind = /podcasts\.apple\.com/.test(src) ? 'podcast_embed_play' : /youtube/.test(src) ? 'video_interact' : /lab\.kidsci\.app/.test(src) ? 'lab_interact' : '';
      if (!kind) return;
      var key = kind + ':' + (state.ep || src);
      if (embedSent[key]) return;
      embedSent[key] = 1;
      send(kind, { placement: where(f) });
    }, 0);
  });

  // 實驗遊戲（kidsci-bridge.js）第一次有意義的操作
  window.addEventListener('message', function (ev) {
    if (ev.origin === LAB && ev.data && ev.data.type === 'kidsci-lab-done') send('lab_engaged', {});
  });
})();
