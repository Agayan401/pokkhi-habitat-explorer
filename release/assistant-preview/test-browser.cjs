const assert=require('node:assert/strict');
const {chromium}=require('playwright');
async function until(check,label,ms=45000){const end=Date.now()+ms;while(Date.now()<end){if(await check())return;await new Promise(r=>setTimeout(r,100));}throw Error('Timed out: '+label);}
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),args:['--no-sandbox']});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900},acceptDownloads:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.PREVIEW_URL||'http://127.0.0.1:8765/');
  await until(async()=>await page.locator('#reports').textContent()==='3,032,579','baseline reports',60000);
  assert.equal(await page.locator('#statesN').textContent(),'947');
  await page.locator('#assistantOpen').click();
  await page.locator('#assistantCurrent').click();
  await until(async()=>/Analysis complete/.test(await page.locator('#assistantStatus').textContent()),'current selection');
  assert.deepEqual(await page.locator('#assistantResults .pa-metrics strong').allTextContents(),['3,032,579','947','17,458']);
  // The local assistant never changes the map before the user requests it.
  assert.equal(await page.locator('#reports').textContent(),'3,032,579');
  const ask=async q=>{await page.locator('#assistantQuestion').fill(q);await page.locator('#assistantRun').click();await until(()=>page.locator('#assistantRun').isEnabled(),'question result');return page.locator('#assistantStatus').textContent()};
  let answer=await ask('Reports by year for Great Hornbill in Assam');assert.match(answer,/Analysis complete/);
  const ref=3901; // independently reconciled against the original Explorer aggregation in test-core.cjs
  assert.equal((await page.locator('#assistantResults .pa-metrics strong').first().textContent()).replaceAll(',',''),String(ref));
  console.log('Regional baseline and Great Hornbill year chart match:',ref);
  // Chat retains the earlier result and supports bounded follow-up filters.
  answer=await ask('same for 2015 to 2025');assert.match(answer,/Analysis complete/);
  assert.equal(await page.locator('#assistantResults .pa-metrics strong').first().textContent(),'3,424');
  answer=await ask('by month');assert.match(answer,/Analysis complete/);
  assert.equal(await page.locator('#assistantResults .pa-metrics strong').first().textContent(),'3,424');
  assert.equal(await page.locator('#assistantHistory .pa-turn').count(),4);
  assert.equal(await page.locator('#assistantHistory .pa-turn').nth(1).locator('.pa-metrics strong').first().textContent(),'3,901');
  assert.equal(await page.locator('#assistantHistory #assistantResults').count(),1);
  answer=await ask('Hornbills in Assam from 2015 to 2025');assert.match(answer,/Analysis complete/);assert.equal(await page.locator('#assistantResults .pa-metrics strong').nth(1).textContent(),'5');
  console.log('Hornbill date range:',await page.locator('#assistantResults .pa-metrics strong').allTextContents());
  answer=await ask('Top 10 birds within 10 km of Tezpur');assert.match(answer,/Analysis complete/);
  const localTotal=await page.locator('#assistantResults .pa-metrics strong').first().textContent();
  await page.locator('#assistantResults .pa-chart summary').click();
  for(const [label,filename] of [['CSV table','pokkhi-report-summary.csv'],['SVG figure','pokkhi-report-figure.svg'],['PNG figure','pokkhi-report-figure.png']]){
   const dl=page.waitForEvent('download',{timeout:10000});await page.locator('#assistantResults').getByRole('button',{name:label,exact:true}).click();const downloaded=await dl;assert.equal(downloaded.suggestedFilename(),filename);assert.equal(await downloaded.failure(),null);
  }
  await page.locator('#assistantResults').getByRole('button',{name:'Show on map',exact:true}).click();
  await page.locator('#assistantDialog').waitFor({state:'hidden'});
  await until(async()=>await page.locator('#reports').textContent()===localTotal,'map handoff');
  console.log('Tezpur radius matches map:',localTotal);
  await page.locator('#assistantOpen').click();
  answer=await ask('How many endangered birds are there in Assam?');assert.match(answer,/beyond/);assert.equal(await page.locator('#assistantResults .pa-metrics').count(),0);
  answer=await ask('What is AviList?');assert.match(answer,/documented methods/);
  assert.equal(await page.locator('#assistantCloudDetails').isVisible(),false);
  await page.locator('#assistantDialog .close').click();
  await page.locator('#assistantDialog').waitFor({state:'hidden'});
  await page.setViewportSize({width:360,height:800});await page.locator('#assistantOpen').click();
  answer=await ask('Compare Black-necked Grebe and Little Grebe in Assam');assert.match(answer,/Analysis complete/);
  const layout={viewport:page.viewportSize().width,doc:(await page.locator('html').boundingBox()).width,dialog:(await page.locator('#assistantDialog').boundingBox()).width};
  assert.ok(layout.doc<=layout.viewport+1);assert.ok(layout.dialog<=layout.viewport+1);
  assert.deepEqual(errors,[]);console.log('PASS: desktop/mobile chat, history, follow-up filters, actual data, exports, map hand-off, unsupported guard, FAQ, disabled cloud',layout);
  await page.screenshot({path:process.env.SCREENSHOT_PATH||'assistant-mobile-preview.png'});
  const composer=await page.locator('#assistantForm').boundingBox();
  assert.ok(composer.y+composer.height<=page.viewportSize().height+1,'composer remains visible');
  await page.locator('#assistantNew').click();
  assert.equal(await page.locator('#assistantHistory .pa-turn').count(),0);
  assert.equal(await page.locator('#assistantWelcome').isVisible(),true);
  assert.match(await ask('by year'),/Ask about a bird or an area first/);
  console.log('PASS: fixed mobile composer and new chat clears conversation context');
  // Exercise automatic routing with an intercepted, same-origin fake Worker.
  // No external inference, no real preview key and no network request to the fake domain.
  const origin='https://pokkhi-assistant-preview.example-test.workers.dev';
  const source=(process.env.PREVIEW_URL||'http://127.0.0.1:8765/').replace(/\/$/,'');
  const mock=await browser.newPage({viewport:{width:360,height:800}});
  const fakeKey='test-only-key-not-used-on-cloud-123456';
  let calls=0, next='suggestion';
  await mock.route(origin+'/**',async route=>{
   const url=new URL(route.request().url());
   if(url.pathname==='/ask'){
    calls++;assert.equal(route.request().headers().authorization,'Bearer '+fakeKey);
    assert.ok(route.request().postDataJSON().question);
    const body=next==='suggestion'?{suggestion:'Reports by year for Great Hornbill in Assam'}:
     next==='explanation'?{explanation:'A report is recorded evidence, not an individual bird.'}:{error:'Advanced AI unavailable; local tools work independently'};
    await route.fulfill({status:next==='quota'?429:next==='denied'?401:200,json:body});return;
   }
   const response=await route.fetch({url:source+url.pathname+url.search});
   if(url.pathname==='/'){
    const html=(await response.text()).replace('<meta id="assistantEndpoint" content="">','<meta id="assistantEndpoint" content="'+origin+'/ask">');
    await route.fulfill({response,body:html,contentType:'text/html; charset=utf-8'});
   }else await route.fulfill({response});
  });
  await mock.goto(origin+'/');
  await until(async()=>await mock.locator('#reports').textContent()==='3,032,579','mock baseline',60000);
  await mock.locator('#assistantOpen').click();
  const submit=async q=>{await mock.locator('#assistantQuestion').fill(q);await mock.locator('#assistantRun').click();await until(()=>mock.locator('#assistantRun').isEnabled(),'automatic routing');return mock.locator('#assistantStatus').textContent()};
  assert.match(await submit('Reports by year for Great Hornbill in Assam'),/Analysis complete/);
  assert.equal(calls,0);assert.equal(await mock.locator('#assistantCloudDetails').isVisible(),false);
  assert.match(await submit('Great Hornbill in Assam from 1700 to 2000'),/Invalid filters/);
  assert.equal(calls,0);
  assert.match(await submit('Can you help me find hornbill reports?'),/Enter your private beta key/);
  assert.equal(calls,0);assert.equal(await mock.locator('#assistantCloudDetails').isVisible(),true);
  await mock.locator('#assistantAccess').fill(fakeKey);
  await mock.locator('#assistantCloud').click();
  await until(()=>mock.locator('#assistantRun').isEnabled(),'automatic AI suggestion');
  assert.equal(calls,1);assert.match(await mock.locator('#assistantStatus').textContent(),/AI assistance received/);
  assert.equal(await mock.locator('#assistantAccess').inputValue(),'');
  assert.equal(await mock.locator('#assistantHistory .pa-turn').count(),3,'beta key resumes the same message');
  assert.equal(await mock.locator('#assistantResults .pa-metrics').count(),0,'AI does not calculate or automatically run suggested filters');
  await mock.locator('#assistantResults').getByRole('button',{name:'Run suggested query'}).click();
  await until(()=>mock.locator('#assistantRun').isEnabled(),'reviewed local analysis');
  assert.equal(await mock.locator('#assistantResults .pa-metrics strong').first().textContent(),'3,901');assert.equal(calls,1);
  next='explanation';
  assert.match(await submit('How do reporting gaps influence conclusions?'),/AI assistance received/);
  assert.equal(calls,2);assert.equal(await mock.locator('#assistantCloudDetails').isVisible(),false);
  next='quota';
  assert.match(await submit('What does this evidence really tell us?'),/quota or rate limit/);
  assert.equal(calls,3);
  assert.match(await submit('What is AviList?'),/documented methods/);assert.equal(calls,3);
  next='denied';
  assert.match(await submit('Can you interpret this evidence?'),/not accepted/);
  assert.equal(calls,4);assert.equal(await mock.locator('#assistantCloudDetails').isVisible(),true);
  console.log('PASS: automatic local-first routing, beta access once, AI review, quota fallback and rejection');
  await mock.close();
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
