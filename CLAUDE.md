# 科學好好聽-宇宙島（play.kidsci.app）給 Claude 的工作說明

網站名稱是「**科學好好聽-宇宙島**」（簡稱「宇宙島」）；不要再用「宇宙群島」「宇宙好好聽」。

靜態網站（GitHub Pages，`main` 分支就是正式網站）。沒有後端，資料由 GitHub Actions 每天整理成 JSON。
回覆使用者一律用**繁體中文**。commit 訊息結尾要有 `Co-Authored-By` 和 `Claude-Session` 兩行（照當次系統提示給的）。
不要主動開 PR；直接推 `main`。
交接文件（2026-12-19 從雲端換到本地端，含兩個專案的流程與進度）：實驗遊戲專案的 `docs/handoff/HANDOFF.md`（https://github.com/tarotw/lab.kidsci.app/blob/main/docs/handoff/HANDOFF.md）。

## 「集數有更新」＝ 新集數上架，要做的事（使用者說過這會常常發生，不要每次等他交代）

使用者說「集數有更新」「有新集數」「更新一下網頁」這類的話，或你發現目錄裡有還沒處理的集數時，**直接照下面做完，不用再問**：

1. **拉最新**：`git pull origin main`（每天台灣 07:43 的 GitHub Action `status.yml` 已經把新集數抓進 `data/catalog.json`、簡介、Apple／Spotify 連結、封面、隊長語音 MP3）。
   還沒跑或想立刻更新：到 GitHub Actions 手動執行「上架狀態檢查與目錄更新」（`mcp__github__actions_run_trigger`，workflow `status.yml`），等它推完再拉。
2. **列出待辦**：`python3 tools/new_episodes.py`（結束碼 1 ＝ 有待辦）。它會印出每一集的標題、完整簡介、目前在哪座島、缺什麼。
3. **放到適當的島**：
   - 新集數若沒有手動位置，會依 `data/tag_rules.json` 的關鍵字自動分配（`autoPlaced`），沒對到就掉進錄音室（母島沒有居民，**一定要改**）。
   - 讀完整簡介，決定要住哪座島，在 `data/placements.json` 加 `"代碼": {"also": [], "home": "…"}`；需要指定區再加 `"zone": "…"`。`home`／`zone` 對照 `data/islands.json` 每座島的 `sources`（例如 `era:life` ＝ 恐龍化石島、`l03` 的 `雨林` 區 ＝ 雨林島、`l06` ＝ 月亮島）。
   - 內容和現有哪座島的主題最接近就放哪座；想不到適合的島時，再考慮新增島（先跟使用者說）。
4. **選圖示**（逐集讀完整簡介，**不要用標題關鍵字猜**）：在 `data/episode-icon-review.json` 的 `episodes` 加一筆，欄位和現有的一樣：
   `title`（跟 catalog 完全相同）、`icon`、`subject`、`meaning`、`reason`、`source`（`https://podcasts.apple.com/tw/podcast/id1812447277?i=單集編號`，編號取自 catalog 的 Apple 連結）、`evidence`（官方簡介原文）、`siteIntro`（跟 catalog 的 `intro` 完全相同）、`corroboratedByRSS`（公開 RSS 的簡介是否一樣）。
   圖示是**那一集真正的主角**：有 `topic-art.js` 的向量圖（如 `animal:hornbill`）就用，沒有就用單一個表情符號（可參考同類的舊集數，例如蛇用 🐍）；比喻、人名、地名不算主角。檔案用 `ensure_ascii=False, indent=2`，保持原本格式，新的放在對應位置。
   然後跑 `node tools/build_episode_icons.mjs` 產生 `data/episode-icons.js`。
5. **重建並檢查**（順序和 GitHub Action 一樣）：
   `python3 tools/build_catalog.py && python3 tools/cache_episode_artwork.py && python3 tools/build_seo.py`
   `python3 tools/new_episodes.py`（要顯示「都處理好了」）、`node --test tests/*.test.mjs`、`python3 -m unittest discover -s tests -p 'test_*.py'`。
   瀏覽器測試（`tests/*.browser.cjs`，要 playwright，這個環境連不到 Apple 的內嵌播放器，`episode-cards` 會因此逾時，屬環境限制）：至少用本機網站打開新集數的 `?ch=代碼`，確認出現在對的島、有隊長介紹、Apple／Spotify 按鈕。
6. **提交並推 `main`**（`git pull --rebase origin main` 之後再推，因為 Action 也會推）。commit 訊息寫清楚哪幾集、放哪座島、用什麼圖示。
   推完要看 GitHub Actions **所有**流程（「功能回歸檢查」`functional.yml` 和「上架狀態檢查與目錄更新」`status.yml`）最新一次的 conclusion（`mcp__github__actions_list` 不指定 workflow），失敗就讀 log 修好，不要讓使用者收到失敗通知才發現。
   改到 `tools/**` 或 `data/placements.json` 等檔案時，推送本身就會觸發 `status.yml`，不要再手動觸發一次。
7. **回報**（繁體中文，簡短）：幾集新增、各放在哪座島、選了什麼圖示和理由、有沒有資料問題要使用者處理（例如 Firstory 上簡介重複）。

### 第二個頻道「科學好好聽：好奇號・宇宙大冒險」
- Apple `id6829081115`（舊編號 id6829127315 也會查來補）、Spotify 節目 `2DX3Emz7cUofgW5kjZN5mc`。每日流程的 `tools/curiosity_feed.py` 抓進 `data/curiosity.json`，`build_catalog.py` 併進目錄（`show: "curiosity"`），卡片和單集頁會標「🚀 好奇號」，按鈕連到好奇號自己的 Apple／Spotify 單集。
- 代碼＝系列字首＋第幾集：太陽系系列 `hs1`…、恐龍探險系列 `hd1`…。同系列的新集數依 `build_catalog.py` 的 `SERIES_HOME` 自動住進該系列的島（恐龍探險 → 恐龍化石島；太陽系先照關鍵字，對不到就住行星島），不會掉進母島。**出現新系列**時代碼會是暫時的 `hx…`：在 `CURIOSITY_SERIES` 加字首、在 `SERIES_HOME` 加這個系列的島，再照上面的流程選圖示。
- 放島和選圖示跟主頻道一樣（`placements.json`、`episode-icon-review.json`），只是 `source` 用 `https://podcasts.apple.com/tw/podcast/id6829081115?i=單集編號`。Apple 還沒上架的集數（`new_episodes.py` 說「沒有 Apple 連結」）先用 Spotify 單集網址當 `source`，等 Apple 出現後再換成 Apple 的。

### 動畫島（YouTube 動畫，使用者 2026-12-04 要求）
- 🎬 動畫島（`islands.json` 的 `anim`，`videos: true`，群組「動畫群島」）住的是有 YouTube 動畫的集數，是分身（原本的島照樣有牠，跟母島的最新推薦一樣）。卡片上方有「🎬 這一集有動畫」縮圖，點了才載入 youtube-nocookie 播放器；單集頁 `ep/代碼/` 有動畫和 VideoObject 結構化資料；3D 島的大螢幕輪播動畫縮圖（`isleprops.js` 的 `cinema`）。
- **使用者給新的播放清單**：在 `data/animation_playlists.json` 的 `playlists` 加 `{"id": 播放清單編號, "name": …, "prefix": 集數代碼字首}`（恐龍探險 `hd`、太陽系 `hs`，主頻道的就不寫 prefix、改用 `manual`）。標題要有「EP.N」才對得到；對不到的在 `manual` 寫 `"影片編號": "集數代碼"`。然後 `python3 tools/animations_feed.py && python3 tools/build_catalog.py && python3 tools/cache_episode_artwork.py && python3 tools/build_seo.py`，`new_episodes.py` 會列出對不到集數的動畫。
- 同一個播放清單之後上傳的新動畫，每天的 `status.yml` 會自動抓進來（YouTube 播放清單 RSS 只給最新 15 支，超過時舊的會沿用上次的資料）。
- 這個環境要能連 `www.youtube.com`、`i.ytimg.com`（已加進雲端環境的允許清單）；隊長語音要 `speech.platform.bing.com`。

### 🔔 通知中心＋宇宙島新鮮事（使用者 2026-12-04 要求：像 Facebook 右上角的通知，以黏住使用者為最大考量）
- `news.js`：右上角 🔔 鈴鐺（紅色數字＝沒看過的通知，分頁標題也會變成「(N) 科學好好聽…」，有新通知時鈴鐺會搖）。點開是通知面板（手機是底部抽屜、大螢幕是從鈴鐺往下掉的面板）：「新的／較早」、全部／未讀、✓ 全部標為已讀、每則 ✕ 可以按掉、多個同一天的新遊戲／動畫合成一則並附快捷按鈕。
- 記憶存在瀏覽器 localStorage `kidsci-universe-notify-v1`（看過、點過、按掉、來訪日期），跟走過的島一樣；第一次來只亮最新幾則（一週內、最多 5 則），不會一打開就是幾十則。
- 通知來源 `data/notifications.json`（`tools/build_notifications.py`，每日 `status.yml` 在快取封面之後自動產生，最近 60 天、最多 80 則）：新集數（ep）、新動畫（video）、新的實驗遊戲（game，日期記在 `data/firstseen.json`，新遊戲第一次出現時自動寫入）、新的島（isle，第一個居民搬進來那天；`news.json` 已經有要去這座島的新功能時不重複）、新功能（news）。
- 瀏覽器自己加的：👋 歡迎（前 30 天）、⭐ 今天的明星居民（每天換一位免費集數）、🔥 連續來訪 N 天。通知會依使用者個人化：「❤️ 你收藏的故事有動畫了」「🐣 你去過的○○島搬來新居民」。
- **新功能上線**（新的島、新的玩法…）就在 `data/news.json` 的 `items` **最前面**加一筆（`id` 不能重複、`date`、`title`、`say` 是隊長說的一句短話、`go` 是按鈕要去哪 `{isle}`/`{game:true}`/`{url}`、`label`）。新集數、新動畫、新遊戲、新的島都是自動的，不用寫。
- 母島導覽的**第一頁**「🆕 宇宙島新鮮事」（科學隊長一開始就說）：第一次來說兩則新功能；有新上架就「歡迎回來！多了 N 個新居民」＋最新一則；都看過了就說最新一則＋今天的明星居民；最後一個按鈕是「🔔 看通知（N）」。
- 主推的島可以在 `islands.json` 加 `"promo": "🆕 新的島"`（火箭站的紅色緞帶），並把它的群島排到 `groups` 最前面（動畫島現在就是這樣）。

### K 系列「好奇課堂」（2026-12-27 起每週日一集，共 72 集）
- 上架標題是〈好奇課堂 K305｜水蜘蛛搬家了！…〉；`tools/status_check.py` 的 `CODE_PATTERNS` 會把 K305、K.305、EP.K305 都對到代碼 `k305`（Drive 資料夾 listensci/k305），網站標題會去掉「好奇課堂 K305｜」。
- 放島和選圖示跟一般集數一樣，**照每一集的主題**放（例如 k305 水蜘蛛 → 淡水濕地島 `l03` 的「淡水與濕地」）；還沒有「好奇課堂」專屬的島，要不要開由使用者決定，不要自己開。
- 每日排程的 `feed_check.py` 看到標題有「好奇課堂」卻解析不出代碼時會算「缺」並通知，不會當成公告跳過。

### 平台標題貼錯（data/title_fixes.json）
- Firstory 上某集標題貼錯（例如 2026-12-26 hd15 誤貼成 hd14 的標題）時，在 `data/title_fixes.json` 加一筆 `{code, wrong, title}`：平台標題仍等於 wrong 才顯示 title。正確標題取自 Drive `listensci/<集>/metadata.md`。
- 平台改好之後，代碼不變，所以還是同一集，網站自動改用平台的新標題，不會蓋回舊的。build_catalog 會印「這一筆可以刪掉」，看到就刪掉那一筆。新標題跟 episode-icon-review.json 對不上時，只更新那一集的 title，不算新集數。
- 好奇號三個平台（RSS、Apple、Spotify）是用代碼對起來的，不用標題，所以標題改了 Apple 連結照樣接得上。Apple 還沒上架的集數由每日排程 feed_check 列出來，滿 7 天還沒有的，每集報 gx10-orchestrator 一次。

### 判斷規則（已經定案，不用再問）
- **免費或 VIP 以 Apple Podcasts 為準**（`build_catalog.py` 自動處理）；網站只放 Apple 或 Firstory 公開 RSS 上找得到的集數，預告片和找不到的都不放。
- **沒有任何集數的島不會出現**，第一集上架就會自動出現（火山島在 EP.122 上架時第一次出現；目前每座有 sources 的島都有集數，只有冰雪島沒有 sources）。
- 介紹、對話、隊長語音、封面、Apple 內嵌播放器（免費集數才有）、Spotify／Apple 按鈕、單集靜態頁 `ep/代碼/` 和 `sitemap.xml`（`build_seo.py` 產生），**全部都是資料自動帶出**，新集數不用另外做。
- **好好聽島（母島）上的居民是「最新 20 集」推薦**（`islands.js` 的 `LATEST_PICKS`，兩個頻道一起依上架日期排），是分身，原本的島照樣有牠，自動更新。這跟「掉進母島」不同：`new_episodes.py` 說「目前在：好好聽島」才是真的沒分到島，一定要改。
- 島的 3D 內容（`isleprops.js`）和群島分組（`data/islands.json` 的 `group`）不需要因為新集數而改，除非要新增一座島。

### 資料問題要告訴使用者（不要自己改來源資料）
簡介重複（例如第 90 集複製第 89 集）、標題和簡介物種不同、Apple 和 RSS 的狀態矛盾等，只在 `episode-icon-review.json` 用 `sourceIssue` 記錄，並在回報裡提醒使用者到 Firstory 修。

## 每一頁都要有分享圖（OG Image）——使用者明確要求過，不能漏
- 不管是這個網站還是互動實驗室（`tarotw/lab.kidsci.app`，lab.kidsci.app），**新增或重做任何頁面都要有自己的分享圖**（1200×630，`og:image` 加寬高、`twitter:card=summary_large_image`）；只放小標誌不算。
- 這個網站：首頁用 `assets/og-cover.jpg`（`tools/og/make_og.mjs`），單集頁和島頁由 `build_seo.py` 自動帶封面，新增其他種類的頁面時要自己補。
- 實驗室：`node tools/og/make_og.mjs <資料夾>` 產生 `<資料夾>/og.jpg`，做法和新增實驗的步驟寫在那個專案的 `CLAUDE.md`。
- 實驗室的改版是分批做的，計劃和進度在實驗室專案的 `PLAN.md`（使用者會說「做第 N 批」）。
- 實驗遊戲要**遊戲感強**（範本：筷子夾火箭——直接操作、會輸、關卡由簡到難、科學就是規則）。標準寫在實驗室專案 `CLAUDE.md`「遊戲感要強」。
- 實驗室的新版作品叫「**實驗遊戲**」。`data/labs.json` 裡 `"game": true` 的才顯示成「🎮 實驗遊戲」（頻道卡橘色按鈕、單集頁的遊戲卡、清單上的徽章）；舊實驗維持「🧪 實驗」，重做後再標 game。

## 🔒 訂閱者專屬的實驗遊戲（使用者 2026-12-18 要求）
- 10 個實驗遊戲要密碼才能玩，密碼由科學隊長在那一集（都是 VIP 集數）的節目裡唸出來，每個遊戲各自一組 4 位數。密碼門在實驗室的 `vip.js`，用實驗室的 `tools/vip_lock.py` 加鎖／換密碼／解除（明碼不進 repo，只有使用者知道）。
- 它會在這邊的 `data/labs.json` 標 `"vip": true`，`build_catalog.py` 帶進目錄，故事卡（`channel.js`）和單集頁（`build_pages.py`）的遊戲按鈕顯示「🔒 訂閱者專屬」。改了就重建、推送。

## 搜尋引擎與 AI 搜尋（SEO／GEO，2026-12-02）
- 靜態頁回到 3D 用 `/#ch=代碼`、`/#isle=島`（不要改回 `?ch=`：會變成上百個重複網址）；`index.html` 開頭的小程式把它換回 `?`。
- `build_seo.py` 也會寫 `llms.txt`（島的清單）和 `llms-full.txt`（每一集的標題、介紹、連結），給 AI 搜尋看；`status.yml` 會一起提交。
- JSON-LD：出版者是主站的 Organization（`https://xn--5usa33m461dd8g.app/#organization`）；單集頁用 `subjectOf` 連到實驗遊戲，實驗頁用 `isBasedOn` 指回 `ep/代碼/#episode`。
- IndexNow：根目錄的 `<32 位十六進位>.txt` 是金鑰（不要刪）；使用者推送由 `indexnow.yml`、每日更新由 `status.yml` 最後一步把改到的頁面送給 Bing。

## Google Analytics（GA4 資源 kidsci-play，G-TCSFN9XXEL；2026-12-07）
- 全部在 `analytics.js`（`index.html`、`zoom/mindmap/knob.html` 和 `build_pages.py` 產生的 `ep/`、`isle/` 靜態頁都載入它）。不要再在頁面裡寫 `gtag(config)`。
- 3D 裡換島、打開故事卡送**虛擬網頁** `/isle/島/`、`/ep/代碼/`（`content_group: app`），靜態頁是 `ep_page`／`isle_page`。第一次瀏覽保留 utm／fbclid。標題的通知數字「(N) 」會拿掉。
- GA 後台已關掉加強型評估的「依據瀏覽器記錄事件變更網頁」：網址參數變化（`?isle=`、`?ch=`）不會再自動算一次瀏覽。
- 事件：`episode_open`、`listen_click`（platform: apple/spotify/youtube）、`podcast_embed_open`、`podcast_embed_play`（點進內嵌播放器）、`lab_open`、`lab_engaged`、`lab_interact`、`video_play`、`captain_talk`、`share`、`favorite_add/remove`、`notification_panel_open/click`、`open_app`（靜態頁回 3D）、`app_ready`（load_ms）、`webgl_unsupported`、`app_error`。參數：`episode_code`、`isle_id`、`placement`、`platform`、`access`（free/vip）、`show`、`lab_slug`。
- **`?ch=` 的連結先開故事卡**（2026-12-07）：`islands.js` 在資料載入後、3D（`isles3d.js`）載入前就打開故事卡。手機上 3D 要 10 秒以上，FB 廣告的訪客 75% 不到 10 秒就離開。3D 好了只讓居民跳一下；孩子先關掉卡片就照平常介紹島。不要改回等 3D 好才開，`tests/deep-link.browser.cjs` 會擋。廣告的到達網址用 `?ch=代碼` 或 `/ep/代碼/`。
- **從 FB 來、沒指定集數的連結也開 hd1**（2026-12-08）：網址只有 `fbclid`、沒有 `ch`／`isle`／`lv` 時，`islands.js` 當成 `?ch=hd1`（`FB_DEFAULT_CH`）。原因：坐火箭廣告貼文內文的連結是純 `https://play.kidsci.app`，投放中的廣告貼文 Meta 不讓改。代價：粉專其他貼文放首頁連結，也會先開恐龍第 1 集；要帶到別集就在連結加 `?ch=代碼`。
- **新按鈕沿用現有的 data- 屬性**（`data-lab`、`data-video`、`data-share`、`data-fav`、`data-ear`、`data-podcast`、`data-talk`）就會自動被記錄；連到 Apple／Spotify／YouTube／lab 的一般連結也會。新種類的動作在 `analytics.js` 的點擊監聽加一行，並在 `tests/analytics.browser.cjs` 加檢查。

## 載入速度（2026-12-17，使用者要求）
- `index.html` 的 head 把開場用到的每個程式（`modulepreload`）和 5 個資料檔（`preload as=fetch`）一次列出來，瀏覽器才會同時下載。**新增或拿掉 `import` 的檔案要同步改這份清單**，`tests/preload.test.mjs` 會擋。`importmap` 一定要在這些連結**前面**（放後面的話重新整理會找不到 three，整頁載入失敗）。
- 3D 只先蓋出發的那座島，其他島先放簡單的土墩（`isleprops.js` 的 `stubIsland`），畫面出來後 `isles3d.js` 的 `upgradeRest` 由近到遠一座一座換成真的；飛過去之前 `travel()` 會先 `upgrade`。
- 開場圖片用小的 webp（`logo-square-144.webp`、`logo-banner.webp`、`avatar-captain.webp`、`favicon-96.png`）；原本的 png／jpg 留給靜態頁和分享圖。隊長語音清單第一次說話才下載。
- 量速度：慢速 4G＋慢手機下首頁 9.3 秒 → 4.3 秒、`?ch=` 故事卡 3.6 → 2.3 秒。剩下的時間幾乎都是下載（three 168 KB、catalog 122 KB、首頁 55 KB）。

## 其他常用
- 本機看網站：`python3 -m http.server 8000`（從專案根目錄）。測試 3D 要用 SwiftShader 的 headless chromium（`--use-angle=swiftshader --enable-unsafe-swiftshader`）。
- 每日自動流程與資料檔說明在 `README.md` 的「資料檔」表。
