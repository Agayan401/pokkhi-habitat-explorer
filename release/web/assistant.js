/* Bridge to the existing Explorer data and map. Only loaded in assistant-preview. */
(function(){
 'use strict';
 const P=globalThis.PokkhiAssistant;
 const $a=id=>document.getElementById(id);
 const dialog=$a('assistantDialog'), question=$a('assistantQuestion'), results=$a('assistantResults'), status=$a('assistantStatus'), runButton=$a('assistantRun'), cloudButton=$a('assistantCloud'), follow=$a('assistantFollow');
 const add=(parent,tag,text,cls)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(cls)node.className=cls;parent.append(node);return node;};
 const btn=(parent,label,fn,cls)=>{const n=add(parent,'button',label,cls);n.type='button';n.onclick=fn;return n;};
 const names=x=>[...relatedNames(x),...regionalFor(x).slice(0,2)];
 let revision=0,last=null,placePromise,previewKey='';
 const current=()=>({...P.blank(),ids:state.mode==='bird'&&b?[b.id]:null,mask:state.mask,pt:state.pt?{lat:state.pt.lat,lng:state.pt.lng}:null,place:state.place||'',radius:+radius.value,start:state.start,end:state.end,month:state.month});
 function announce(message){status.textContent=message;}
 function clear(){results.replaceChildren();follow.replaceChildren();last=null;}
 function disable(value){runButton.disabled=value;$a('assistantCurrent').disabled=value;cloudButton.disabled=value;}
 async function lookupPlace(input){
  const parts=input.match(/^(\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)$/);
  if(parts){const lat=+parts[1],lng=+parts[2];if(!validPair(lat,lng))throw Error('Coordinates must be in the Explorer study range.');return {lat,lng,name:lat+', '+lng};}
  if(!gazetteer){
   if(!placePromise)placePromise=getFile('gazetteer.json').then(s=>{
    const items=JSON.parse(s);for(const item of items)item.push(cleanPlace(item[0]));if(!gazetteer)gazetteer=items;return gazetteer;
   }).finally(()=>{placePromise=null});
   await placePromise;
  }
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
  return {name:name+', '+(d.states[placeStates.indexOf(code)]||'Northeast India'),lat,lng};
 }
 const options=()=>({birds:d.birds,states:d.states,aliases:names,resolvePlace:lookupPlace,current:current()});
 function guideLink(parent,section,label){btn(parent,label,()=>closeDialog(()=>guide(section),true),'link');}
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
  if(q.ids&&q.ids.length!==1){announce('The existing map supports one bird at a time. Select an individual species in the table to map it.');return;}
  const token=revision;
  try{
   announce('Preparing map filters…');
   const next=q.start===P.MIN&&q.end===P.MAX?null:await yearRange(q.start,q.end);
   if(token!==revision||!dialog.open)return;
   closeDialog(()=>{
    state.mask=q.mask;state.areaChosen=q.mask!==255;state.pt=q.pt?L.latLng(q.pt.lat,q.pt.lng):null;state.place=q.place||'';radius.value=String(q.radius);
    state.start=q.start;state.end=q.end;state.month=q.month;selectedCounts=next;state.dots=true;repinReady=false;setPicking(false);clearLocal();
    if(q.ids)choose(d.birds[q.ids[0]]);else go('explore');
    if(q.habitat&&state.pt){summaryView='habitat';syncSummary();}
    $a('mapPanel').scrollIntoView({block:'nearest'});
   },true);
  }catch(e){announce('Map filters could not be applied. Your current map is unchanged.');}
 }
 function render(r){
  last=r;results.replaceChildren();
  const meta=P.metadata(r,d.birds,d.states),head=add(results,'div',undefined,'pa-resulthead');
  add(head,'h3',meta.title);
  add(head,'p',meta.scope+' · '+meta.period);
  if(r.q.pt)add(head,'small','Approximate report positions within the selected circle; state and time filters also apply.');
  const metrics=add(results,'div',undefined,'pa-metrics');
  for(const [n,label] of [[r.total,'Reports'],[r.nSpecies,'Species'],[r.locations,'Locations']]){const m=add(metrics,'div');add(m,'strong',P.format(n));add(m,'span',label);}
  if(r.groups)add(results,'small',r.groups+' historical group'+(r.groups===1?'':'s')+' included in reports, not counted as species.');
  if(!r.total)add(results,'p','No mapped reports match these filters. This does not establish absence.','pa-note');
  const controls=add(results,'div',undefined,'pa-chart-controls');
  const label=add(controls,'label','Group reports by ');const chart=add(label,'select');chart.setAttribute('aria-label','Group reports by');
  for(const [value,text] of [['species','Bird'],['year','Year'],['month','Month'],['state','State']])chart.append(new Option(text,value));
  chart.value=r.q.chart;chart.onchange=()=>execute({...r.q,chart:chart.value});
  if(r.q.chart==='species'&&r.rows.length>r.q.top){const top=add(controls,'label','Chart rows '),select=add(top,'select');for(const n of [5,10,15,20,30])select.append(new Option(n,n));if(![5,10,15,20,30].includes(r.q.top))select.append(new Option(r.q.top,r.q.top));select.value=r.q.top;select.onchange=()=>execute({...r.q,top:+select.value});}
  {
   const svg=P.svg(r,d.birds,d.states),figure=add(results,'div',undefined,'pa-figure');
   // XML is constructed entirely from escaped catalogue labels and numeric values.
   const xml=new DOMParser().parseFromString(svg,'image/svg+xml');
   figure.append(document.importNode(xml.documentElement,true));
   const downloads=add(results,'div',undefined,'pa-actions');
   btn(downloads,'CSV table',()=>download('pokkhi-report-summary.csv',new Blob([P.csv(r,d.birds,d.states)],{type:'text/csv;charset=utf-8'})));
   btn(downloads,'SVG figure',()=>download('pokkhi-report-figure.svg',new Blob([svg],{type:'image/svg+xml;charset=utf-8'})));
   btn(downloads,'PNG figure',async()=>{try{await png(svg);}catch(e){announce(e.message);}});
   if(r.unknown)add(results,'small',P.format(r.unknown)+' reports with uncertain '+(r.q.chart==='year'?'year':'month')+' included in the total and CSV, but not plotted.');
  }
  if(r.entries.length){
   const box=add(results,'details',undefined,'pa-data');add(box,'summary','Bird checklist · '+r.entries.length+' entries');
   const list=add(box,'div',undefined,'pa-list');
   for(const item of r.entries){
    const row=add(list,'div',undefined,'pa-bird-row'),name=add(row,'div');
    add(name,'strong',item.label);add(name,'small',item.sci+(item.rank==='group'?' · historical group':''));
    const action=add(row,'div');add(action,'b',P.format(item.reports));btn(action,'Map',()=>applyMap({...r.q,ids:[item.id],group:''}),'pa-small');
   }
  }
  const actions=add(results,'div',undefined,'pa-actions');
  if(r.q.ids===null||r.q.ids.length===1)btn(actions,'Show on map',()=>applyMap(r.q),'pa-primary');
  else add(actions,'small','To map an individual bird, open the checklist and choose Map.');
  if(r.q.pt)btn(actions,'Habitat summary',()=>applyMap({...r.q,ids:null,group:'',habitat:true}),'pa-secondary');
  const note=add(results,'div',undefined,'pa-citation');add(note,'p',P.LIMITS);
  const link=add(note,'a','GBIF download and citation');link.href='https://doi.org/10.15468/dl.htsx8w';link.target='_blank';link.rel='noopener';
  const pub=add(note,'a','Publisher citations');pub.href='gbif-citations.txt';pub.download='';
  guideLink(note,'methods','Data & methods');
  announce('Analysis complete · calculated from Explorer’s mapped report index.');
 }
 async function execute(qOrText,{allowCloud=true}={}){
  const ticket=++revision;disable(true);clear();hideAccess();announce('Checking your question…');
  try{
   let q;
   try{q=typeof qOrText==='string'?await P.parse(qOrText,options()):P.validate(qOrText,d.birds);}
   catch(e){
    if(ticket!==revision||!dialog.open)return;
    // Only unsupported wording/conceptual requests can fall back. Invalid dates, coordinates,
    // ambiguous names/places and unavailable data need explicit correction, not AI guesses.
    if(allowCloud&&endpoint&&typeof qOrText==='string'&&eligibleForAI(e,qOrText)){
     await autoCloud(qOrText.trim(),ticket,e.message);
     return;
    }
    throw e;
   }
   if(ticket!==revision||!dialog.open)return;
   if(q.faq){add(results,'p',q.faq,'pa-answer');guideLink(results,'methods','Read Data & methods');announce('Answer from Explorer’s documented methods.');return;}
   if(!data){announce(failed?'Report data could not be loaded. Retry the map first.':'Bird reports are still loading. Try again when the map is ready.');return;}
   announce('Calculating report counts…');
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
  }catch(e){if(ticket===revision){announce(e.message||'Unable to analyse this question. Try a more specific request.');add(results,'p','Try one of the examples above, or use the current map selection.','pa-note');}}
  finally{if(ticket===revision)disable(false);}
 }
 function example(text,allowCloud=true){question.value=text;execute(text,{allowCloud});}
 const list=$a('assistantExamples');
 for(const x of P.examples)btn(list,x,()=>example(x));
 $a('assistantForm').onsubmit=e=>{e.preventDefault();execute(question.value);};
 $a('assistantCurrent').onclick=()=>{const q=current();question.value='Analyse current selection';execute(q);};
 $a('assistantOpen').onclick=()=>{openDialog('assistantDialog');question.focus();};
 const access=$a('assistantAccess'),cloudDetails=$a('assistantCloudDetails'),cloudStatus=$a('assistantCloudStatus');
 // Endpoint is inserted only in the isolated hosted preview. No key is embedded or persisted.
 const configured=$a('assistantEndpoint').content.trim();
 let endpoint=null;
 try{const url=new URL(configured);if(url.protocol==='https:'&&url.hostname.endsWith('.workers.dev')&&!url.username&&!url.password&&!url.search&&!url.hash&&url.pathname==='/ask')endpoint=url.href;}catch{}
 cloudDetails.querySelector('summary').textContent='Private beta access';
 cloudDetails.querySelector('p').textContent='For this private test, enter your preview key once per page. When local analysis cannot handle a question, only your typed question is sent to Cloudflare AI. Do not include private information. Suggested filters require your review.';
 cloudButton.textContent='Continue';
 access.minLength=24;access.autocomplete='off';
 cloudStatus.hidden=true;
 if(endpoint){
  announce('Automatic assistance · local data first');
  const note=$a('assistantDialog').querySelector('.pa-intro');
  note.textContent='Ask about birds, places, periods and Explorer data. The assistant automatically uses local analysis first and AI when needed.';
 }
 function hideAccess(){cloudDetails.hidden=true;cloudDetails.open=false;access.value='';}
 function askForKey(message){
  cloudDetails.hidden=false;cloudDetails.open=true;access.value='';announce(message);
 }
 function eligibleForAI(error,text){
  return text.trim().length>0&&text.trim().length<=500&&(/^(I could not identify |This needs information or methods beyond )/.test(error?.message||''));
 }
 function offlineNote(localReason){
  add(results,'p',localReason,'pa-note');
  add(results,'p','Try an example or use the current map selection.','pa-note');
 }
 async function autoCloud(text,ticket,localReason){
  if(!previewKey){
   offlineNote(localReason);
   askForKey('AI assistance is useful for this question. Enter your private beta key to continue.');
   return;
  }
  announce('Local analysis needs help with this question. Asking AI…');
  const control=new AbortController(),timer=setTimeout(()=>control.abort(),25000);
  try{
   const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json','Authorization':'Bearer '+previewKey},body:JSON.stringify({question:text}),signal:control.signal,credentials:'omit',cache:'no-store',redirect:'error'});
   if(ticket!==revision||!dialog.open)return;
   if(response.status===401){
    previewKey='';offlineNote(localReason);
    askForKey('The private beta key was not accepted. Please enter it again.');return;
   }
   if(!response.ok)throw Error(response.status===429?'AI free quota or rate limit reached. Local tools still work.':'AI assistance is unavailable. Local search and export still work.');
   const payload=await response.json();if(ticket!==revision||!dialog.open)return;
   if(typeof payload.suggestion==='string'&&payload.suggestion.length<=500&&payload.suggestion.trim()){
    add(results,'h3','Suggested search');add(results,'p',payload.suggestion);
    add(results,'small','Check the suggested wording and filters before running it. Report counts will be calculated locally.');
    btn(results,'Run suggested query',()=>example(payload.suggestion,false),'pa-primary');
   }else if(typeof payload.explanation==='string'&&payload.explanation.length<=1500&&payload.explanation.trim()){
    add(results,'h3','AI explanation · verify against sources');add(results,'p',payload.explanation,'pa-answer');guideLink(results,'methods','Read Data & methods');
   }else throw Error('The AI could not provide a supported response. Try the local examples.');
   announce('AI assistance received. Explorer numbers always come from the local index.');
  }catch(e){if(ticket===revision){announce(e.name==='AbortError'?'AI assistance timed out. Local tools still work.':e.message);offlineNote(localReason);}}
  finally{clearTimeout(timer);}
 }
 cloudButton.onclick=()=>{
  if(!endpoint)return;
  const key=access.value.trim();
  if(key.length<24){announce('Enter your private beta key (at least 24 characters).');return;}
  // Keep only in this page's memory, clear the password field immediately.
  previewKey=key;hideAccess();execute(question.value);
 };
 dialog.addEventListener('close',()=>{++revision;disable(false);hideAccess();});
})();
