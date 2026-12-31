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
  assert.deepEqual(await page.locator('.pa-metrics strong').allTextContents(),['3,032,579','947','17,458']);
  // The local assistant never changes the map before the user requests it.
  assert.equal(await page.locator('#reports').textContent(),'3,032,579');
  const ask=async q=>{await page.locator('#assistantQuestion').fill(q);await page.locator('#assistantRun').click();await until(()=>page.locator('#assistantRun').isEnabled(),'question result');return page.locator('#assistantStatus').textContent()};
  let answer=await ask('Reports by year for Great Hornbill in Assam');assert.match(answer,/Analysis complete/);
  const ref=3901; // independently reconciled against the original Explorer aggregation in test-core.cjs
  assert.equal((await page.locator('.pa-metrics strong').first().textContent()).replaceAll(',',''),String(ref));
  console.log('Regional baseline and Great Hornbill year chart match:',ref);
  answer=await ask('Hornbills in Assam from 2015 to 2025');assert.match(answer,/Analysis complete/);assert.equal(await page.locator('.pa-metrics strong').nth(1).textContent(),'5');
  console.log('Hornbill date range:',await page.locator('.pa-metrics strong').allTextContents());
  answer=await ask('Top 10 birds within 10 km of Tezpur');assert.match(answer,/Analysis complete/);
  const localTotal=await page.locator('.pa-metrics strong').first().textContent();
  for(const [label,filename] of [['CSV table','pokkhi-report-summary.csv'],['SVG figure','pokkhi-report-figure.svg'],['PNG figure','pokkhi-report-figure.png']]){
   const dl=page.waitForEvent('download',{timeout:10000});await page.getByRole('button',{name:label,exact:true}).click();const downloaded=await dl;assert.equal(downloaded.suggestedFilename(),filename);assert.equal(await downloaded.failure(),null);
  }
  await page.getByRole('button',{name:'Show on map',exact:true}).click();
  await page.locator('#assistantDialog').waitFor({state:'hidden'});
  await until(async()=>await page.locator('#reports').textContent()===localTotal,'map handoff');
  console.log('Tezpur radius matches map:',localTotal);
  await page.locator('#assistantOpen').click();
  answer=await ask('How many endangered birds are there in Assam?');assert.match(answer,/beyond/);assert.equal(await page.locator('.pa-metrics').count(),0);
  answer=await ask('What is AviList?');assert.match(answer,/documented methods/);
  assert.equal(await page.locator('#assistantCloudDetails').isVisible(),false);
  await page.locator('#assistantDialog .close').click();
  await page.locator('#assistantDialog').waitFor({state:'hidden'});
  await page.setViewportSize({width:360,height:800});await page.locator('#assistantOpen').click();
  answer=await ask('Compare Black-necked Grebe and Little Grebe in Assam');assert.match(answer,/Analysis complete/);
  const layout={viewport:page.viewportSize().width,doc:(await page.locator('html').boundingBox()).width,dialog:(await page.locator('#assistantDialog').boundingBox()).width};
  assert.ok(layout.doc<=layout.viewport+1);assert.ok(layout.dialog<=layout.viewport+1);
  assert.deepEqual(errors,[]);console.log('PASS: desktop/mobile assistant, actual data, exports, map hand-off, unsupported guard, FAQ, disabled cloud',layout);
  await page.screenshot({path:process.env.SCREENSHOT_PATH||'assistant-mobile-preview.png'});
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
