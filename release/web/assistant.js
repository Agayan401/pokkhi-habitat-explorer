/* Conversational bridge to Explorer data and optional AI. */
(function(){
 'use strict';
 const P=globalThis.PokkhiAssistant,K=globalThis.PokkhiKnowledge;
 const $a=id=>document.getElementById(id);
 const dialog=$a('assistantDialog'), question=$a('assistantQuestion'), runButton=$a('assistantRun'), historyBox=$a('assistantHistory'), messages=$a('assistantMessages'), welcome=$a('assistantWelcome');
 let results=null,status=null,activeTurn=null;
 const add=(parent,tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;parent.append(node);return node;};
 const btn=(parent,label,fn,cls)=>{const n=add(parent,'button',label,cls);n.type='button';n.onclick=fn;return n;};
 const names=x=>[...relatedNames(x),...regionalFor(x).slice(0,2)];
 let revision=0,last=null,placePromise,busy=false,activeAbort=null,chatMemory=[];
 const current=()=>({...P.blank(),ids:state.mode==='bird'&&b?(b.reportIds||[b.id]):null,mask:state.mask,district:state.district,pt:state.pt?{lat:state.pt.lat,lng:state.pt.lng}:null,place:state.place||'',radius:+radius.value,start:state.start,end:state.end,month:state.month});
 function announce(message){if(status)status.textContent=message;}
 function disable(value){
  busy=value;runButton.disabled=value;$a('assistantCurrent').disabled=value;
  if(status)status.dataset.busy=String(value);
  for(const control of historyBox.querySelectorAll('button,select'))control.disabled=value;
 }
 function resizeInput(){question.style.height='auto';question.style.height=Math.min(96,Math.max(39,question.scrollHeight))+'px';}
 function scrollTurn(turn=activeTurn){
  if(!turn||!dialog.open)return;
  requestAnimationFrame(()=>{messages.scrollTop+=turn.getBoundingClientRect().top-messages.getBoundingClientRect().top-10;});
 }
 function beginTurn(text,reuse=false){
  if(reuse&&activeTurn&&results){results.replaceChildren();return;}
  if(status){status.removeAttribute('id');status.setAttribute('aria-live','off');status.removeAttribute('role');}
  if(results)results.removeAttribute('id');
  welcome.hidden=true;
  activeTurn=add(historyBox,'article',undefined,'pa-turn');
  const user=add(activeTurn,'div',text,'pa-user');user.setAttribute('aria-label','You: '+text);
  const assistant=add(activeTurn,'div',undefined,'pa-assistant');
  const avatar=add(assistant,'img',undefined,'pa-avatar');avatar.src='logo.webp';avatar.alt='';avatar.width=32;avatar.height=32;
  const response=add(assistant,'div',undefined,'pa-response');add(response,'div','Pokkhi','pa-speaker');
  status=add(response,'div','','pa-status');status.id='assistantStatus';status.setAttribute('role','status');status.setAttribute('aria-live','polite');
  results=add(response,'div',undefined,'pa-results');results.id='assistantResults';results.setAttribute('aria-label','Assistant results');
  // Bound memory for very large report checklists; preserve the latest 20 exchanges.
  while(historyBox.children.length>20)historyBox.firstElementChild.remove();
  scrollTurn();
 }
 function resetChat(){
  ++revision;activeAbort?.abort();activeAbort=null;disable(false);
  historyBox.replaceChildren();results=null;status=null;activeTurn=null;last=null;chatMemory=[];planCache.clear();welcome.hidden=false;
  question.value='';resizeInput();messages.scrollTop=0;question.focus();
 }
 function followup(text){
  const t=P.norm(text).replace(/[?.!]+$/,'');
  let m=t.match(/^(?:(?:now |show (?:this |it |these reports )?|group (?:this |it )?|plot (?:this |it |these reports )?))?by (year|month|state|bird|species)$/);
  if(!m&&/^(?:now )?(?:show|plot|graph) (?:it|this|these reports) over time$/.test(t))m=['','year'];
  const date=t.match(/^(?:same for |what about |now in |now for |now show |show (?:it |this )?(?:from |for )?|from |between |in |for )(\d{4})(?:\s+(?:to|through|and|\s)\s*(\d{4}))?$/);
  const since=t.match(/^(?:now |show (?:it |this )?)?(?:since|from) (\d{4})(?: onward| onwards| to date)?$/);
  const recent=t.match(/^(?:(?:now |show (?:it |this )?)(?:for |in |over )?|for |in |over )?(?:the )?(?:last|latest|past) (\d{1,3}) (?:available )?years$/);
  const scope=t.match(/^(?:same for |what about |now in |now for |in |for )(.+)$/);
  const stateIdx=scope?d.states.findIndex(x=>P.norm(x)===scope[1]):-1;
  const district=scope&&stateIdx<0?PokkhiDistricts.resolve(scope[1]):null;
  const comparison=t.match(/^(?:now )?compare (?:it |this |that |this bird )?(?:with|to) (.+)$/);
  let taxon=null;
  if(!date&&!since&&!recent&&stateIdx<0&&!district&&(scope||comparison)){
   try{const resolved=P.resolveTaxon((comparison||scope)[1],d.birds,names);if(resolved.ids)taxon=resolved;}
   catch(e){if(comparison||/ambiguous/.test(e.message))throw e;}
  }
  const top=t.match(/^(?:show |only |now )?top (\d+)$/);
  // Radius-only follow-ups retain the previous bird, place, state and dates.
  if(/(?:^|\s)-\d+\s*(?:km|kilomet)/i.test(text))throw Error('Use a positive radius between 1 and 50 km.');
  const radiusChange=t.match(/^(?:(?:please )?(?:search|look|find|show(?: me)?|check|change|set|increase|decrease|expand|reduce|extend|use|now|try|make it)(?:\s+(?:it|the search|the radius|radius|area|search area|to|within|in|a|of|around|by))*\s+)?(?:within\s+|radius\s+(?:of\s+|to\s+)?)?(\d+)\s*(?:km|kilometres?|kilometers?)(?:\s+(?:radius|circle|around it))?$/);
  if(!m&&!date&&!since&&!recent&&stateIdx<0&&!district&&!taxon&&!top&&!radiusChange)return null;
  if(!last){
   if(taxon&&!comparison)return P.validate({...P.blank(),...taxon},d.birds);
   if(radiusChange&&current().pt)return P.validate({...current(),radius:+radiusChange[1]},d.birds);
   if(radiusChange)throw Error('Which place should I search within '+radiusChange[1]+' km of? Enter a place name or pin it on the map first.');
   throw Error('Ask about a bird or an area first so I know what to change.');
  }
  const q={...last.q,ids:last.q.ids?.slice()??null,pt:last.q.pt?{...last.q.pt}:null};
  if(m)q.chart=['bird','species'].includes(m[1])?'species':m[1];
  if(date||since){q.start=+(date||since)[1];q.end=since?P.MAX:+(date[2]||date[1]);delete q.relativeYears;}
  if(recent){const n=+recent[1];if(n<1||n>P.MAX-P.MIN+1)throw Error('Choose between 1 and '+(P.MAX-P.MIN+1)+' available years.');q.start=P.MAX-n+1;q.end=P.MAX;q.relativeYears=n;}
  if(stateIdx>=0){
   q.mask=1<<stateIdx;q.district=null;q.pt=null;q.place='';q.habitat=false;
  }
  if(district){q.district=district.id;q.mask=1<<district.state;q.pt=null;q.place='';q.habitat=false;}
  if(taxon){
   delete q.knowledge;delete q.traitProfile;delete q.interpretedQuery;
   if(comparison){if(!q.ids||(q.ids.length!==1&&!P.isWhistlingView(q.ids,d.birds))||(taxon.ids.length!==1&&!P.isWhistlingView(taxon.ids,d.birds)))throw Error('Choose two individual birds to compare.');q.ids=[...new Set([...q.ids,...taxon.ids])];q.group='';q.inferredNames=[...(q.inferredNames||[]),...(taxon.inferredNames||[])];}
   else Object.assign(q,taxon);
  }
  if(top){q.chart='species';q.top=+top[1];}
  if(radiusChange){if(q.district&&!q.pt)throw Error('A district-wide search has no centre. Specify a place, for example “Hornbills within 20 km of Tezpur”, or pin a location on the map.');if(!q.pt){const pin=current();if(pin.pt){q.pt=pin.pt;q.place=pin.place;}else throw Error('Which place should I search within '+radiusChange[1]+' km of? Enter a place name or pin it on the map first.');}q.radius=+radiusChange[1];}
  return P.validate(q,d.birds);
 }
 async function loadAssistantPlaces(){
  if(!gazetteer){
   if(!placePromise)placePromise=getFile('gazetteer.json').then(s=>{
    const items=JSON.parse(s);for(const item of items)item.push(cleanPlace(item[0]));if(!gazetteer)gazetteer=items;return gazetteer;
   }).finally(()=>{placePromise=null});
   await placePromise;
  }
  return gazetteer.map(([name,lat,lng,code])=>({name,lat,lng,state:placeStates.indexOf(code)}));
 }
 async function lookupPlace(input){
  const parts=input.match(/^(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)$/);
  if(parts){const lat=+parts[1],lng=+parts[2];if(!validPair(lat,lng))throw Error('Coordinates must be in the Explorer study range.');return {lat,lng,name:lat+', '+lng};}
  await loadAssistantPlaces();
  let q=P.norm(input),st=-1;
  // Optional state suffix resolves genuine duplicate place names.
  for(let i=0;i<d.states.length;i++){
   const name=P.norm(d.states[i]);if(q.endsWith(', '+name)){st=i;q=q.slice(0,-name.length-2).trim();break;}
  }
  const exact=gazetteer.filter(x=>P.norm(x[0])===q&&(st<0||placeStates.indexOf(x[3])===st));
  if(exact.length!==1){
   if(exact.length)throw Error('More than one place has this name. Add a state or use coordinates: '+exact.slice(0,5).map(x=>x[0]+', '+(d.states[placeStates.indexOf(x[3])]||'')+' ('+x[1]+', '+x[2]+')').join('; ')+'.');
   const options=gazetteer.filter(x=>P.norm(x[0]).includes(q)).slice(0,5).map(x=>x[0]);
   throw Error('No exact local place match for "'+input+'". '+(options.length?'Try '+options.join(', ')+'. ':'')+'You can pin a place on the map and use the current selection.');
  }
  const [name,lat,lng,code]=exact[0];
  return {name:name+', '+(d.states[placeStates.indexOf(code)]||'Northeast India'),lat,lng,stateIndex:placeStates.indexOf(code),stateExplicit:st>=0};
 }
 const options=()=>({birds:d.birds,states:d.states,aliases:names,resolvePlace:lookupPlace,current:current()});
 function guideLink(parent,section,label){btn(parent,label,()=>closeDialog(()=>guide(section),true),'link');}
 function verifiedAlternatives(text){
  const phrase=' '+P.norm(text).replace(/[?.!,;:()[\]]/g,' ').replace(/\s+/g,' ')+' ';
  const matches=d.birds.flatMap((bird,id)=>[bird.name,bird.sci].map(P.norm).filter(n=>n.length>4&&phrase.includes(' '+n+' ')).map(n=>({id,n})));
  const longest=matches.filter(x=>!matches.some(y=>y.id!==x.id&&y.n.length>x.n.length&&(' '+y.n+' ').includes(' '+x.n+' ')));
  const ids=[...new Set(longest.map(x=>x.id))];
  if(!ids.length||ids.length>3)return false;
  const actions=add(results,'div',undefined,'pa-disclosure-body');
  add(actions,'p','You can still explore these verified records across Northeast India (all dates):','pa-note');
  const choices=add(actions,'div',undefined,'pa-actions');
  for(const id of ids)btn(choices,d.birds[id].name+' · annual reports',()=>execute({...P.blank(),ids:P.expandWhistling([id],d.birds),chart:'year'},{label:'Annual reports for '+d.birds[id].name+' in Northeast India'}),'pa-secondary');
  return true;
 }
 function contextualResearch(text){
  if((last?.q.ids?.length!==1&&!P.isWhistlingView(last?.q.ids,d.birds))||!/(?:\bits\b|\bit\b|\bthis bird\b|\bthat species\b)/i.test(text))return text;
  const name=d.birds[last.q.ids[0]].name;
  // The user explicitly refers to that bird. Never add a previous location,
  // pin, private information, or the contents of earlier messages to web queries.
  return text.replace(/\bits\b/gi,name+'\'s').replace(/\b(?:it|this bird|that species)\b/gi,name);
 }
 function download(name,blob){
  const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
 }
 async function png(svg){
  const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
  try{
   const img=new Image();await new Promise((resolve,reject)=>{img.onload=resolve;img.onerror=()=>reject(Error('PNG rendering is unavailable. Download SVG instead.'));img.src=url;});
   const c=document.createElement('canvas');c.width=img.naturalWidth*2;c.height=img.naturalHeight*2;
   c.getContext('2d').drawImage(img,0,0,c.width,c.height);
   const image=await new Promise(resolve=>c.toBlob(resolve,'image/png'));if(!image)throw Error('PNG encoding failed. Download SVG instead.');
   download('pokkhi-report-figure.png',image);
  } finally{URL.revokeObjectURL(url);}
 }
 async function applyMap(q){
  if(busy)return;
  if(q.ids&&q.ids.length!==1&&!P.isWhistlingView(q.ids,d.birds)){announce('The existing map supports one bird at a time. Select an individual species in the table to map it.');return;}
  const token=revision;
  try{
   announce('Preparing map filters…');
   if(q.district)await PokkhiDistricts.load(q.district);
   const next=q.start===P.MIN&&q.end===P.MAX?null:await yearRange(q.start,q.end);
   if(token!==revision||!dialog.open)return;
   closeDialog(()=>{
    state.mask=q.mask;state.district=q.district||null;state.areaChosen=q.mask!==255||!!q.district;state.pt=q.pt?L.latLng(q.pt.lat,q.pt.lng):null;state.place=q.place||'';radius.value=String(q.radius);
    state.start=q.start;state.end=q.end;state.month=q.month;selectedCounts=next;state.dots=true;repinReady=false;setPicking(false);clearLocal();
    if(q.ids)choose(P.isWhistlingView(q.ids,d.birds)?d.birds.find(x=>x.sci==='Myophonus flavirostris'):d.birds[q.ids[0]]);else go('explore');
    if(q.habitat&&state.pt){summaryView='habitat';syncSummary();}
    $a('mapPanel').scrollIntoView({block:'nearest'});
   },true);
  }catch(e){announce('Map filters could not be applied. Your current map is unchanged.');}
 }
 function renderAreaRanking(r){
  last=r;results.replaceChildren();
  const q=r.q,metric=r.metric==='species'?'recorded species':'mapped reports',unit=r.unit==='place'?'named places':r.unit==='district'?'districts':'states';
  const scope=P.scopeLabel(q,d.states),title=add(results,'div',undefined,'pa-resulthead');
  add(title,'h3','Geographic ranking · '+metric);
  add(title,'p',scope+' · '+P.dateLabel(q));
  add(title,'small',P.taxLabel(q,d.birds)+' · '+(r.unit==='place'?q.radius+' km around each named place':r.unit==='district'?'2021 district boundaries':'State boundaries'));
  const note=add(results,'div',undefined,'pa-answer'),best=r.rows[0];
  if(best){
   const ties=r.rows.filter(row=>row[r.metric]===best[r.metric]);
   add(note,'p',(ties.length>1?'Joint '+(q.rankingOrder==='asc'?'lowest':'highest')+': ':'')+best.label+' has '+P.format(best[r.metric])+' '+metric+(r.unit==='place'?' within '+q.radius+' km of its mapped centre':'')+(ties.length>1?' (tied with '+(ties.length-1)+' other '+(ties.length===2?'area':'areas')+')':', the '+(q.rankingOrder==='asc'?'lowest':'highest')+' among '+unit+' evaluated')+'.');
   if(r.metric==='species')add(note,'p','Each accepted species is counted once per area, regardless of how many reports it has. Historical taxonomic groups are excluded from the species count.');
  }else add(note,'p','No areas have matching '+metric+' for these filters. This does not establish absence.');
  add(note,'small',P.format(r.covered)+' of '+P.format(r.candidates)+' candidate '+unit+' have matching records.');
  const actions=add(results,'div',undefined,'pa-actions');
  if(r.unit==='place'&&!q.district&&!q.pt)btn(actions,'Compare districts instead',()=>execute({...q,areaUnit:'district'},{label:'Compare districts by '+metric}));
  if(r.unit==='district')btn(actions,'Compare named places instead',()=>execute({...q,areaUnit:'place'},{label:'Compare named places by '+metric}));
  if(r.unit!=='state'&&!q.district&&!q.pt)btn(actions,'Compare states instead',()=>execute({...q,mask:255,areaUnit:'state'},{label:'Compare Northeast Indian states by '+metric}));
  if(r.unit==='place'){
   for(const km of [5,10,20,50])if(km!==q.radius)btn(actions,km+' km circles',()=>execute({...q,radius:km},{label:'Compare named places within '+km+' km'}));
  }
  if(best){
   if(q.ids===null||q.ids.length===1||P.isWhistlingView(q.ids,d.birds))btn(actions,'Show leading area on map',()=>applyMap({...q,operation:'list',mask:best.mask,district:best.district||null,pt:best.pt||null,place:best.place||''}),'pa-primary');
   const rows=add(results,'div',undefined,'pa-table-scroll'),table=add(rows,'table'),thead=add(table,'thead'),tr=add(thead,'tr');
   for(const t of ['Rank & area','Species','Reports',''])add(tr,'th',t).scope='col';
   const body=add(table,'tbody');
   const top=r.rows.slice(0,q.top);
   for(const [i,row] of top.entries()){
    const line=add(body,'tr'),name=add(line,'th',String(i+1)+'. '+row.label);name.scope='row';
    if(row.pt){add(name,'small',' ('+row.pt.lat.toFixed(4)+', '+row.pt.lng.toFixed(4)+')');name.style.whiteSpace='normal';name.style.minWidth='135px';}
    add(line,'td',P.format(row.species));add(line,'td',P.format(row.reports));
    const cell=add(line,'td'),selected={...q,operation:'list',areaUnit:undefined,areaMetric:undefined,ranked:false,listNames:true,mask:row.mask,district:row.district||null,pt:row.pt||null,place:row.place||'',chart:'species'};
    btn(cell,'Birds',()=>execute(selected,{label:'List birds in '+row.label}),'pa-small');
   }
   const downloads=add(results,'div',undefined,'pa-actions');
   if(q.top<Math.min(30,r.rows.length))btn(downloads,'Show top '+Math.min(30,r.rows.length),()=>execute({...q,top:Math.min(30,r.rows.length)},{label:'Show more ranked areas'}));
   btn(downloads,'Download full ranking CSV',()=>download('pokkhi-geographic-ranking.csv',new Blob([P.areaRankingCsv(r,d.birds,d.states)],{type:'text/csv;charset=utf-8'})));
  }
  add(results,'p',(r.unit==='place'?'Places are gazetteer points, not official hotspot or protected-area boundaries. Different centres can share a place name. Circles are equal-radius, may overlap, and use only reports within the selected geographic scope. ':r.unit==='district'?'Districts differ in size; the 2021 boundaries are used. ':'States differ in area. ')+'This ranks recorded evidence, not true biodiversity or detection probability. Birding effort, date coverage and missing data can change the result. Areas with no matching records are excluded from the ranking.','pa-limits');
  const sources=add(results,'details',undefined,'pa-disclosure');add(sources,'summary','Sources & limitations');const content=add(sources,'div',undefined,'pa-citation');add(content,'p',P.LIMITS);
  if(r.unit==='district')add(content,'p',PokkhiDistricts.attribution);
  if(r.unit==='place'){const g=add(content,'a','Named-place coordinates: GeoNames India · CC BY 4.0');g.href='https://download.geonames.org/export/dump/';g.target='_blank';g.rel='noopener';}
  const a=add(content,'a','GBIF download and citation');a.href='https://doi.org/10.15468/dl.htsx8w';a.target='_blank';a.rel='noopener';
  const pub=add(content,'a','Publisher citations');pub.href='gbif-citations.txt';pub.download='';guideLink(content,'methods','Data & methods');
  announce('Analysis complete');
 }
 function render(r){
  last=r;results.replaceChildren();
  if(r.q.populationProxy){const note=add(results,'div',undefined,'pa-interpretation');add(note,'strong','Here is the reporting trend, not a population estimate.');add(note,'p','Pokkhi can chart recorded bird reports over time. Report frequency depends on observation effort, coverage and repeat sightings, so it cannot tell us whether the actual population is rising or falling.');}
  const meta=P.metadata(r,d.birds,d.states),head=add(results,'div',undefined,'pa-resulthead');
  add(head,'h3',meta.title);
  if(r.q.interpretedQuery)add(head,'small','Interpreted as: '+r.q.interpretedQuery);
  if(r.q.knowledge){
   const {filters,known,unmatched}=r.q.knowledge;
   const note=add(results,'div',undefined,'pa-interpretation');
   add(note,'strong','Biological classification · SoIB 2023');
   add(note,'p',filters.map(f=>K.labels[f.value]).join(' + ')+'. '+K.note(filters));
   add(note,'p','The checklist contains matching species with mapped reports in the selected area and dates. '+P.format(known)+' catalogue species had a matching reference; '+P.format(unmatched)+' had no unambiguous match and were not classified.');
   const a=add(note,'a','State of India’s Birds, 2023 · citation');a.href=K.SOURCE.url;a.target='_blank';a.rel='noopener noreferrer';
   const dataset=add(note,'a',' · Reference data');dataset.href=K.SOURCE.data;dataset.target='_blank';dataset.rel='noopener noreferrer';
  }
  if(r.q.traitProfile){
   const bird=d.birds[r.q.ids[0]],profile=K.describe(bird.sci),block=add(results,'div',undefined,'pa-interpretation');
   add(block,'strong','Species traits · SoIB 2023');
   if(profile)for(const [label,key] of [['Endemicity','endemicity'],['Habitat specialization','habitat'],['Migration within India','migration'],['Diet guild','diet'],['Global status in reference','status'],['National conservation priority','priority'],['National long-term trend','nationalLongTerm']])add(block,'p',label+': '+(profile[key]||'Not classified'));
   else add(block,'p','The older reference has no unambiguous scientific-name match for this species. No trait is inferred.');
   add(block,'small',K.SOURCE.note);
   const a=add(block,'a','State of India’s Birds, 2023');a.href=K.SOURCE.url;a.target='_blank';a.rel='noopener noreferrer';
  }
  for(const match of r.q.inferredNames||[])add(head,'small','Interpreted “'+match.input+'” as '+match.name+' (unique catalogue match).');
  add(head,'p',meta.scope+' · '+meta.period);
  if(r.q.relativeYears)add(head,'small','Latest '+r.q.relativeYears+' years available in Explorer, ending '+P.MAX+'.');
  if(r.q.district)add(head,'small','2021 district boundary · report locations are approximate. Newer district changes are not represented.');
  else if(r.q.pt)add(head,'small','Reports within a circle around the selected coordinates, not across an entire district. Locations are approximate.');
  if(r.q.group?.endsWith('(English-name group)'))add(head,'small','This informal group uses accepted English names, not necessarily a single taxonomic family.');
  const reported=r.entries.filter(item=>item.rank==='species'&&item.reports>0);
  if(reported.length&&r.q.chart==='species'&&(r.q.listNames||r.q.ranked)){
   const answer=add(results,'div',undefined,'pa-answer');
   if(!r.q.ranked)add(answer,'p','Explorer has mapped reports of '+P.format(reported.length)+' matching species in '+meta.scope+'.');
   if(r.q.ranked){
    const ranked=r.q.rankingOrder==='asc'?[...reported].sort((a,b)=>a.reports-b.reports||a.label.localeCompare(b.label)):reported;
    const top=ranked.slice(0,r.q.top);
    add(answer,'p',top.length===1?top[0].label+' is the '+(r.q.rankingOrder==='asc'?'least':'most')+' frequently reported matching species in '+meta.scope+'.': 'The '+top.length+' '+(r.q.rankingOrder==='asc'?'least':'most')+' frequently reported species are:');
    const list=add(answer,'ol',undefined,'pa-ranked-list');
    for(const item of top){const row=add(list,'li');add(row,'strong',item.label);add(row,'span',' — '+P.format(item.reports)+' reports');}
    add(answer,'p','These are rankings of recorded reports, not of true abundance or how restricted a bird is to this area. Reporting effort varies.');
   }else{
    if(reported.length<=15)add(answer,'p',reported.map(x=>x.label).join('; ')+'.');
    add(answer,'p','The matching bird names and report counts are in the open checklist below.');
   }
  }
  const metrics=add(results,'div',undefined,'pa-metrics');
  for(const [n,label] of [[r.total,'Reports'],[r.nSpecies,'Species'],[r.locations,'Locations']]){const m=add(metrics,'div');add(m,'strong',P.format(n));add(m,'span',label);}
  if(r.groups)add(results,'small',r.groups+' historical group'+(r.groups===1?'':'s')+' included in reports, not counted as species.');
  if(P.includesWhistlingHistory(r.q.ids,d.birds)){
   const note=add(results,'div',undefined,'pa-interpretation');add(note,'strong','Includes pre-split Blue Whistling Thrush records.');
   add(note,'p',P.WHISTLING_NOTE);
   for(const taxon of ['Myophonus flavirostris','Myophonus caeruleus sensu lato']){
    const bird=d.birds.find(b=>b.sci===taxon),item=r.entries.find(e=>e.id===bird.id);add(note,'p',bird.name+': '+P.format(item?.reports||0)+' reports in the selected filters.');
   }
   const a=add(note,'a','2026 taxonomic split · Cornell Clements Checklist');a.href='https://www.birds.cornell.edu/clementschecklist/updates-and-corrections-october-2026/';a.target='_blank';a.rel='noopener noreferrer';
  }
  if(!r.total)add(results,'p','No mapped reports match these filters. This does not establish absence.','pa-note');
  const annual=P.annualSummary(r);
  if(annual){
   const summary=add(results,'div',undefined,'pa-trend-summary');
   add(summary,'p','Reports were recorded in '+annual.yearsWithReports+' '+(annual.yearsWithReports===1?'year':'years')+' from '+annual.first.label+' to '+annual.last.label+'. Peak reporting year: '+annual.peak.label+' ('+P.format(annual.peak.reports)+' reports).');
   if(annual.comparison){
    const {earlier,later}=annual.comparison,delta=later.reports-earlier.reports;
    add(summary,'p','Recorded reports: '+earlier.start+'–'+earlier.end+': '+P.format(earlier.reports)+'; '+later.start+'–'+later.end+': '+P.format(later.reports)+'. '+(delta===0?'The totals were equal.':P.format(Math.abs(delta))+' '+(delta>0?'more':'fewer')+' reports were recorded in the later five-year period.')+' This reflects reporting frequency, not a measured change in bird population.');
   }
   if(r.q.ids?.length>1&&!r.q.group&&!r.series?.length)add(summary,'small','This figure combines the selected birds. Compare up to six individual species to see separate lines.');
   if(r.unknown)add(summary,'small',P.format(r.unknown)+' reports have no known single year.');
  }
  const actions=add(results,'div',undefined,'pa-actions');
  if(endpoint&&r.q.populationProxy&&(r.q.ids?.length===1||P.isWhistlingView(r.q.ids,d.birds))){
   const bird=d.birds[r.q.ids.find(id=>d.birds[id].rank==='species')];
   if(bird){
    const scope=r.q.district?PokkhiDistricts.label(r.q.district).replace(/ · .+$/,''):!r.q.pt&&r.q.mask!==255?d.states.filter((_,i)=>r.q.mask&(1<<i)).join(', '):'';
    btn(actions,scope?'Research published evidence for '+scope:'Research published population evidence (broader scope)',()=>execute('Research published population trends of '+bird.name+' ('+bird.sci+')'+(scope?' in '+scope:'')),'pa-secondary');
   }
  }
  if(r.q.ids===null||r.q.ids.length===1||P.isWhistlingView(r.q.ids,d.birds))btn(actions,'Show on map',()=>applyMap(r.q),'pa-primary');
  else if(r.total)add(actions,'small','Choose an individual bird from the checklist to map its reports.');
  if(r.q.district&&r.q.ids&&r.q.ids.length!==1)btn(actions,'Show all birds in district',()=>applyMap({...r.q,ids:null,group:''}),'pa-secondary');
  if(r.q.pt)btn(actions,'Habitat summary',()=>applyMap({...r.q,ids:null,group:'',habitat:true}),'pa-secondary');
  const chartBox=add(results,'details',undefined,'pa-disclosure pa-chart');add(chartBox,'summary','Chart & downloads');
  chartBox.open=r.q.chart!=='species'||/\b(?:chart|plot|compare|graph|figure|export|download)\b/i.test(activeTurn?.querySelector('.pa-user')?.textContent||'');
  const chartBody=add(chartBox,'div',undefined,'pa-disclosure-body');
  const controls=add(chartBody,'div',undefined,'pa-chart-controls');
  const label=add(controls,'label','Group reports by ');const chart=add(label,'select');chart.setAttribute('aria-label','Group reports by');
  for(const [value,text] of [['species','Bird'],['year','Year'],['month','Month'],['state','State']])chart.append(new Option(text,value));
  chart.value=r.q.chart;chart.onchange=()=>{const choice=chart.value;chart.value=r.q.chart;execute({...r.q,chart:choice},{label:'Show these reports by '+(choice==='species'?'bird':choice)});};
  if(r.q.chart==='year'){
   const ranges=add(chartBody,'div',undefined,'pa-actions pa-period-actions');
   for(const n of [10,25])if(r.q.start!==P.MAX-n+1||r.q.end!==P.MAX)btn(ranges,'Latest '+n+' available years',()=>execute({...r.q,start:P.MAX-n+1,end:P.MAX,relativeYears:n},{label:'Show latest '+n+' available years'}));
   if(r.q.start!==P.MIN||r.q.end!==P.MAX)btn(ranges,'All years',()=>execute({...r.q,start:P.MIN,end:P.MAX,relativeYears:0},{label:'Show all available years'}));
  }
  if(r.q.chart==='species'&&r.rows.length>r.q.top){const top=add(controls,'label','Chart rows '),select=add(top,'select');for(const n of [5,10,15,20,30])select.append(new Option(n,n));if(![5,10,15,20,30].includes(r.q.top))select.append(new Option(r.q.top,r.q.top));select.value=r.q.top;select.onchange=()=>{const choice=+select.value;select.value=r.q.top;execute({...r.q,top:choice},{label:'Show the top '+choice+' birds'});};}
  {
   const svg=P.svg(r,d.birds,d.states),figure=add(chartBody,'div',undefined,'pa-figure');
   // XML is constructed entirely from escaped catalogue labels and numeric values.
   const xml=new DOMParser().parseFromString(svg,'image/svg+xml');
   figure.append(document.importNode(xml.documentElement,true));
   const downloads=add(chartBody,'div',undefined,'pa-actions');
   btn(downloads,'CSV table',()=>download('pokkhi-report-summary.csv',new Blob([P.csv(r,d.birds,d.states)],{type:'text/csv;charset=utf-8'})));
   btn(downloads,'SVG figure',()=>download('pokkhi-report-figure.svg',new Blob([svg],{type:'image/svg+xml;charset=utf-8'})));
   btn(downloads,'PNG figure',async()=>{try{await png(svg);}catch(e){announce(e.message);}});
   if(r.unknown)add(chartBody,'small',P.format(r.unknown)+' reports with uncertain '+(r.q.chart==='year'?'year':'month')+' included in the total and CSV, but not plotted.');
   if(r.q.chart==='year'){
    const tableBox=add(chartBody,'details',undefined,'pa-disclosure pa-year-data');add(tableBox,'summary','Annual report counts · '+r.rows.length+' years');
    const scroller=add(tableBox,'div',undefined,'pa-table-scroll'),table=add(scroller,'table'),thead=add(table,'thead'),header=add(thead,'tr');
    for(const name of ['Year',...(r.series||[]).map(s=>s.label),'Total reports'])add(header,'th',name).scope='col';
    const tbody=add(table,'tbody');
    for(let i=r.rows.length-1;i>=0;i--){const row=add(tbody,'tr'),value=r.rows[i];add(row,'th',value.label).scope='row';for(const series of r.series||[])add(row,'td',P.format(series.values[i]));add(row,'td',P.format(value.reports));}
   }
  }
  const checklist=r.q.group?r.entries.filter(item=>item.reports>0):r.entries;
  if(checklist.length){
   const box=add(results,'details',undefined,'pa-disclosure pa-data');add(box,'summary','Bird checklist · '+checklist.length+' entries');
   if((r.q.listNames&&!r.q.ranked&&r.q.chart==='species')||/^tell me about\b/i.test(activeTurn?.querySelector('.pa-user')?.textContent||''))box.open=true;
   const list=add(box,'div',undefined,'pa-list');
   for(const item of checklist){
    const row=add(list,'div',undefined,'pa-bird-row'),name=add(row,'div');
    add(name,'strong',item.label);add(name,'small',item.sci+(item.rank==='group'?' · historical group':''));
    const action=add(row,'div');add(action,'b',P.format(item.reports));btn(action,'Map',()=>applyMap({...r.q,ids:P.expandWhistling([item.id],d.birds),group:''}),'pa-small');
   }
  }
  add(results,'p','Reports are recorded evidence, not individual birds. Coverage is incomplete.','pa-limits');
  const sourceBox=add(results,'details',undefined,'pa-disclosure');add(sourceBox,'summary','Sources & limitations');
  const note=add(sourceBox,'div',undefined,'pa-citation');add(note,'p',P.LIMITS);
  if(r.q.district){add(note,'p',PokkhiDistricts.attribution);const a=add(note,'a','Boundary information');a.href='districts-manifest.json';a.target='_blank';a.rel='noopener';}
  const link=add(note,'a','GBIF download and citation');link.href='https://doi.org/10.15468/dl.htsx8w';link.target='_blank';link.rel='noopener';
  const pub=add(note,'a','Publisher citations');pub.href='gbif-citations.txt';pub.download='';
  guideLink(note,'methods','Data & methods');
  announce('Analysis complete');
 }
 const refersToSelection=text=>/\b(?:of (?:these|those|them)|among (?:these|those|them)|these (?:birds|species)|those (?:birds|species)|which ones|the above)\b/i.test(text);
 function contextualTraitPlan(text){
  if(!K||!last?.q||!refersToSelection(text))return null;
  let t=P.norm(text).replace(/^(?:of|among) (?:these|those|them)[,;]?\s*/,'').replace(/\bwhich (?:of (?:these|those|them)|ones)\b/,'which birds').replace(/\b(?:these|those) (?:birds|species)\b/,'birds').replace(/[?.!]+$/,'');
  if(!/\b(?:birds?|species|migrants|endemics)\b/.test(t))t=t.replace(/^(which|what|list|show|give)\b/,'$1 birds');
  return K.interpret(t,P,d.states);
 }
 function contextFor(text){
  if(!last?.q||!last.areaRanking&&!/\b(?:these|those|them|above|it|its|this bird|that species|same|what about|how about|and in)\b/i.test(text))return '';
  const q=last.q;
  const tax=q.group||(!q.ids?'All birds':q.ids.length<=3?q.ids.map(i=>d.birds[i].name).join(' and '):'Previously selected bird group');
  const area=q.district?PokkhiDistricts.label(q.district):q.pt?'A user-selected circle (location not sent)':d.states.filter((_,i)=>q.mask&(1<<i)).join(', ');
  return (tax+'; '+area+'; '+P.dateLabel(q)+(q.operation==='rank_areas'?'; geographic ranking: '+q.areaUnit+' by '+q.areaMetric+'; '+q.radius+' km circles':'')+(q.knowledge?'; '+q.knowledge.filters.map(f=>K.labels[f.value]).join(', '):'')).slice(0,300);
 }
 async function plannedQuery(plan,original,interpreted=false){
  if(!plan||!['reports','traits','profile'].includes(plan.kind)||typeof plan.query!=='string'||plan.query.length>500)throw Error('The AI did not return a supported data request.');
  const q=await P.parse(plan.query,options());
  if(q.faq)throw Error('The AI did not return a data query.');
  if(interpreted){
   const normalized=P.norm(original);
   const requestedStates=d.states.flatMap((n,i)=>new RegExp('(?:in|of|from|across|to)\\s+'+P.norm(n)+'(?:\\b|$)').test(normalized)?[i]:[]);
   if(requestedStates.length&&q.mask!==requestedStates.reduce((m,i)=>m|(1<<i),0))throw Error('The interpreted query did not preserve the requested state.');
   const explicitDistrict=normalized.match(/\b(?:in|within|from|of) ([\p{L} ]{3,60}) district\b/u);
   if(explicitDistrict){const district=PokkhiDistricts.resolve(explicitDistrict[1].trim());if(district&&q.district!==district.id)throw Error('The interpreted query did not preserve the requested district.');}
   // A named district without the word 'district' must not be broadened.
   const actualDistricts=PokkhiDistricts.catalogue.filter(item=>(' '+normalized.replace(/[,;:?.!]/g,' ')+' ').includes(' '+P.norm(item.name)+' '));
   if(actualDistricts.length===1&&!q.pt&&q.district!==actualDistricts[0].id)throw Error('The interpreted query did not preserve the requested district.');
   const hints=researchTaxa(original);
   if(hints.length&&(!q.ids||hints.some(t=>!q.ids.some(i=>d.birds[i].sci===t.sci))))throw Error('The interpreted query did not preserve the named bird.');
   for(const match of normalized.matchAll(/\b(\d{4})\b/g)){const year=+match[1];if(year>=P.MIN&&year<=P.MAX&&(year<q.start||year>q.end||q.start===P.MIN&&q.end===P.MAX))throw Error('The interpreted query did not preserve the requested year.');}
   const km=normalized.match(/\b(\d+)\s*(?:km|kilometres?|kilometers?)\b/);if(km&&(!q.pt||q.radius!==+km[1]))throw Error('The interpreted query did not preserve the requested radius.');
   if(/\b(?:population|abundance)\b/i.test(original)&&q.chart==='year')q.populationProxy=true;
   q.interpretedQuery=plan.query;
  }
  if(plan.kind==='traits'){
   if(!K?.validFilters(plan.filters))throw Error('The AI returned an unsupported biological filter.');
   if(q.chart!=='species')throw Error('Use a species list for biological classifications.');
   let filters=plan.filters;
   if(last?.q&&refersToSelection(original)){
    const prev=last.q;
    // Intersect with the exact previous IDs, not a model-generated bird list.
    if(prev.ids)q.ids=q.ids?q.ids.filter(i=>prev.ids.includes(i)):prev.ids.slice();
    if(!/\b(?:in|around|near|within|across|from|of)\s+(?:[\p{L}][\p{L} -]+)\b/u.test(P.norm(original).replace(/\b(?:of|among) (?:these|those|them)\b/g,''))||q.mask===255&&!q.district&&!q.pt){
     for(const key of ['mask','district','place','pt','radius'])q[key]=prev[key];
    }
    if(!/\b\d{4}\b/.test(original)){q.start=prev.start;q.end=prev.end;}
    if(q.month===-1)q.month=prev.month;
    const distinct=new Map([...(prev.knowledge?.filters||[]),...filters].map(f=>[f.field+':'+f.value,f]));
    filters=[...distinct.values()];
    if(!K.validFilters(filters))throw Error('This follow-up would combine more than three biological filters. Try a new query.');
   }
   const selected=K.selection(d.birds,q.ids,filters);
   if(!selected.ids.length)return {knowledgeEmpty:true,filters,unmatched:selected.unmatched};
   q.ids=selected.ids;q.group=filters.map(f=>K.labels[f.value]).join(' + ');q.listNames=true;q.ranked=false;q.knowledge={filters,known:selected.known,unmatched:selected.unmatched};
  }else if(plan.kind==='profile'){
   if(!K||!q.ids||q.ids.filter(i=>d.birds[i].rank==='species').length!==1)throw Error('Choose one recognised species for a trait profile.');
   q.traitProfile=true;
  }
  return P.validate(q,d.birds);
 }
 // Resolve the model's native function arguments against the local catalogue.
 async function typedQuery(args,original){
  args=P.protectTraits(args,original,K,d.states);
  const q=await P.resolveTool(args,options(),original,last?.q);
  if(args.operation==='traits'||args.operation==='rank_areas'&&args.filters){
   if(!K?.validFilters(args.filters))throw Error('The AI proposed an unsupported biological classification.');
   const filters=args.use_previous&&last?.q?.knowledge?[...new Map([...last.q.knowledge.filters,...args.filters].map(f=>[f.field+':'+f.value,f])).values()]:args.filters;
   if(!K.validFilters(filters))throw Error('Choose up to three supported biological categories.');
   const selected=K.selection(d.birds,q.ids,filters);
   if(!selected.ids.length)return {knowledgeEmpty:true,filters,unmatched:selected.unmatched};
   q.ids=selected.ids;q.group=filters.map(f=>K.labels[f.value]).join(' + ');q.listNames=true;q.ranked=false;q.knowledge={filters,known:selected.known,unmatched:selected.unmatched};
  }else if(args.operation==='profile'){
   if(!K||!q.ids||q.ids.filter(i=>d.birds[i].rank==='species').length!==1)throw Error('A trait profile requires one recognised species.');
   q.traitProfile=true;
  }
  return P.validate(q,d.birds);
 }
 // Exact same question/context within a chat can be answered without another
 // inference call. Never persist messages or cache across browser sessions.
 const planCache=new Map();
 async function execute(qOrText,{allowCloud=true,label='',reuse=false}={}){
  if(busy||!dialog.open)return;
  if(typeof qOrText==='string'&&!qOrText.trim())return;
  
  const userText=label||(typeof qOrText==='string'?qOrText.trim():'Analyse selected map filters');
  beginTurn(userText,reuse);question.value='';resizeInput();
  const ticket=++revision;disable(true);announce('Checking your question…');
  try{
   let q;
   const localArgs=typeof qOrText==='string'?P.localAreaArgs(qOrText,options()):null;
   try{
    if(typeof qOrText!=='string')q=P.validate(qOrText,d.birds);
    else if(P.faq(qOrText))q={faq:P.faq(qOrText)};
    else if(localArgs)q=await typedQuery(localArgs,qOrText);
    else if(allowCloud&&endpoint){
     q=await autoCloud(qOrText.trim(),ticket,'The free AI could not complete this question.');if(!q)return;
    }else{
     const direct=contextualTraitPlan(qOrText)||K?.interpret(qOrText,P,d.states);
     q=direct?await plannedQuery(direct,qOrText):await P.contextualCatalogue(qOrText,last?.q,options())||followup(qOrText)||await P.parse(qOrText,options());
    }
   }catch(e){throw e;}
   if(ticket!==revision||!dialog.open)return;
   if(q.knowledgeEmpty){add(results,'p','No species in the selected catalogue match the requested classification in the dated reference. This is not evidence of absence or a complete global assessment.','pa-note');add(results,'p',K.note(q.filters),'pa-note');const a=add(results,'a','State of India’s Birds, 2023');a.href=K.SOURCE.url;a.target='_blank';a.rel='noopener noreferrer';announce('');return;}
   if(q.faq){add(results,'p',q.faq,'pa-answer');guideLink(results,'methods','Read Data & methods');announce('Answer from Explorer’s documented methods.');return;}
   if(!data){announce(failed?'Report data could not be loaded. Retry the map first.':'Bird reports are still loading. Try again when the map is ready.');return;}
   announce(q.district?'Loading district boundary…':'Calculating report counts…');
   if(q.operation==='rank_areas'){
    announce('Comparing recorded bird species across areas…');
    if(q.district)await PokkhiDistricts.load(q.district);
    if(q.areaUnit==='district')await Promise.all(PokkhiDistricts.catalogue.filter(x=>q.mask&(1<<x.state)).map(x=>PokkhiDistricts.load(x.id)));
    const places=q.areaUnit==='place'?await loadAssistantPlaces():[];
    if(q.start!==P.MIN||q.end!==P.MAX)await loadYearIndex();
    if(ticket!==revision||!dialog.open)return;
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    if(ticket!==revision||!dialog.open)return;
    renderAreaRanking(P.rankAreas(q,{birds:d.birds,states:d.states,data,years:yearsCache,places,distance:(pt,xy)=>map.distance(pt,xy)}));return;
   }
   if(q.district)await PokkhiDistricts.load(q.district);
   if(q.chart==='year'||q.start!==P.MIN||q.end!==P.MAX)await loadYearIndex();
   if(ticket!==revision||!dialog.open)return;
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   if(ticket!==revision||!dialog.open)return;
   const r=P.analyse(q,{birds:d.birds,states:d.states,data,years:yearsCache,distance:(pt,xy)=>map.distance(pt,xy)});
   render(r);
   if(q.habitat){
    const block=add(results,'section',undefined,'pa-habitat');add(block,'h3','Habitat composition · 2022');add(block,'p','Source classes estimated independently; mapped habitat is not bird habitat preference.');
    const body=add(block,'div','Loading habitat estimates…');
    try{const h=await queryNeighbourhood(q.pt.lat,q.pt.lng,q.radius);if(ticket!==revision||!dialog.open)return;body.innerHTML=h.found.length?['Land cover','Wetlands'].map((label,i)=>renderHabitatSource(label,i,h.found)).join(''):'No habitat coverage for this circle.';}
    catch(e){if(ticket===revision)body.textContent='Habitat estimates could not load. Try the map’s habitat summary.';}
   }
  }catch(e){if(ticket===revision){announce(e.message||'Unable to analyse this question. Try a more specific request.');if(typeof qOrText!=='string'||P.isLocalTrend(qOrText)||!verifiedAlternatives(qOrText))add(results,'p','Specify a bird, state, district or place with a radius, or use the map selection.','pa-note');}}
  finally{if(ticket===revision){if(typeof qOrText==='string')rememberChat(userText);disable(false);}}
 }
 function example(text,allowCloud=true){execute(text,{allowCloud});}
 const list=$a('assistantExamples');
 const starterLabels=['Most reported warblers in Assam','Hornbills in Assam','Great Hornbill by year','Birds near Tezpur','Compare two grebes','Bird reports by month','Habitat near Tezpur','Black Bulbul trend','Compare two bulbuls over time'];
 for(const [i,x] of P.examples.entries()){const button=btn(list,starterLabels[i]||x,()=>example(x));button.title=x;}
 btn(list,'Hornbills in Sonitpur',()=>example('Hornbills in Sonitpur district'));
 btn(list,'Grebes vs herons',()=>example('Differences between grebes and herons'));
 $a('assistantForm').onsubmit=e=>{e.preventDefault();execute(question.value);};
 question.addEventListener('input',resizeInput);
 question.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&!busy){e.preventDefault();execute(question.value);}});
 $a('assistantCurrent').onclick=()=>execute(current(),{label:'Analyse current map selection'});
 $a('assistantNew').onclick=resetChat;
 $a('assistantOpen').onclick=()=>{openDialog('assistantDialog');if(activeTurn)scrollTurn();resizeInput();};

 const cloudStatus=$a('assistantCloudStatus');
 const configured=$a('assistantEndpoint').content.trim();
 let endpoint=null;
 try{const url=new URL(configured);if(url.protocol==='https:'&&url.hostname.endsWith('.workers.dev')&&!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname==='/ask')endpoint=url.href;}catch{}
 cloudStatus.hidden=!endpoint;
 function eligibleForAI(error,text){
  return !P.isLocalTrend(text)&&text.trim().length>0&&text.trim().length<=500&&(/^(I could not identify |This needs information or methods beyond |For comparisons, use individual species|No exact local place match for |I could not find that district in the 2021 boundaries|Use recognised state or district names)/.test(error?.message||''));
 }
 function naturalHistory(text){
  // Explicit scientific literature requests are research even when the topic is
  // population trends. Ordinary graph/report queries remain deterministic/local.
  if(/\b(?:research|published|papers?|peer.reviewed|scientific (?:literature|evidence)|studies)\b/i.test(text)&&!/\b(?:graph|plot|chart|export)\b/i.test(text))return true;
  if(P.isLocalTrend(text)||P.catalogueWording(text).local)return false;
  return ( /\b(?:differences? between|distinguish(?: between)?|identification|how to identify|diet|what do .+ eat|what does .+ eat|breeding|migration|plumage|nesting|scientific evidence|peer.reviewed|research|papers)\b/i.test(text)||/^(?:what (?:is|are)|why|how (?:do|does|can|are|is))\b/i.test(text)&&!/\b(?:in|within|near|around|from)\b/i.test(text) )&&!/\b(?:reports?|sightings?|records?|chart|graph|plot|trend|trends|over time|annual|yearly|export|count|within \d+ km)\b/i.test(text);
 }
 // Enrich named research subjects with the catalogue's scientific names, never
 // with report counts, locations, previous messages, or an inferred identification.
 function researchTaxa(text){
  const normalized=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[’']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
  const question=' '+normalized(text)+' ';
  const matches=d.birds.flatMap(bird=>{
   if(bird.rank!=='species'||!(/^[A-Z][a-z]+ [a-z]+$/).test(bird.sci)||!(/^[\p{L} ’'\-‐‑–]+$/u).test(bird.name))return [];
   return [bird.name,bird.sci].map(normalized).filter(n=>n.length>3&&question.includes(' '+n+' ')).map(n=>({bird,n}));
  });
  const longest=matches.filter(x=>!matches.some(y=>y.bird!==x.bird&&y.n.length>x.n.length&&(' '+y.n+' ').includes(' '+x.n+' ')));
  const birds=[...new Set(longest.map(x=>x.bird))];
  return birds.length<=2?birds.map(b=>({name:b.name,sci:b.sci})):[];
 }

 // Send only catalogue names (never coordinates/counts) and a bounded recent
 // conversation. No user account information, map pin or location is included.
 const safeChatText=(s,n)=>typeof s==='string'&&s.trim()&&s.length<=n&&!/https?:\/\/|www\.|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\b\d{10,}\b/i.test(s);
 function lastWasConversation(){return chatMemory.at(-1)?.role==='assistant'&&chatMemory.at(-1)?.text.startsWith('Conversation answer: ');}
 function rememberChat(user){
  if(!safeChatText(user,500)||!results)return;
  const result=results.querySelector('.pa-metrics');
  let reply;
  if(last?.areaRanking&&last.q&&results.querySelector('.pa-answer')){const q=last.q;reply='Explorer geographic ranking: '+P.taxLabel(q,d.birds)+'; '+P.scopeLabel(q,d.states)+'; '+P.dateLabel(q)+'; '+q.areaUnit+' by '+q.areaMetric+(q.areaUnit==='place'?'; '+q.radius+' km circles':'')+'; '+last.rows.slice(0,5).map(r=>r.label+': '+r.species+' distinct recorded species, '+r.reports+' reports').join('; ');}
  else if(result&&last?.q){
   const q=last.q,m=P.metadata(last,d.birds,d.states);
   // Only public district/state scope; suppress private or selected map coordinates.
   const scope=q.pt?'user-selected map area (not shared)':q.district?PokkhiDistricts.label(q.district):d.states.filter((_,i)=>q.mask&(1<<i)).join(', ');
   reply='Explorer result: '+m.title+'; '+scope+'; '+P.dateLabel(q)+'; '+last.nSpecies+' matching species; '+last.total+' reports (not individual birds). '+(last.entries||[]).slice(0,8).map(x=>x.label).join(', ');
  }else{
   reply='Conversation answer: '+Array.from(results.querySelectorAll('.pa-research-topic, .pa-answer')).map(x=>x.textContent).join(' ').slice(0,1150);
   if(reply==='Conversation answer: ')return;
  }
  reply=reply.slice(0,1200);
  if(!safeChatText(reply,1200))return;
  chatMemory.push({role:'user',text:user},{role:'assistant',text:reply});chatMemory=chatMemory.slice(-6);
 }
 function conversationCandidate(error,text){
  // Input validation errors must still be shown (invalid dates/radius, ambiguous
  // exact catalogue matches). Unknown or unparseable natural language goes to AI.
  return safeChatText(text,500)&&!/^Invalid filters|^Use a positive radius|^Choose between|^More than one|ambiguous:|^Coordinates must|^A district-wide search/.test(error?.message||'');
 }
 function hintNorm(s){return String(s||'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[’']/g,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim();}
 function editDistance(a,b){
  if(Math.abs(a.length-b.length)>2)return 3;
  const matrix=Array.from({length:a.length+1},(_,i)=>[i]);
  matrix[0]=Array.from({length:b.length+1},(_,j)=>j);
  for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++){
   matrix[i][j]=Math.min(matrix[i-1][j]+1,matrix[i][j-1]+1,matrix[i-1][j-1]+(a[i-1]===b[j-1]?0:1));
   if(i>1&&j>1&&a[i-1]===b[j-2]&&a[i-2]===b[j-1])matrix[i][j]=Math.min(matrix[i][j],matrix[i-2][j-2]+1);
  }
  return matrix[a.length][b.length];
 }
 function catalogueHints(text){
  const words=hintNorm(text).split(' ').filter(Boolean).slice(0,70);
  const spans=new Map();
  for(let n=1;n<=5;n++)spans.set(n,words.slice(0,words.length-n+1).map((_,i)=>words.slice(i,i+n).join(' ')));
  const score=(name,group=false)=>{
   const v=hintNorm(name),parts=v.split(' '),pool=spans.get(parts.length)||[];
   if(!v||v.length<3)return Infinity;
   if(pool.includes(v)||group&&pool.includes(v+'s'))return 0;
   if(v.length<4)return Infinity;
   let best=Infinity;
   for(const term of pool){
    if(Math.abs(term.length-v.length)>2||term.length<4)continue;
    const dist=editDistance(term,v);
    if(dist<= (v.length>=6?2:1))best=Math.min(best,dist);
    if(group&&term.endsWith('s')){const singular=editDistance(term.slice(0,-1),v);if(singular<=(v.length>=6?2:1))best=Math.min(best,singular);}
   }
   return best;
  };
  const wordsToSkip=new Set(['bird','species','group','common','black','white','great','little','eastern','western','northern','southern','brown','blue','red','grey','green','yellow','large','small']);
  const matches=d.birds.filter(b=>b.rank==='species').map(b=>{
   const tail=hintNorm(b.name).split(' ').at(-1);
   const named=Math.min(score(b.name),score(b.sci));
   const group=wordsToSkip.has(tail)?Infinity:score(tail,true);
   return {b,score:Math.min(named,group+0.3,score(b.family)+0.4)};
  }).filter(x=>Number.isFinite(x.score)).sort((a,b)=>a.score-b.score||a.b.name.localeCompare(b.b.name));
  // Prefer exact matches; include all members for small groups such as grebes.
  const best=matches[0]?.score;
  const relevant=matches.filter(m=>m.score<=best+.65);
  const hints=relevant.slice(0,17).map(({b})=>'Catalogue bird: '+b.name+' ('+b.sci+')');
  if(relevant.length>17)hints.push('Catalogue matches truncated; more matching bird names exist.');
  const places=[...d.states.map(name=>({name,label:name+' (state)'})),...PokkhiDistricts.catalogue.map(x=>({name:x.name,label:PokkhiDistricts.label(x.id)}))].map(x=>({...x,score:score(x.name)})).filter(x=>Number.isFinite(x.score)).sort((a,b)=>a.score-b.score);
  const bestPlace=places[0]?.score;
  for(const x of places.filter(p=>p.score<=bestPlace+1).slice(0,6))hints.push('Possible place: '+x.label);
  return hints.slice(0,24);
 }
 function renderChatAnswer(sections){
  if(!Array.isArray(sections)||!sections.length||sections.length>8||sections.some(s=>!s||!safeChatText(s.text,700)||s.heading!==undefined&&!safeChatText(s.heading,120)))return false;
  add(results,'small','General AI knowledge · not independently source-verified','pa-research-label');
  for(const s of sections){
   if(s.heading)add(results,'h4',s.heading,'pa-research-topic');
   add(results,'p',s.text.replace(/(?<!\w)\*([^*\n]+)\*(?!\w)/g,'$1'),'pa-answer pa-research-paragraph');
  }
  announce('');return true;
 }
 function offlineNote(localReason,text){
  add(results,'p',localReason,'pa-note');
  if(!verifiedAlternatives(text))add(results,'p','Try a question about recorded reports or use the current map selection.','pa-note');
 }
 function validSource(s){
  if(!s||!Number.isInteger(s.id)||s.id<1||s.id>5||typeof s.title!=='string'||s.title.length>200)return false;
  try{
   const u=new URL(s.url);
   if(u.protocol!=='https:'||u.username||u.password||u.hash||u.port)return false;
   return (s.provider==='Wikipedia'&&u.hostname==='en.wikipedia.org'&&u.pathname==='/'&&/^\?curid=\d+$/.test(u.search))||
    (String(s.provider).startsWith('Europe PMC')&&u.hostname==='europepmc.org'&&/^\/(?:articles\/PMC\d+|article\/MED\/\d+)$/.test(u.pathname)&&!u.search)||
    ((s.provider==='Crossref'||s.provider==='Europe PMC')&&u.hostname==='doi.org'&&/^\/10\.\d{4,9}\/[A-Za-z0-9._;()/:+\-]+$/.test(u.pathname)&&!u.search)||
    (s.provider==='Clements Checklist'&&u.hostname==='www.birds.cornell.edu'&&u.pathname==='/clementschecklist/updates-and-corrections-october-2026/'&&!u.search);
  }catch{return false;}
 }
 const unavailableReasons={
  local_report_query:'For a regional reporting trend, use the Explorer records. Enter the full bird name and district or state.',
  no_relevant_local_literature:'I found no journal abstract directly matching the requested location. This does not prove no studies exist. Local Explorer reports are not population estimates.',
  no_relevant_literature:'I found no directly relevant journal abstract in the scholarly sources searched. This does not prove that no studies exist. A scientific conclusion cannot be established from the available evidence.',
  literature_search_incomplete:'The scholarly search was incomplete because at least one literature provider did not respond. I could not verify a relevant journal abstract; please try again later.',
  no_relevant_evidence:'I understood the question, but the sources retrieved do not establish an answer. You can ask about mapped records or a dated biological classification, or narrow the evidence request.',
  insufficient_evidence:'The relevant sources do not establish a reliable answer to this question.'
 };
 function citedResearch(payload){
  if(!Array.isArray(payload.sources)||(!payload.unavailable&&!payload.sources.length)||!payload.sources.every(validSource))return false;
  const sources=new Map(payload.sources.map(s=>[s.id,s]));
  if(sources.size!==payload.sources.length)return false;
  const numbers=new Map([...sources.keys()].map((id,i)=>[id,i+1]));
  const sections=payload.research;
  if(!payload.unavailable&&(!Array.isArray(sections)||!sections.length||sections.length>6||sections.some(s=>typeof s.text!=='string'||!s.text.trim()||s.text.length>700||!Array.isArray(s.refs)||!s.refs.length||s.refs.some(n=>!sources.has(n)))))return false;
  if(payload.unavailable)add(results,'p',Object.hasOwn(unavailableReasons,payload.reason)?unavailableReasons[payload.reason]:'I couldn’t verify a complete answer. These references may help.','pa-note');
  else if(payload.mode==='source_excerpts')add(results,'h3','From the sources','pa-research-label');
  if(!payload.unavailable)for(const sec of sections){
   if(typeof sec.heading==='string'&&sec.heading.length<=180)add(results,'h4',sec.heading,'pa-research-topic');
   const p=add(results,'p',sec.text,'pa-answer pa-research-paragraph');
   for(const id of [...new Set(sec.refs)]){
    const a=add(p,'a',' ['+numbers.get(id)+']','pa-inline-source');a.href=sources.get(id).url;a.target='_blank';a.rel='noopener noreferrer';a.setAttribute('aria-label','Source '+numbers.get(id)+': '+sources.get(id).title);
   }
  }
  if(!sources.size){announce('');return true;}
  const box=add(results,'div',undefined,'pa-research-sources');add(box,'h4',payload.unavailable&&['no_relevant_literature','no_relevant_local_literature','literature_search_incomplete'].includes(payload.reason)?'Species background · not journal evidence':'Sources');
  for(const s of sources.values()){
   const row=add(box,'div',undefined,'pa-research-source'),a=add(row,'a','['+numbers.get(s.id)+'] '+s.title);
   a.href=s.url;a.target='_blank';a.rel='noopener noreferrer';
   add(row,'small',s.provider==='Wikipedia'?'Wikipedia contributors · CC BY-SA 4.0':s.provider==='Clements Checklist'?'Cornell Lab of Ornithology · 2026 taxonomic revision':(s.provider==='Crossref'?'Crossref':'Europe PMC')+' · journal abstract'+(typeof s.journal==='string'&&s.journal.length<=100?' · '+s.journal:'')+' · licence at source');
  }
  if([...sources.values()].some(s=>s.provider==='Wikipedia')){
   const note=add(box,'small','Wikipedia content and adaptations are CC BY-SA 4.0. ');
   const link=add(note,'a','Licence');link.href='https://creativecommons.org/licenses/by-sa/4.0/';link.target='_blank';link.rel='noopener noreferrer';
  }
  add(results,'p','External sources may use different bird classifications from Explorer.','pa-limits');
  announce('');
  return true;
 }
 async function autoCloud(text,ticket,localReason){
  if(!safeChatText(text,500)){add(results,'p','Please ask without links or personal details.','pa-note');announce('');return null;}
  announce('Thinking about your question…');
  const control=new AbortController(),timer=setTimeout(()=>control.abort(),65000);activeAbort=control;
  try{
   const hints=catalogueHints(text),context=contextFor(text);
   const requestBody={question:text,taxa:researchTaxa(text),mode:'agent',history:chatMemory,catalogue:hints,...(context?{context}:{})};
   const cacheKey=JSON.stringify([text,context,chatMemory]);
   let payload=planCache.get(cacheKey);
   if(!payload){
    const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(requestBody),signal:control.signal,credentials:'omit',cache:'no-store',redirect:'error'});
    if(ticket!==revision||!dialog.open)return;
    if(!response.ok)throw Error(response.status===429?'AI free quota or rate limit reached. Local tools still work.':response.status===400?'Please ask without personal details or links.':'AI assistance is unavailable. Local search and export still work.');
    payload=await response.json();if(ticket!==revision||!dialog.open)return;
   }
   if(P.geographicIntent(text)&&payload.tool?.name!=='query_records'){
    announce('Resolving a geographic ranking…');
    const repaired=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...requestBody,mode:'agent-repair',context:('Geographic ranking requested. Use rank_areas with area_unit and metric, retain scope and filters. '+context).slice(0,300)}),signal:control.signal,credentials:'omit',cache:'no-store',redirect:'error'});
    if(ticket!==revision||!dialog.open)return;
    if(!repaired.ok)throw Error('The free AI could not resolve the geographic ranking.');
    payload=await repaired.json();
    if(payload.tool?.name!=='query_records')throw Error('The AI did not return a geographic ranking.');
   }
   if(payload.tool?.name==='query_records'){
    try{
     const q=await typedQuery(payload.tool.args,text);
     if(planCache.size>=30)planCache.delete(planCache.keys().next().value);
     planCache.set(cacheKey,payload);return q;
    }catch(e){
     // Let the alternative native model repair an invalid selection. The
     // same original question is preserved, never converted to a sentence.
     announce('Checking the proposed filters…');
     const repaired=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...requestBody,mode:'agent-repair',context:(context+' Validation: '+e.message).slice(0,300)}),signal:control.signal,credentials:'omit',cache:'no-store',redirect:'error'});
     if(ticket!==revision||!dialog.open)return;
     if(repaired.ok){const value=await repaired.json();if(value.tool?.name==='query_records')return typedQuery(value.tool.args,text);}
     throw e;
    }
   }
   // Old preview worker is detected rather than accidentally reintroducing
   // the text-rewriting pathway during deployment.
   if(payload.plan)throw Error('The AI service is updating. Try again shortly.');
   if(payload.chatError&&safeChatText(payload.chatError,300)){add(results,'p',payload.chatError,'pa-answer');announce('');return null;}
   if(payload.chatAnswer){
    if(payload.research&&!citedResearch(payload))throw Error('The AI returned invalid source references.');
    if(!renderChatAnswer(payload.chatAnswer))throw Error('The AI returned an invalid answer.');
    return null;
   }
   if(typeof payload.generalExplanation==='string'&&payload.generalExplanation.trim()&&payload.generalExplanation.length<=1600){add(results,'h4','General AI explanation · not source-verified','pa-research-label');add(results,'p',payload.generalExplanation,'pa-answer');add(results,'small','No directly relevant source was retrieved. Treat this as educational background, not a verified scientific citation.','pa-limits');announce('');return null;}
   if(typeof payload.clarification==='string'&&payload.clarification.trim()&&payload.clarification.length<=300){add(results,'p',payload.clarification,'pa-answer');announce('');return null;}
   if(citedResearch(payload))return null;
   if(typeof payload.suggestion==='string'&&payload.suggestion.length<=500&&payload.suggestion.trim()){
    add(results,'h3','Suggested search');add(results,'p',payload.suggestion);
    add(results,'small','Check the suggested wording and filters before running it. Report counts will be calculated locally.');
    btn(results,'Run suggested query',()=>example(payload.suggestion,false),'pa-primary');
   }else if(typeof payload.explanation==='string'&&payload.explanation.length<=1500&&payload.explanation.trim()){
    add(results,'p',payload.explanation,'pa-answer');guideLink(results,'methods','Read Data & methods');
   }else throw Error('I could not find enough relevant evidence to answer reliably.');
   announce('');
  }catch(e){if(ticket===revision){
    // On quota/connection/tool failures, retain only safe, independently
    // validated local calculations. Never use an all-birds result if a group
    // or species was lost. Scientific explanation stays separate.
    try{if(!P.geographicIntent(text)&&!naturalHistory(text)){
     const q=await P.contextualCatalogue(text,last?.q,options())||followup(text)||await P.parse(text,options());
     if(q&&!q.faq){P.protectTraits({operation:'list'},text,K,d.states).operation==='traits'&&(()=>{throw Error('Biological classification requires a validated trait tool.');})();P.guardTool(q,text,options());add(results,'small','Free AI unavailable · calculated using local Explorer tools.','pa-note');return q;}
    }}catch{}
    announce(e.name==='AbortError'?'AI assistance timed out. Local tools still work.':e.message);
    offlineNote('The AI did not complete a validated answer. Your wording is not the problem.',text);
   }}
  finally{clearTimeout(timer);if(activeAbort===control)activeAbort=null;}
 }
 dialog.addEventListener('close',()=>{++revision;activeAbort?.abort();activeAbort=null;if(busy)announce('Response stopped. You can ask again.');disable(false);});
})();
