const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),zlib=require('node:zlib'),path=require('node:path');
const web=process.env.PREVIEW_WEB||path.join(__dirname,'../web');
const P=require(path.join(path.resolve(web),'assistant-core.js'));
const D=require(path.join(path.resolve(web),'districts.js'));
const html=fs.readFileSync(path.join(web,'index.html'),'utf8'),d=JSON.parse(html.match(/<script type="application\/json" id="data">([\s\S]*?)<\/script>/)[1]);
d.birds.forEach((b,i)=>b.id=i);
const source=html.slice(html.indexOf('function decode(encoded)'),html.indexOf('async function loadData()'));
const yearSource=html.slice(html.indexOf('function decodeYears(encoded)'),html.indexOf('async function loadYearIndex()'));
const aggregate=html.slice(html.indexOf('function periodOK(m,i)'),html.indexOf('let baseLayer;'));
const rad=x=>x*Math.PI/180;
function distance(p,[lat,lng]){const a=Math.sin(rad(lat-p.lat)/2)**2+Math.cos(rad(p.lat))*Math.cos(rad(lat))*Math.sin(rad(lng-p.lng)/2)**2;return 6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));}
const ctx={d,PokkhiDistricts:D,pako:{ungzip:x=>zlib.gunzipSync(x)},atob:x=>Buffer.from(x,'base64').toString('binary'),map:{options:{crs:{latLngToPoint:()=>({x:0,y:0})}},distance},L:{latLng:(lat,lng)=>({lat,lng})},counts:new Uint32Array(d.birds.length),hist:new Uint32Array(12),visible:[],radius:{value:10},state:{},b:null,selectedCounts:null};
ctx.includesState=i=>!!(ctx.state.mask&(1<<i));
vm.createContext(ctx);vm.runInContext(source+'\n'+yearSource+'\n'+aggregate,ctx);
const aliasData=html.match(/const clementsAliases=(\{.*?\});/s)[1];
const taxCode=html.slice(html.indexOf('const nameDisplayKey='),html.indexOf('const displaced='));
vm.runInContext('const clementsAliases='+aliasData+'; const clementsIncludes={}; const fmt=n=>n.toLocaleString("en-US"); '+taxCode+'; this.whistlingView=whistlingView; this.displayClementsAlias=displayClementsAlias; this.taxonomyLabel=taxonomyLabel; this.taxonomyNote=taxonomyNote;',ctx);
const parts=prefix=>Array.from({length:4},(_,i)=>fs.readFileSync(path.join(web,prefix+'-5-'+i+'.txt'),'utf8')).join('');
ctx.data=ctx.decode(parts('points'));ctx.years=ctx.decodeYears(parts('years'));
const birds=d.birds,states=d.states,data=ctx.data,years=ctx.years,opts={birds,states,aliases:x=>x.aliases,resolvePlace:async p=>({name:p,lat:26.6333,lng:92.8})};
function run(q){return P.analyse(q,{birds,states,data,years,distance});}
function original(q){
 ctx.state={mode:q.ids?.length===1?'bird':'explore',mask:q.mask,district:q.district,pt:q.pt,month:q.month};ctx.b=q.ids?.length===1?birds[q.ids[0]]:null;ctx.radius.value=q.radius;
 const full=q.start===P.MIN&&q.end===P.MAX;
 ctx.selectedCounts=full?null:Uint32Array.from({length:years.offsets.length-1},(_,j)=>{let n=0;for(let k=years.offsets[j];k<years.offsets[j+1];k++){const y=years.year[k]+1802;if(y>=q.start&&y<=q.end)n+=years.amount[k]}return n});
 return ctx.aggregate();
}
(async()=>{
 const base=run(P.blank());assert.equal(base.total,3032579);assert.equal(base.nSpecies,947);assert.equal(base.locations,17458);assert.equal(base.total,original(P.blank()));
 for(const question of P.examples){
  const q=await P.parse(question,opts),r=run(q);
  const expected=q.ids?.length>1?q.ids.reduce((n,id)=>n+original({...q,ids:[id]}),0):original(q);
  assert.equal(r.total,expected,question);
  assert.equal(r.rows.reduce((n,r)=>n+r.reports,0)+r.unknown,r.total);
  assert.match(P.csv(r,birds,states),/10\.15468\/dl\.htsx8w/);
  assert.match(P.svg(r,birds,states),/CC BY-NC 4\.0/);
  console.log(question,'=>',r.total,'reports;',r.nSpecies,'species');
 }
 const warblers=await P.parse('Tell me about Warblers of Assam',opts);
 assert.equal(warblers.group,'Warblers (English-name group)');assert.ok(warblers.ids.length>5);assert.ok(warblers.ids.every(id=>/\bwarbler\b/i.test(birds[id].name)));
 assert.equal(warblers.mask,1<<states.indexOf('Assam'));assert.ok(run(warblers).total>0);
 const district=await P.parse('Hornbill records in Sonitpur, Assam',opts);assert.equal(district.mask,1<<states.indexOf('Assam'));assert.ok(district.district);assert.equal(district.pt,null);assert.equal(district.group,'Bucerotidae (family group)');
 assert.equal(D.catalogue.length,119);
 assert.equal(new Set(D.catalogue.map(d=>d.state)).size,8);
 await D.load(district.district);
 const dr=run(district);assert.ok(dr.total>0);assert.equal(dr.total,district.ids.reduce((n,id)=>n+original({...district,ids:[id]}),0));
 const allDistrict=await P.parse('Birds in Sonitpur district, Assam',opts);assert.equal(allDistrict.district,district.district);
 const ar=run(allDistrict);assert.equal(ar.total,original(allDistrict));assert.ok(ar.total>=dr.total);
 const annualDistrict={...district,chart:'year',start:2000,end:2025};assert.equal(run(annualDistrict).total,district.ids.reduce((n,id)=>n+original({...annualDistrict,ids:[id]}),0));
 const explicitCircle=await P.parse('Hornbills within 20 km of Sonitpur, Assam',opts);assert.equal(explicitCircle.radius,20);assert.equal(explicitCircle.district,null);assert.ok(explicitCircle.pt);
 assert.equal(D.resolve('Tezpur'),null);assert.equal(D.resolve('Sonitpur district of Assam').id,district.district);
 await assert.rejects(()=>P.parse('Birds in Nonexistent district, Assam',opts));
 for(const state of D.states){const entry=D.catalogue.find(x=>D.states[x.state]===state);await D.load(entry.id);assert.equal(D.geometry(entry.id).type,'MultiPolygon');}
 assert.match(P.csv(dr,birds,states),/2021 boundary/);assert.match(P.csv(dr,birds,states),/ODbL/);
 console.log('DISTRICT VERIFIED:',D.label(district.district),'hornbills',dr.total,'reports',dr.nSpecies,'species, all birds',ar.total,'reports',ar.nSpecies,'species');
 if(process.env.SITE_DUMP)fs.writeFileSync(process.env.SITE_DUMP,JSON.stringify(data.sites.map(s=>[s.st,s.lat,s.lng,s.start,s.end,Array.from(data.amount.slice(s.start,s.end)).reduce((a,b)=>a+b,0)])));
 
 // Preserve records and taxon IDs; only a single selected species view aggregates
 // the historical group for the whistling-thrush split.
 const yellow=birds.find(x=>x.sci==='Myophonus flavirostris'),blue=birds.find(x=>x.sci==='Myophonus caeruleus sensu lato'),chinese=birds.find(x=>x.sci==='Myophonus caeruleus');
 assert.equal(yellow.count,229);assert.equal(blue.count,14862);assert.equal(chinese.count,0);
 const view=ctx.whistlingView(yellow);assert.equal(view.count,15091);assert.equal(view.states.reduce((a,b)=>a+b,0),15091);
 assert.equal(yellow.count,229);assert.equal(blue.count,14862);
 const yellowQuery=await P.parse('Reports by year for Yellow-billed Whistling Thrush',opts);
 assert.deepEqual(yellowQuery.ids,[yellow.id,blue.id]);const yellowResult=run(yellowQuery);assert.equal(yellowResult.total,15091);assert.equal(yellowResult.nSpecies,1);assert.equal(yellowResult.groups,1);assert.equal(yellowResult.series.length,2);
 assert.match(P.csv(yellowResult,birds,states),/Historical report identifications remain unchanged/);
 assert.deepEqual((await P.parse('Reports by year for Blue Whistling Thrush (pre-split group)',opts)).ids,[blue.id]);
 assert.equal(run(await P.parse('Chinese Whistling Thrush',opts)).total,0);
 ctx.state={mode:'bird',mask:255,district:null,pt:null,month:-1};ctx.b=view;ctx.selectedCounts=null;assert.equal(ctx.aggregate(),15091);
 assert.equal(ctx.counts[yellow.id],229);assert.equal(ctx.counts[blue.id],14862);
 const filter=await P.parse('Reports by year for Yellow-billed Whistling Thrush in Assam from 2015 to 2025',opts);
 assert.equal(run(filter).total,filter.ids.reduce((n,id)=>n+original({...filter,ids:[id]}),0));
 for(const name of ['Grey Heron','Indian Pond Heron','Black-headed Shrike-babbler','Brown-flanked Bush Warbler','Golden-naped Finch']){const b=birds.find(x=>x.name===name);assert.ok(b);assert.equal(ctx.displayClementsAlias(b),'',name);}
 assert.equal(ctx.displayClementsAlias(birds.find(x=>x.name==='Rock Dove')),'Rock Pigeon');
 assert.match(ctx.taxonomyLabel(yellow),/pre-split group/);
 assert.match(ctx.taxonomyNote(yellow),/14,862/);
 console.log('PASS: historical thrush display only, original records and counts retained, redundant aliases hidden.');
 const q={...P.blank(),chart:'year'};
 const annual=run(q);assert.equal(annual.total,base.total);assert.equal(annual.unknown,970);
 // A population graph request must produce the exact available report series,
 // not a fabricated abundance trend, and must work without any cloud request.
 const black=birds.findIndex(x=>x.name==='Black Bulbul'),red=birds.findIndex(x=>x.name==='Red-vented Bulbul');
 assert.ok(black>=0&&red>=0);
 for(const question of ['Provide a graph of population trend of black bulbul','What is the population trend of Black Bulbul?','How has the population of Black Bulbul changed over time?']){
  const trend=await P.parse(question,opts),result=run(trend);
  assert.equal(trend.populationProxy,true,question);assert.equal(trend.chart,'year');assert.deepEqual(trend.ids,[black]);
  assert.equal(result.total,14889);assert.equal(result.total,original(trend));assert.equal(result.rows.reduce((n,r)=>n+r.reports,0)+result.unknown,result.total);
  assert.match(P.csv(result,birds,states),/instead of a population or abundance estimate/);assert.match(P.svg(result,birds,states),/<polyline/);assert.ok(P.annualSummary(result).peak.reports>0);
 }
 const scoped=await P.parse('Graph the Black Bulbul population trend in Assam from 2010 to 2025',opts);assert.equal(scoped.mask,1<<states.indexOf('Assam'));assert.equal(scoped.start,2010);assert.equal(scoped.end,2025);assert.equal(run(scoped).total,original(scoped));
 const recent=await P.parse('Plot Black Bulbul sightings over time for the last 10 years',opts);assert.equal(recent.start,2016);assert.equal(recent.end,2025);assert.equal(recent.relativeYears,10);assert.equal(run(recent).total,original(recent));
 for(const question of ['Year-wise report counts for Black Bulbul','Graph the annual sightings of Black Bulbul in Assam','Show graph of reports of Black Bulbul by year','What is the trend of Black Bulbul']){const query=await P.parse(question,opts);assert.deepEqual(query.ids,[black]);assert.equal(query.chart,'year');}
 const reporting=await P.parse('Reporting trends in Assam',opts);assert.equal(reporting.ids,null);assert.equal(reporting.chart,'year');assert.equal(reporting.mask,1<<states.indexOf('Assam'));
 const compare=await P.parse('Compare Black Bulbul with Red-vented Bulbul over time in Assam',opts),compared=run(compare);
 assert.deepEqual(compare.ids,[black,red]);assert.equal(compared.series.length,2);assert.equal(compared.total,compare.ids.reduce((n,id)=>n+original({...compare,ids:[id]}),0));
 for(let i=0;i<compared.rows.length;i++)assert.equal(compared.rows[i].reports,compared.series.reduce((n,s)=>n+s.values[i],0));
 assert.equal(compared.unknown,compared.series.reduce((n,s)=>n+s.unknown,0));assert.match(P.csv(compared,birds,states),/Black Bulbul reports/);assert.match(P.svg(compared,birds,states),/Red-vented Bulbul/);
 for(const question of ['Predict population trend of Black Bulbul','Population of Black Bulbul','Population trend in Assam','Graph habitat trend near Tezpur','Population trend of Black Bulbul percentage change'])await assert.rejects(()=>P.parse(question,opts),question);
 console.log('PASS: population request translated into actual Black Bulbul report series; exact multi-species comparisons and date scopes.');
 for(const month of [0,5,11,12,13,14,15]){const filter={...P.blank(),month,chart:'month',start:2020,end:2025};assert.equal(run(filter).total,original(filter));}
 for(const query of ['How many endangered birds in Assam','birds in Assam 2026','birds within 100 km of Tezpur','birds within -10 km of Tezpur','birds in Assam from 2025 to 2020','Fancy Mystery Bird in Assam'])await assert.rejects(()=>P.parse(query,opts),query);
 assert.equal((await P.parse('Reports in Assam since 2015',opts)).end,2025);
 assert.match(P.faq('What is AviList?'),/AviList/);
 const {default:worker,searchTerms,validateResearch}=await import('./worker.mjs');
 assert.deepEqual(searchTerms('Differences between grebes and herons'),['grebes','herons']);
 const limiter={limit:async()=>({success:true})};
 const env={ALLOWED_ORIGINS:'http://localhost:8765',CONFIRM_WORKERS_FREE:'yes',IP_LIMIT:limiter,SERVICE_LIMIT:limiter,AI:{run:async()=>({response:'{"suggestion":"Birds in Assam"}'})}};
 const request=(question='Find bird reports in Assam',origin='http://localhost:8765')=>new Request('https://test.workers.dev/ask',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({question})});
 assert.equal((await worker.fetch(request(),{...env,CONFIRM_WORKERS_FREE:'no'})).status,503);
 assert.equal((await worker.fetch(request(undefined,'https://evil.example'),env)).status,403);
 assert.equal((await worker.fetch(request(),{...env,IP_LIMIT:null})).status,503);
 assert.equal((await worker.fetch(request(),{...env,IP_LIMIT:{limit:async()=>({success:false})}})).status,429);
 assert.equal((await worker.fetch(request('https://example.com'),env)).status,400);
 const ok=await worker.fetch(request(),env);assert.equal(ok.status,200);assert.equal((await ok.json()).suggestion,'Birds in Assam');
 assert.equal((await worker.fetch(request(),{...env,AI:{run:async()=>{throw Error('3036 quota')}}})).status,429);
 const realFetch=global.fetch,queries=[];
 try{
  global.fetch=async url=>{const u=new URL(url);assert.equal(u.hostname,'en.wikipedia.org');const term=u.searchParams.get('gsrsearch');queries.push(term);
   return Response.json({query:{pages:[{pageid:term==='grebes'?12:34,title:term==='grebes'?'Grebe':'Heron',extract:term==='grebes'?'Grebes are aquatic diving birds. Their lobed toes and legs positioned far back assist swimming and diving.':'Herons are long-legged wading birds, often with long necks, that commonly forage in shallow water.'}]}});
  };
  const researched=await worker.fetch(request('Differences between grebes and herons'),{...env,AI:{run:async(model,args)=>{
    const payload=JSON.parse(args.messages[1].content);assert.equal(payload.mode,'web research');assert.equal(payload.evidence.length,2);assert.equal(model,'@cf/openai/gpt-oss-120b');assert.equal(args.response_format.type,'json_object');
    return {response:JSON.stringify({research:[{text:'Grebes dive and have toes adapted to swimming.',refs:[1]},{text:'Herons usually wade in shallow water with long legs.',refs:[2]}]})};
  }}});
  assert.equal(researched.status,200);const ans=await researched.json();assert.equal(ans.research.length,2);assert.deepEqual(ans.sources.map(x=>x.url),['https://en.wikipedia.org/?curid=12','https://en.wikipedia.org/?curid=34']);assert.deepEqual(queries,['grebes','herons']);
  assert.equal(validateResearch({research:[{text:'Unsupported',refs:[3]}]},[{title:'Grebe'}]),null);
  const invalid=await worker.fetch(request('Differences between grebes and herons'),{...env,AI:{run:async()=>({response:'{"research":[{"text":"Unsupported","refs":[9]}]}'})}});const fallback=await invalid.json();assert.equal(fallback.mode,'source_excerpts');assert.deepEqual(fallback.research.map(x=>x.heading),['Grebe','Heron']);
  global.fetch=async url=>{
   const u=new URL(url);
   if(u.hostname==='en.wikipedia.org')return Response.json({query:{pages:[{pageid:88,title:'Black Bulbul',extract:'The black bulbul is an Asian bird species. The article describes its habitat and distribution.'}]}});
   assert.equal(u.hostname,'www.ebi.ac.uk');
   assert.match(u.searchParams.get('query'),/black bulbul/i);assert.match(u.searchParams.get('query'),/population/i);
   return Response.json({resultList:{result:[{pmcid:'PMC12345',pubYear:'2025',title:'Monitoring Black Bulbul populations',abstractText:'This fictional test abstract concerns a Black Bulbul bird population monitored over two seasons. It provides no Northeast Indian population estimate.'}]}});
  };
  const paper=await worker.fetch(request('Research published population trends of Black Bulbul (Hypsipetes leucocephalus)'),{...env,AI:{run:async(model,args)=>{
   assert.equal(model,'@cf/openai/gpt-oss-120b');const evidence=JSON.parse(args.messages[1].content).evidence;assert.match(evidence[0].title,/Monitoring Black Bulbul/);
   return {choices:[{message:{content:JSON.stringify({research:[{text:'No Northeast Indian population estimate is established by this study.',refs:[1]}]})}}]};
  }}});assert.equal(paper.status,200);assert.equal((await paper.json()).sources[0].url,'https://europepmc.org/articles/PMC12345');
  global.fetch=async()=>new Response('Unavailable',{status:503});
  const split=await worker.fetch(request('Why was Blue Whistling Thrush split into two species?'),{...env,AI:{run:async(model,args)=>{const ev=JSON.parse(args.messages[1].content).evidence;assert.equal(ev.length,1);assert.match(ev[0].title,/Clements Checklist/);return {response:{research:[{text:'The 2026 split recognised two species.',refs:[1]}]}};}}});
  assert.equal(split.status,200);assert.match((await split.json()).sources[0].url,/birds.cornell.edu/);
  global.fetch=async()=>new Response('Unavailable',{status:503});const unavailable=await worker.fetch(request('Differences between grebes and herons'),{...env,AI:{run:async()=>{throw Error('must not infer without web evidence')}}});assert.equal(unavailable.status,422);
 }finally{global.fetch=realFetch;}
 console.log('PASS: actual report totals, exports, free-tier guard, no-key access, web retrieval, citation validation and fail-closed research.');
})().catch(e=>{console.error(e);process.exit(1)});
