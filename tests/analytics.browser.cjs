// Google Analytics：宇宙島和單集頁送出的事件（不連到 Google，直接看 dataLayer）。
const {chromium,devices}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.BASE_URL||'http://localhost:8000';
const events=(p)=>p.evaluate(()=>window.dataLayer.filter((a)=>a[0]==='event').map((a)=>({name:a[1],...a[2]})));
const find=async(p,name,pred=()=>true)=>{await p.waitForFunction(([n])=>window.dataLayer.some((a)=>a[0]==='event'&&a[1]===n),[name]);return (await events(p)).filter((e)=>e.name===name&&pred(e));};
(async()=>{const b=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--enable-unsafe-swiftshader']});try{
 const ctx=await b.newContext({...devices['Pixel 7'],deviceScaleFactor:1,reducedMotion:'reduce'});
 await ctx.route(/googletagmanager\.com|google-analytics\.com|connect\.facebook\.net|facebook\.com\/tr/,(r)=>r.fulfill({status:204,body:''}));
 await ctx.addInitScript(()=>{speechSynthesis.getVoices=()=>[];});
 const p=await ctx.newPage();p.setDefaultTimeout(60000);const errors=[];p.on('pageerror',(e)=>errors.push(String(e)));

 // 3D：第一次瀏覽保留廣告參數，換到島的虛擬網頁，網頁標題不帶通知數字
 await p.goto(base+'/?utm_source=test&utm_campaign=qa&isle=dino');
 await p.waitForFunction(()=>document.body.classList.contains('ready'));
 const pv=await find(p,'page_view');
 assert.match(pv[0].page_location,/utm_campaign=qa/);
 assert.ok(pv.some((e)=>e.page_location.endsWith('/isle/dino/')&&e.content_group==='app'),JSON.stringify(pv));
 assert.ok(pv.every((e)=>!/^\(\d+\)/.test(e.page_title)));
 assert.equal((await find(p,'app_ready'))[0].isle_id,'dino');
 console.log('PASS: landing page_view keeps UTM; isle virtual page /isle/dino/; app_ready.');

 // 打開一集：虛擬網頁＋episode_open；收藏、分享、點 Spotify
 const code=await p.evaluate(()=>window.__isles.isles.find((x)=>x.def.id==='dino').eps.find((e)=>e.listen?.spotify).code);
 await p.goto(base+'/?ch='+code);await p.waitForSelector('#channel[open]');
 const open=await find(p,'episode_open');assert.equal(open[0].episode_code,code);assert.ok(['free','vip'].includes(open[0].access));
 assert.ok((await find(p,'page_view')).some((e)=>e.page_location.endsWith('/ep/'+code+'/')));
 await p.locator('#channel [data-fav]').first().click();
 assert.equal((await find(p,'favorite_add'))[0].episode_code,code);
 await p.evaluate(()=>{navigator.share=undefined;navigator.clipboard&&(navigator.clipboard.writeText=()=>Promise.resolve());});
 await p.locator('#channel [data-share]').first().click();
 assert.equal((await find(p,'share'))[0].content_type,'episode');
 const popup=p.waitForEvent('popup');await p.locator('#channel a[href*="spotify.com"]').first().click();(await popup).close();
 const lc=(await find(p,'listen_click'))[0];assert.equal(lc.platform,'spotify');assert.equal(lc.episode_code,code);assert.equal(lc.placement,'story_card');
 console.log('PASS: episode_open + /ep/ virtual page; favorite_add, share, listen_click(spotify) carry the episode code.');

 // 實驗遊戲：在卡片裡打開
 await p.goto(base+'/?ch=c18');await p.waitForSelector('#channel[open]');await p.locator('[data-lab]').first().click();
 const lo=(await find(p,'lab_open'))[0];assert.equal(lo.episode_code,'c18');assert.ok(lo.lab_slug);
 console.log('PASS: lab_open from the story card.');

 // 單集靜態頁：ep_page，按鈕點擊
 await p.goto(base+'/ep/103/');
 const spv=await find(p,'page_view');assert.equal(spv[0].content_group,'ep_page');
 await p.evaluate(()=>document.addEventListener('click',(e)=>e.preventDefault()));
 await p.locator('a.btn[href*="spotify.com"]').click();
 const s=(await find(p,'listen_click'))[0];assert.equal(s.episode_code,'103');assert.equal(s.platform,'spotify');
 await p.locator('a.btn[href*="lab.kidsci.app"]').first().click();assert.equal((await find(p,'lab_open'))[0].link_type,'new_tab');
 await p.locator('a[href="/#ch=103"]').click();assert.equal((await find(p,'open_app'))[0].target,'ch=103');
 console.log('PASS: static episode page: ep_page view, listen_click, lab_open, open_app.');
 assert.deepEqual(errors,[]);
}finally{await b.close();}})().catch((e)=>{console.error(e);process.exit(1);});
