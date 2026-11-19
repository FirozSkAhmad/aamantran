// Isolated browser fixtures: no local server and no real visitor data.
import assert from 'node:assert/strict';
import { readFile, mkdir } from 'node:fs/promises';
import { playwright } from './lib.mjs';
const root = new URL('../../', import.meta.url);
const { chromium } = playwright();
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const origin = 'https://analytics.example.test';
const errors = [];
const report = {
  summary: { views: 127, sessions: 102, opens: 93, directions: 28, calendar: 19 },
  daily: [{ day: '2026-11-18', count: 42 }, { day: '2026-11-19', count: 85 }],
  devices: [{label:'Mobile',count:119},{label:'Desktop',count:8}],
  systems: [{label:'Android',count:81},{label:'iOS',count:38},{label:'Windows',count:8}],
  browsers: [{label:'Chrome',count:89},{label:'Safari',count:38}],
  countries: [{label:'IN',count:123},{label:'US',count:4}],
  sources: [{label:'whatsapp',count:103},{label:'Direct / unknown',count:24}],
  links: [{label:'sample-couple',count:127}], choices: [{name:'sample-couple'}],
  visits: [{created_at:'2026-11-19T08:00:00Z',site_name:'sample-couple',device:'Mobile',os:'Android',browser:'Chrome',country:'IN',city:'Hyderabad',ip:'203.0.113.7',source:'whatsapp'}],
  generatedAt:'2026-11-19T08:30:00Z',days:7,page:0,name:'',
};
await mkdir(new URL('out/analytics/',import.meta.url),{recursive:true});
try {
  for (const width of [1440,390]) {
    let owner = false, failReport = false, lastQuery;
    const context = await browser.newContext({viewport:{width,height:width<600?844:1000}});
    const page = await context.newPage(); page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',async route=>{
      const url = new URL(route.request().url());
      if (url.origin!==origin) return route.abort();
      if(url.pathname==='/api/site'){
        const action=url.searchParams.get('admin'); let data;
        if(action==='status') data={configured:true,enabled:true,csrf:'fixture-csrf',keyAvailable:true,googleClientId:'',owner:owner?{email:'owner@example.test'}:null};
        if(action==='login'){assert.equal(route.request().postDataJSON().csrf,'fixture-csrf');owner=true;data={owner:{email:'owner@example.test'}};}
        if(action==='logout'){owner=false;data={ok:true};}
        if(action==='report'){
          if(!owner||failReport)return route.fulfill({status:401,json:{error:'Owner sign-in required.'}});
          lastQuery=url.searchParams;
          data={...report,days:Number(lastQuery.get('days')),page:Number(lastQuery.get('page')),name:lastQuery.get('name')};
        }
        return route.fulfill({status:200,json:data});
      }
      const path = url.pathname==='/admin/'?'admin/index.html':url.pathname.slice(1);
      try { const body=await readFile(new URL(path,root));return route.fulfill({body,contentType:path.endsWith('.js')?'text/javascript':path.endsWith('.css')?'text/css':path.endsWith('.svg')?'image/svg+xml':'text/html'}); } catch{return route.fulfill({status:404,body:''});}
    });
    await page.goto(origin+'/admin/'); await page.locator('#login').waitFor({state:'visible'});
    assert.equal(await page.locator('#dashboard').isVisible(),false);
    assert.ok(!(await page.locator('body').innerText()).includes('203.0.113.7'));
    await page.locator('#owner-key').fill('fixture-access-key-12345'); await page.locator('#login-form button').click();
    await page.waitForFunction(()=>document.getElementById('views').textContent==='127');
    assert.ok((await page.locator('#visit-rows').innerText()).includes('203.0.113.7'));
    assert.equal(await page.locator('#timeline .chart-day').count(),7);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,'dashboard must not cause page overflow');
    await page.screenshot({path:new URL('out/analytics/dashboard-'+width+'.png',import.meta.url).pathname.replace(/^\/(\w:)/,'$1'),fullPage:true});
    await page.locator('#invitation').selectOption('sample-couple'); await page.waitForFunction(()=>document.getElementById('export').href.includes('name=sample-couple'));
    await page.locator('#period').selectOption('30'); await page.waitForFunction(()=>document.querySelectorAll('#timeline .chart-day').length===30);
    assert.equal(lastQuery.get('days'),'30');
    await page.locator('#next').click(); await page.waitForFunction(()=>document.getElementById('page-label').textContent.includes('page 2'));
    assert.equal(lastQuery.get('page'),'1');
    failReport=true; await page.locator('#refresh').click(); await page.locator('#login').waitFor({state:'visible'});
    assert.equal(await page.locator('#dashboard').isVisible(),false); assert.ok(!(await page.locator('body').innerText()).includes('203.0.113.7'));
    await context.close();
  }
  // Real trusted clicks, per-tab session reuse, privacy opt-outs and preview bots.
  for(const mode of ['normal','dnt','bot','webdriver']) {
    const context=await browser.newContext({userAgent:mode==='bot'?'WhatsApp/2.24':'Mozilla/5.0 Chrome/130 Mobile Safari/537.36'});
    const page=await context.newPage(); page.on('pageerror',e=>errors.push(e.message)); const events=[];
    await page.addInitScript(({mode})=>{Object.defineProperty(navigator,'webdriver',{get:()=>mode==='webdriver'});Object.defineProperty(navigator,'doNotTrack',{get:()=>mode==='dnt'?'1':null});},{mode});
    await page.route('**/*',async route=>{
      const url=new URL(route.request().url());
      if(url.pathname==='/api/site'){events.push(route.request().postDataJSON());return route.fulfill({status:204});}
      if(url.pathname==='/shared/invitation-analytics.js')return route.fulfill({contentType:'text/javascript',body:await readFile(new URL('shared/invitation-analytics.js',root),'utf8')});
      return route.fulfill({contentType:'text/html',body:'<button id="open">Open</button><button id="dir">Directions</button><button id="cal">Calendar</button><script type="module" src="/shared/invitation-analytics.js" data-invitation-analytics="sample-couple"></script>'});
    });
    await page.goto(origin+'/sample-couple?utm_source=whatsapp');
    for(const id of ['open','dir','cal'])await page.locator('#'+id).click();
    if(mode==='normal'){
      await page.waitForFunction(()=>document.visibilityState==='visible');
      assert.deepEqual(events.map(e=>e.event),['view','open','directions','calendar']);
      assert.equal(new Set(events.map(e=>e.session)).size,1); assert.ok(events.every(e=>e.source==='whatsapp'));
      await page.reload(); await page.locator('#open').click();
      assert.equal(events.filter(e=>e.event==='view').length,2);assert.equal(new Set(events.map(e=>e.session)).size,1);
    }else assert.equal(events.length,0,mode+' must not be counted');
    await context.close();
  }
  assert.deepEqual(errors,[]);
  console.log('PASS: owner login, guest privacy, mobile/desktop layouts, filters, pagination, session expiry, trusted click beacons, session reuse and opt-out/bot exclusion.');
}finally{await browser.close();}
