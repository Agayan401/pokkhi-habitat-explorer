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
  // Check both the fast search and selected map report view.
  await page.locator('#searchInput').fill('Indian Pond Heron');
  await until(()=>page.locator('#suggestions .suggestion-item').first().isVisible(),'punctuation alias search');
  assert.doesNotMatch(await page.locator('#suggestions').textContent(),/Also called Indian Pond-Heron/);
  await page.locator('#searchInput').fill('Grey Heron');
  await until(()=>page.locator('#suggestions .suggestion-item').first().isVisible(),'spelling alias search');
  assert.doesNotMatch(await page.locator('#suggestions').textContent(),/Also called Gray Heron/);
  await page.locator('#searchInput').fill('Rock Dove');
  await until(()=>page.locator('#suggestions .suggestion-item').first().isVisible(),'substantive alternate name');
  assert.match(await page.locator('#suggestions').textContent(),/Also called Rock Pigeon/);
  await page.locator('#searchInput').fill('Yellow-billed Whistling Thrush');
  await until(()=>page.locator('#suggestions .suggestion-item').first().isVisible(),'whistling thrush search');
  assert.match(await page.locator('#suggestions').textContent(),/Includes Blue Whistling Thrush/);
  await page.locator('#suggestions .suggestion-item').first().click();
  await until(async()=>await page.locator('#reports').textContent()==='15,091','composite whistling thrush view');
  assert.match(await page.locator('#selectedTaxonomy').textContent(),/229 Yellow-billed reports.*14,862 Blue Whistling Thrush/);
  await page.locator('#returnPlace').click();await until(async()=>await page.locator('#reports').textContent()==='3,032,579','reset baseline');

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
  answer=await ask('which of the warblers are especially found in Assam; give me the names');assert.match(answer,/Analysis complete/);
  assert.deepEqual(await page.locator('#assistantResults .pa-metrics strong').allTextContents().then(x=>x.slice(0,2)),['30,639','45']);
  assert.match(await page.locator('#assistantResults .pa-ranked-list').textContent(),/Dusky Warbler.*7,672 reports.*Yellow-browed Warbler.*3,829 reports/);
  assert.match(await page.locator('#assistantResults .pa-answer').textContent(),/not of true abundance/);
  answer=await ask('give me the names');assert.match(answer,/Analysis complete/);
  assert.equal(await page.locator('#assistantResults .pa-data').getAttribute('open'),'');assert.equal(await page.locator('#assistantResults .pa-bird-row').count(),45);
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
  assert.equal(await page.locator('#assistantCloudDetails').count(),0);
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
  // Exercise public automatic routing against an intercepted fake Worker.
  const origin='https://pokkhi-assistant-preview.example-test.workers.dev';
  const source=(process.env.PREVIEW_URL||'http://127.0.0.1:8765/').replace(/\/$/,'');
  const mock=await browser.newPage({viewport:{width:360,height:800}});
  let calls=0,next='suggestion',lastRequest;
  await mock.route(origin+'/**',async route=>{
   const url=new URL(route.request().url());
   if(url.pathname==='/ask'){
    calls++;assert.equal(route.request().headers().authorization,undefined);
    lastRequest=route.request().postDataJSON();assert.ok(lastRequest.question);assert.ok(Array.isArray(lastRequest.taxa));
    const body=next==='suggestion'?{suggestion:'Reports by year for Great Hornbill in Assam'}:
     next==='research'?{mode:'source_excerpts',research:[{heading:'Grebe',text:'Grebes dive and herons wade.',refs:[1,3]}],sources:[{id:1,title:'Grebe',url:'https://en.wikipedia.org/?curid=12',provider:'Wikipedia',license:'CC BY-SA 4.0'},{id:3,title:'Heron',url:'https://en.wikipedia.org/?curid=34',provider:'Wikipedia',license:'CC BY-SA 4.0'}]}:next==='scholarly'?{mode:'synthesis',research:[{text:'Test abstract evidence, not a local population estimate.',refs:[1,2]}],sources:[{id:1,title:'Fictional published monitoring test',url:'https://europepmc.org/article/MED/987654',provider:'Europe PMC',kind:'article abstract',journal:'Fictional test journal'},{id:2,title:'Fictional abundance test',url:'https://doi.org/10.1234/example.2',provider:'Crossref',kind:'article abstract'}]}:next==='gap'?{unavailable:true,reason:'no_relevant_literature',sources:[{id:1,title:'Black Bulbul',url:'https://en.wikipedia.org/?curid=88',provider:'Wikipedia'}]}:next==='incomplete'?{unavailable:true,reason:'literature_search_incomplete',sources:[]}:{error:'Advanced AI unavailable; local tools work independently'};
    await route.fulfill({status:next==='quota'?429:200,json:body});return;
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
  assert.match(await submit('which of the warblers are especially found in Assam; give me the names'),/Analysis complete/);
  assert.equal(calls,0);assert.equal(await mock.locator('#assistantResults .pa-metrics strong').nth(1).textContent(),'45');
  assert.match(await submit('give me the names'),/Analysis complete/);assert.equal(calls,0);
  assert.match(await submit('Provide a graph of population trend of black bulbul'),/Analysis complete/);
  assert.equal(calls,0);assert.equal(await mock.locator('#assistantResults .pa-metrics strong').first().textContent(),'14,889');
  assert.match(await mock.locator('#assistantResults .pa-interpretation').textContent(),/reporting trend, not a population estimate/);
  assert.equal(await mock.locator('#assistantResults .pa-figure polyline').count(),1);
  await mock.locator('#assistantResults').getByRole('button',{name:'Latest 10 available years',exact:true}).click();
  await until(()=>mock.locator('#assistantRun').isEnabled(),'latest years');assert.match(await mock.locator('#assistantResults .pa-resulthead').textContent(),/2016–2025/);
  assert.match(await submit('what about Red-vented Bulbul'),/Analysis complete/);assert.match(await mock.locator('#assistantResults .pa-resulthead').textContent(),/Red-vented Bulbul/);assert.match(await mock.locator('#assistantResults .pa-resulthead').textContent(),/2016–2025/);
  assert.match(await submit('compare it with Black Bulbul'),/Analysis complete/);assert.equal(await mock.locator('#assistantResults .pa-figure polyline').count(),2);assert.equal(calls,0);
  assert.match(await submit('Reports by year for Great Hornbill in Assam'),/Analysis complete/);
  assert.equal(calls,0);assert.equal(await mock.locator('#assistantCloudDetails').count(),0);
  assert.match(await submit('Great Hornbill in Assam from 1700 to 2000'),/Invalid filters/);assert.equal(calls,0);
  await submit('Can you help me find hornbill reports?');assert.equal(calls,1);
  assert.equal(await mock.locator('#assistantResults .pa-metrics').count(),0);
  await mock.locator('#assistantResults').getByRole('button',{name:'Run suggested query'}).click();
  await until(()=>mock.locator('#assistantRun').isEnabled(),'reviewed local analysis');
  assert.equal(await mock.locator('#assistantResults .pa-metrics strong').first().textContent(),'3,901');assert.equal(calls,1);
  next='research';await submit('Differences between grebes and herons');assert.equal(calls,2);
  assert.match(await mock.locator('#assistantResults').textContent(),/Grebes dive and herons wade/);
  assert.equal(await mock.locator('#assistantResults .pa-inline-source').count(),2);
  assert.equal(await mock.locator('#assistantResults .pa-research-source a').count(),2);
  assert.match(await mock.locator('#assistantResults .pa-research-source a').nth(1).textContent(),/^\[2\]/);
  assert.doesNotMatch(await mock.locator('#assistantResults').textContent(),/AI could not complete a summary/);
  assert.equal(await mock.locator('#assistantResults .pa-research-source a').first().getAttribute('href'),'https://en.wikipedia.org/?curid=12');
  assert.equal(await mock.locator('#assistantResults .pa-metrics').count(),0);
  assert.match(await submit('Explain the population trend of whiskered bulbul in Sonitpur'),/Analysis complete/);
  assert.equal(calls,2);
  assert.match(await mock.locator('#assistantResults .pa-resulthead').textContent(),/Red-whiskered Bulbul.*Sonitpur district, Assam/s);
  assert.match(await mock.locator('#assistantResults .pa-resulthead').textContent(),/unique catalogue match/);
  assert.equal(await mock.locator('#assistantResults .pa-metrics strong').first().textContent(),'1,011');
  assert.match(await mock.locator('#assistantResults .pa-trend-summary').textContent(),/269.*544/s);
  assert.equal(await mock.locator('#assistantResults .pa-figure polyline').count(),1);
  assert.equal(await mock.locator('#assistantResults .pa-research-source').count(),0);
  assert.match(await submit('Explain the population trend of palm swift in Sonitpur'),/ambiguous/);assert.equal(calls,2);
  await submit('Hornbill records in Sonitpur, Assam');assert.equal(calls,2);
  assert.match(await mock.locator('#assistantResults').textContent(),/Sonitpur district, Assam/);
  assert.equal(await mock.locator('#assistantResults .pa-metrics strong').first().textContent(),'1,619');
  assert.equal(await mock.locator('#assistantResults .pa-metrics strong').nth(1).textContent(),'5');
  await submit('Search within 20 km radius');assert.equal(calls,2);
  assert.match(await mock.locator('#assistantStatus').textContent(),/district-wide search has no centre/);
  await submit('Hornbills within 10 km of Sonitpur, Assam');assert.equal(calls,2);
  assert.match(await mock.locator('#assistantResults').textContent(),/10 km around Sonitpur/);
  await submit('Search within 20 km radius');assert.equal(calls,2);
  assert.match(await mock.locator('#assistantResults').textContent(),/20 km around Sonitpur/);
  assert.match(await mock.locator('#assistantResults').textContent(),/Bucerotidae/);
  await submit('Tell me about Warblers of Assam');assert.equal(calls,2);
  assert.match(await mock.locator('#assistantResults').textContent(),/Warblers \(English-name group\)/);
  const beforeChecklistCalls=calls;
  // The exact previously failed questions must return actual checklists and
  // never call the Worker, even with the cloud service enabled.
  assert.match(await submit('Tell me the name of warblers especially found in Assam'),/Analysis complete/);
  assert.deepEqual(await mock.locator('#assistantResults .pa-metrics strong').allTextContents().then(x=>x.slice(0,2)),['30,639','45']);
  assert.match(await mock.locator('#assistantResults .pa-ranked-list').textContent(),/Dusky Warbler/);
  assert.match(await mock.locator('#assistantResults .pa-data summary').textContent(),/45 entries/);
  assert.equal(await mock.locator('#assistantResults .pa-bird-row').count(),45);
  assert.match(await submit('Names of the birds found in Sonitpur, Assam'),/Analysis complete/);
  assert.deepEqual(await mock.locator('#assistantResults .pa-metrics strong').allTextContents().then(x=>x.slice(0,2)),['137,373','530']);
  assert.match(await mock.locator('#assistantResults .pa-resulthead').textContent(),/Sonitpur district, Assam/);
  assert.equal(await mock.locator('#assistantResults .pa-data').getAttribute('open'),'');
  for(const prompt of ['Name the birds found in Sonitpur, Assam','Sonitpur, Assam: avifauna checklist','Could I get the names of birds documented in Sonitpur, Assam?','Birds that occur in Sonitpur, Assam — name them']){
   assert.match(await submit(prompt),/Analysis complete/,prompt);
   assert.deepEqual(await mock.locator('#assistantResults .pa-metrics strong').allTextContents().then(x=>x.slice(0,2)),['137,373','530'],prompt);
   assert.equal(await mock.locator('#assistantResults .pa-data').getAttribute('open'),'',prompt);
  }
  assert.equal(calls,beforeChecklistCalls);
  next='quota';assert.match(await submit('Differences between grebes and ducks'),/quota or rate limit/);assert.equal(calls,3);
  assert.match(await submit('What is AviList?'),/documented methods/);assert.equal(calls,3);
  next='scholarly';await submit('Research published population trends of Black Bulbul');assert.equal(calls,4);
  assert.deepEqual(lastRequest.taxa,[{name:'Black Bulbul',sci:'Hypsipetes leucocephalus'}]);
  assert.match(await mock.locator('#assistantResults').textContent(),/journal abstract/);
  assert.equal(await mock.locator('#assistantResults .pa-research-source a').nth(0).getAttribute('href'),'https://europepmc.org/article/MED/987654');
  assert.equal(await mock.locator('#assistantResults .pa-research-source a').nth(1).getAttribute('href'),'https://doi.org/10.1234/example.2');
  next='gap';await submit('Find published studies on Black Bulbul population trends in Assam');assert.equal(calls,5);
  assert.match(await mock.locator('#assistantResults').textContent(),/does not prove that no studies exist/);
  assert.match(await mock.locator('#assistantResults').textContent(),/Species background · not journal evidence/);
  assert.equal(await mock.locator('#assistantResults .pa-inline-source').count(),0);
  next='incomplete';await submit('Research published population trends of Black Bulbul');assert.equal(calls,6);
  assert.match(await mock.locator('#assistantResults').textContent(),/scholarly search was incomplete/);
  assert.equal(await mock.locator('#assistantResults .pa-research-source').count(),0);
  console.log('PASS: modern scholarly identifiers, catalogue binomial hints and honest literature gaps');
  console.log('PASS: key-free local-first routing, cited research, reviewed query and quota fallback');
  await mock.locator('#assistantDialog .close').click();
  await mock.locator('#scope').click();
  await mock.locator('#areaDistrictsTab').click();
  await mock.locator('#districtState').selectOption('1');
  await mock.locator('#districtChoice').selectOption({label:'Sonitpur'});
  await mock.locator('#applyDistrict').click();
  await until(async()=>await mock.locator('#reports').textContent()==='137,373','Sonitpur district map reports',60000);
  assert.match(await mock.locator('#scope').textContent(),/Sonitpur/);
  await mock.locator('#assistantOpen').click();
  await submit('Birds in Sonitpur district');
  assert.equal(await mock.locator('#assistantResults .pa-metrics strong').first().textContent(),'137,373');
  assert.equal(await mock.locator('#assistantResults .pa-metrics strong').nth(1).textContent(),'530');
  await mock.locator('#assistantResults').getByRole('button',{name:'Show on map',exact:true}).click();
  await until(async()=>await mock.locator('#reports').textContent()==='137,373','district assistant map handoff');
  console.log('PASS: Sonitpur selector, district query, exact report totals, radius follow-up and map handoff');
  await mock.close();
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});
