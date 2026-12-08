// ?ch= 的連結（廣告、分享）：3D 還在載入時，故事卡就要先打開，孩子馬上能按播放。
// 把 isles3d.js 故意延遲 6 秒，模擬手機上很慢的 3D。
const {chromium,devices}=require('playwright'),assert=require('node:assert/strict');
const base=process.env.BASE_URL||'http://localhost:8000';
const SLOW=6000;
(async()=>{const b=await chromium.launch({...(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:{}),args:['--no-sandbox','--enable-unsafe-swiftshader']});try{
 const ctx=await b.newContext({...devices['Pixel 7'],deviceScaleFactor:1,reducedMotion:'reduce'});
 await ctx.route(/googletagmanager\.com|google-analytics\.com/,(r)=>r.fulfill({status:204,body:''}));
 await ctx.route(/\/isles3d\.js$/,async(r)=>{await new Promise((ok)=>setTimeout(ok,SLOW));await r.continue();});
 await ctx.addInitScript(()=>{speechSynthesis.getVoices=()=>[];});
 const p=await ctx.newPage();p.setDefaultTimeout(60000);const errors=[];p.on('pageerror',(e)=>errors.push(String(e)));

 // 故事卡在 3D 好之前就開了，而且是這一集
 const t0=Date.now();
 await p.goto(base+'/?isle=dino&ch=hd4&utm_source=test');
 await p.waitForSelector('#channel[open]',{timeout:SLOW-1000});
 const ms=Date.now()-t0;
 assert.equal(await p.evaluate(()=>document.body.classList.contains('ready')),false,'card should open before 3D is ready');
 assert.match(await p.locator('#ch-title').innerText(),/劍龍/);
 assert.ok(await p.locator('#channel .platforms a[href*="spotify.com"]').count(),'listen buttons are there');
 // GA：先記島，再記這一集；3D 好了以後不重複記島
 await p.waitForFunction(()=>document.body.classList.contains('ready'));
 await p.waitForTimeout(1200);
 assert.equal(await p.evaluate(()=>document.querySelector('#channel').open),true,'card stays open after 3D is ready');
 const pages=await p.evaluate(()=>window.dataLayer.filter((a)=>a[0]==='event'&&a[1]==='page_view').map((a)=>new URL(a[2].page_location).pathname));
 assert.deepEqual(pages.slice(1),['/isle/dino/','/ep/hd4/'],JSON.stringify(pages));
 assert.equal(await p.evaluate(()=>window.__isles.world.current()?.id),'dino');
 console.log(`PASS: ?ch= story card opens in ${ms} ms while 3D is still loading; stays open; GA pages /isle/ then /ep/.`);

 // 3D 好之前就把卡片關掉：3D 好了不會再自己打開
 await p.goto(base+'/?ch=hd4');
 await p.waitForSelector('#channel[open]',{timeout:SLOW-1000});
 await p.locator('#channel .close').click();
 await p.waitForFunction(()=>document.body.classList.contains('ready'));
 await p.waitForTimeout(1500);
 assert.equal(await p.evaluate(()=>document.querySelector('#channel').open),false,'closed card is not reopened');
 console.log('PASS: closing the early card before 3D is ready keeps it closed.');

 // FB 貼文內文的連結只帶 fbclid：先開恐龍第 1 集；有指定集數或島就照指定的；一般首頁不開卡片
 await p.goto(base+'/?fbclid=IwTEST123');
 await p.waitForSelector('#channel[open]',{timeout:SLOW-1000});
 assert.match(await p.locator('#ch-title').innerText(),/化石偵探營/);
 await p.goto(base+'/?fbclid=IwTEST123&ch=hd4');
 await p.waitForSelector('#channel[open]',{timeout:SLOW-1000});
 assert.match(await p.locator('#ch-title').innerText(),/劍龍/);
 for(const q of ['/?fbclid=IwTEST123&isle=ocean','/']){
  await p.goto(base+q);
  await p.waitForFunction(()=>document.body.classList.contains('ready'));
  await p.waitForTimeout(800);
  assert.equal(await p.evaluate(()=>document.querySelector('#channel').open),false,`${q} should not open a story card`);
 }
 console.log('PASS: bare FB links (fbclid only) open hd1; ?ch= and ?isle= still win; the plain homepage opens no card.');
 assert.deepEqual(errors,[]);
}finally{await b.close();}})().catch((e)=>{console.error(e);process.exit(1);});
