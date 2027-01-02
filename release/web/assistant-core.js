/* Pokkhi Explorer assistant — deterministic, dependency-free query and analysis engine. */
(function(root,factory){
 const core=factory(typeof module==='object'&&module.exports?require('./districts.js'):root.PokkhiDistricts);
 if(typeof module==='object'&&module.exports)module.exports=core;else root.PokkhiAssistant=core;
})(typeof globalThis!=='undefined'?globalThis:this,function(D){
 'use strict';
 const MIN=1803,MAX=2025;
 const MONTHS='January February March April May June July August September October November December'.split(' ');
 const SEASONS=['Dec–Feb','Mar–May','Jun–Aug','Sep–Nov'];
 const periodOK=(m,i)=>i<0||m>0&&(i===m-1||i===12+Math.floor(m%12/3));
 const CITATION='GBIF.org (30 December 2026), GBIF Occurrence Download, https://doi.org/10.15468/dl.htsx8w · Pokkhi Explorer · AviList v2026';
 const LIMITS='Mapped reports, not individual birds or population estimates. Partial eBird coverage; reporting effort varies. No reports does not mean absence. CC BY-NC 4.0; credit contributing publishers.';
 const GROUPS={'hornbills':'Bucerotidae','ducks and geese':'Anatidae','ducks':'Anatidae','owls':'Strigidae','woodpeckers':'Picidae','kingfishers':'Alcedinidae','pheasants':'Phasianidae','grebes':'Podicipedidae','herons':'Ardeidae','storks':'Ciconiidae','pittas':'Pittidae','parrots':'Psittaculidae'};
 const norm=s=>String(s||'').toLowerCase().normalize('NFKC').replace(/[’‘]/g,"'").replace(/[-‐‑–—]/g,' ').replace(/\s+/g,' ').trim();
 const esc=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[x]));
 const int=(v,min,max)=>Number.isInteger(v)&&v>=min&&v<=max;
 const format=n=>Number(n).toLocaleString('en-US');
 const dateLabel=q=>[q.start===MIN&&q.end===MAX?'1803–2025 (includes uncertain years)':q.start===q.end?String(q.start):q.start+'–'+q.end,q.month<0?'':q.month<12?MONTHS[q.month]:SEASONS[q.month-12]].filter(Boolean).join(' · ');
 const taxLabel=(q,birds)=>q.ids===null?'All birds':q.group||q.ids.map(i=>birds[i].name).join(' / ');
 const whistlingIds=birds=>['Myophonus flavirostris','Myophonus caeruleus sensu lato'].map(s=>birds.findIndex(b=>b.sci===s)).filter(i=>i>=0);
 const includesWhistlingHistory=(ids,birds)=>{const pair=whistlingIds(birds);return pair.length===2&&pair.every(i=>ids?.includes(i));};
 const isWhistlingView=(ids,birds)=>ids?.length===2&&includesWhistlingHistory(ids,birds);
 const expandWhistling=(ids,birds)=>{const pair=whistlingIds(birds);return pair.length===2&&ids?.includes(pair[0])?[...new Set([...ids,...pair])]:ids;};
 const WHISTLING_NOTE='Yellow-billed Whistling Thrush includes related Blue Whistling Thrush (pre-split group) reports in this view. Historical report identifications remain unchanged; the Chinese species is not mapped as Yellow-billed.';
 function blank(){return {ids:null,group:'',mask:255,district:null,place:'',pt:null,radius:10,start:MIN,end:MAX,month:-1,chart:'species',top:10,habitat:false};}
 function validate(q,birds){
  if(!q||!int(q.mask,1,255)||!int(q.start,MIN,MAX)||!int(q.end,q.start,MAX)||!int(q.month,-1,15)||!int(q.radius,1,50)||!int(q.top,1,30)||!['species','year','month','state'].includes(q.chart))throw Error('Invalid filters. Use years 1803–2025 and a radius of 1–50 km.');
  if(q.operation==='rank_areas'&&(!['place','district','state'].includes(q.areaUnit)||!['species','reports'].includes(q.areaMetric)||!['asc','desc'].includes(q.rankingOrder)||q.pt||q.areaUnit!=='place'&&q.district))throw Error('Choose a supported geographic ranking and scope.');
  if(q.ids!==null&&(!Array.isArray(q.ids)||!q.ids.length||q.ids.some(i=>!int(i,0,birds.length-1))||new Set(q.ids).size!==q.ids.length))throw Error('Choose recognised bird names.');
  if(q.district&&(!D?.info(q.district)||!(q.mask&(1<<D.info(q.district).state))))throw Error('Choose a recognised district and state.');
  if(q.pt&&(!Number.isFinite(q.pt.lat)||!Number.isFinite(q.pt.lng)||q.pt.lat<21||q.pt.lat>30||q.pt.lng<87||q.pt.lng>98))throw Error('Choose coordinates in Northeast India.');
  return q;
 }
 function namesFor(x,aliases){
  return [x.name,x.sci,...(aliases(x)||[])].flat().filter(z=>typeof z==='string').map(norm);
 }
 function englishGroup(key,birds){
  const plural=key.match(/^([a-z]+(?: [a-z]+)*)$/)?.[1];
  if(!plural||!plural.endsWith('s'))return null;
  const singular=plural.replace(/(?:ches|shes|xes|sses)$/i,x=>x.slice(0,-2)).replace(/ies$/i,'y');
  const term=singular===plural?plural.slice(0,-1):singular;
  if(term.length<4)return null;
  const ids=birds.flatMap((x,i)=>x.rank==='species'&&(' '+norm(x.name)+' ').includes(' '+term+' ')?[i]:[]);
  if(ids.length<2)return null;
  return {ids,group:plural[0].toUpperCase()+plural.slice(1)+' (English-name group)',inferredNames:[]};
 }
 function resolveTaxon(term,birds,aliases){
  const key=norm(term).replace(/^(all |the )+/,'').trim();
  if(!key||/^(birds?|species|all birds|bird species|reports?|observations?|records?|sightings?)$/.test(key))return {ids:null,group:'',inferredNames:[]};
  // Informal names such as warblers span several families. Match the accepted names
  // rather than inventing a single taxonomic family.
  if(/^warblers?$/.test(key)){
   const ids=birds.flatMap((x,i)=>x.rank==='species'&&/\bwarblers?\b/i.test(x.name)?[i]:[]);
   if(ids.length)return {ids,group:'Warblers (English-name group)',inferredNames:[]};
  }
  const groupKey=GROUPS[key]?key:GROUPS[key+'s']?key+'s':key;
  const group=GROUPS[groupKey]||Object.values(GROUPS).find(f=>norm(f)===key);
  if(group){
   // Family scope is made explicit: no informal "duck" or "owl" claim beyond these names.
   const families=groupKey==='owls'?['Strigidae','Tytonidae']:groupKey==='parrots'?['Psittaculidae','Psittacidae']: [group];
   const ids=birds.flatMap((x,i)=>families.includes(x.family)&&x.rank==='species'?[i]:[]);
   if(ids.length)return {ids,group:families.join(' + ')+' (family group)',inferredNames:[]};
  }
  const exact=birds.flatMap((x,i)=>namesFor(x,aliases).includes(key)?[i]:[]);
  if(exact.length===1)return {ids:expandWhistling(exact,birds),group:'',inferredNames:[]};
  // Multiple exact names can refer to historical complexes; never select one arbitrarily.
  if(exact.length>1)throw Error('This bird name is ambiguous: '+exact.map(i=>birds[i].name).join(', ')+'. Please use its accepted or scientific name.');
  // Every catalogue family and genus is available, not just preset examples.
  const familyKey=key.replace(/^(?:family|the family)\s+/,'');
  const family=birds.find(x=>x.rank==='species'&&norm(x.family)===familyKey)?.family;
  if(family)return {ids:birds.flatMap((x,i)=>x.rank==='species'&&x.family===family?[i]:[]),group:family+' (family group)',inferredNames:[]};
  const genusKey=key.replace(/^genus\s+/,'');
  const genus=birds.filter(x=>x.rank==='species'&&norm(x.sci.split(' ')[0])===genusKey);
  if(genus.length)return {ids:birds.flatMap((x,i)=>genus.includes(x)?[i]:[]),group:genus[0].sci.split(' ')[0]+' (genus)',inferredNames:[]};
  const informal=englishGroup(key,birds);
  if(informal)return informal;
  if(key.includes(' and ')||key.includes(' vs ')){
   const matches=key.split(/\s+(?:and|vs)\s+/).map(t=>{
    const match=resolveTaxon(t,birds,aliases);
    if(!match.ids||(match.ids.length!==1&&!isWhistlingView(match.ids,birds)))throw Error('For comparisons, use individual species names.');
    return match;
   });return {ids:[...new Set(matches.flatMap(m=>m.ids))],group:'',inferredNames:matches.flatMap(m=>m.inferredNames)};
  }
  // A partial English name may identify a species only when the whole-word
  // phrase is unique in this catalogue. Never silently choose among candidates.
  if(key.length>=7&&key.split(' ').length>=2){
   const candidates=birds.flatMap((x,i)=>x.rank==='species'&&(' '+norm(x.name)+' ').includes(' '+key+' ')?[i]:[]);
   if(candidates.length===1)return {ids:expandWhistling(candidates,birds),group:'',inferredNames:[{input:key,name:birds[candidates[0]].name}]};
   if(candidates.length>1)throw Error('This bird name is ambiguous: '+candidates.slice(0,8).map(i=>birds[i].name).join(', ')+(candidates.length>8?' and others':'')+'. Please use its accepted or scientific name.');
  }
  throw Error('I could not identify "'+term+'". Use a complete English, scientific or regional bird name.');
 }
 const examples=[
  'Which of the warblers are especially found in Assam; give me the names',
  'Hornbills in Assam from 2015 to 2025',
  'Reports by year for Great Hornbill in Assam',
  'Top 10 birds within 10 km of Tezpur',
  'Compare Black-necked Grebe and Little Grebe in Assam',
  'Reports by month for birds in Sikkim from 2020 to 2025',
  'Habitat within 10 km of Tezpur',
  'Provide a graph of population trend of Black Bulbul',
  'Compare Black Bulbul with Red-vented Bulbul over time in Assam'
 ];
 function faq(text){
  const t=norm(text).replace(/[?.!]+$/,'');
  if(/^(what (is|are) (a |bird )?reports?|what (do|does) (the )?reports? mean|are reports (individual )?birds|what does no reports mean|why (are there|do i see) no reports)$/.test(t))
   return 'A report is a recorded sighting or other evidence from GBIF, not a count of individual birds. The same bird may be reported more than once. Missing reports do not establish absence.';
  if(/^(what (is|are) (the )?(data sources?|source|taxonomy)|where (does|did) (the )?data come from|what is avilist|which taxonomy (is used|do you use))$/.test(t))
   return 'Explorer uses a screened GBIF occurrence download (30 December 2026) and AviList v2026 for bird names and classification. Some eBird reports are missing. See Data & methods and publisher citations for details.';
  if(/^(can (i|we) (use|reuse) (this|the) data commercially|what is (the )?licen[cs]e|is (the )?data (commercially usable|free))$/.test(t))
   return 'The current combined download is CC BY-NC 4.0. Individual records retain their source licences. Do not treat these exports as commercially reusable; consult the publisher citations.';
  if(/^(what is (the )?habitat map|what (do|does) (the )?habitat colou?rs mean|how (is|are) habitat (calculated|estimates calculated))$/.test(t))
   return 'The habitat map uses 2022 GLC_FCS30D land cover and GWL_FCS30D wetlands. Circle summaries use area-weighted 900 m cells, estimating composition separately for each source. They describe mapped habitat, not bird habitat preference.';
  if(/^(can (i|we) (infer|estimate|calculate) (population|population trends|abundance)|are (report counts|reports) (population trends|abundance))$/.test(t))
   return 'No. Report counts are affected by reporting effort, coverage and repeat sightings. They do not estimate abundance, probability of occurrence or population trends.';
  return '';
 }
 // Rewrite explicit analytical wording, never guess a taxon, place or actual
 // population trend. The flags survive follow-ups and accompany the exports.
 const isLocalTrend=text=>/\b(?:trends?|over time|yearly|annual(?:ly)?|year.wise|year by year|population|abundance)\b/i.test(text)&&(!/\b(?:research|published|papers?|peer.reviewed|scientific (?:literature|evidence)|studies)\b/i.test(text)||/\b(?:graph|plot|chart|export)\b/i.test(text));
 // Interpret normal occurrence, list and ranking wording, without turning an
 // unsupported biological claim (e.g. endemism) into a report-count fact.
 function catalogueWording(input){
  let t=norm(input).replace(/[?.!]+$/,'');
  // Keep scientific claims and unsupported conditions out of the occurrence
  // shortcut: a species list must not silently stand in for evidence of them.
  if(/\b(?:research|published|papers?|studies|literature|endemic|endemism|exclusive(?:ly)?|restricted to|unique to|native to|only (?:found|occur)|abundance|population|predict|probability|breed(?:ing)?|migrat(?:e|ion|ory)|diet|nest(?:ing)?|plumage|identif(?:y|ication)|habitat preference|endangered|rarest|rare|threatened|why|not|except|exclude|without|absence)\b/.test(t))return {text:t,ranked:false,listNames:false,local:false};
  // Normalize conversational presentation, independent of the actual bird name
  // or location. Never erase an unknown biological adjective or unknown place.
  t=t.replace(/^(?:(?:please|kindly)\s*,?\s+|(?:can|could|would|will) you\s+|(?:i (?:would|would really) like to|i want to|i'd like to)\s+(?:know|see|find out)\s+)+/,'')
   .replace(/\s*[,;]?\s+please$/,'').trim();
  const original=t;
  t=t.replace(/^(?:what|which) (?:can (?:i|we)|(?:i|we) can) (?:see|find|spot|observe) (?=(?:in|near|around|within|at|across)\b)/,'list birds ').replace(/^(?:(?:the|a)\s+)?(?:bird|species)\s+(?:names?|checklist|list)\s+(?=(?:in|of|for|from|near|around|within)\b)/,'list birds ').replace(/^list birds (?:of|for|from)\s+/,'list birds in ');
  const listPrefix=/^(?:(?:give|tell|show|provide|share|send|find|list|name|enumerate|mention|specify)\s+(?:me\s+|us\s+)?|(?:what|which)\s+(?:(?:are|is)\s+)?)?(?:(?:a|the|all(?: the)?|some)\s+)?(?:names?|lists?|checklists?|types?|kinds?)\s+(?:of|for)\s+/;
  const listCommand=/^(?:(?:name|enumerate|mention|specify|list)\s+(?:me\s+|us\s+)?(?:all\s+)?|(?:give|tell|show|provide|share|send|find)\s+(?:me\s+|us\s+)?(?:all\s+)?(?=(?:the\s+)?(?:birds?|species)\b))/;
  const listRequest=listPrefix.test(t)||listCommand.test(t)||/^(?:which|what (?:are|birds)|list)\b/.test(t)&&!/^what (?:is|are) (?:a |an )/.test(t);
  const trailingNames=/\s*[,;.!]?\s+(?:and\s+)?(?:please\s+)?(?:give|tell|show|list|provide|share) (?:me |us )?(?:the |their |all (?:the )?)?names?(?: of (?:them|these birds|these species))?\s*$/;
  const listNames=listRequest||trailingNames.test(t)||/\b(?:give|tell|show|list|provide|share) (?:me |us )?(?:the |their |all (?:the )?)?names?\b/.test(t);
  const seen='(?:found|seen|recorded|reported|observed|encountered|spotted|sighted|occur(?:s|ring)?|live|reside|present|are there)';
  const where='(?:in|across|from|around|near|within|at)';
  const ranked=new RegExp('\\b(?:most (?:commonly|frequently|often) '+seen+'|most (?:common|reported|recorded|frequent)|commonest|(?:especially|particularly|predominantly|mostly|mainly|primarily|typically|commonly|frequently|usually) '+seen+'|top \\d+)\\b').test(t);
  const occurrence=new RegExp('\\b'+seen+'\\s+'+where+'\\b|\\b(?:can (?:i|we|you)|(?:i|we|you) can) (?:see|find|spot|observe)\\s+'+where+'\\b').test(t);
  if(!ranked&&!listNames&&!occurrence)return {text:t,ranked:false,listNames:false,local:false};
  t=t.replace(trailingNames,'')
   .replace(listPrefix,'list ')
   .replace(listCommand,'list ')
   .replace(/^(?:which|what)\s+(?:are\s+)?(?:of\s+)?(?:the\s+)?(?:names? of\s+)?(?:the\s+)?(?:species of\s+)?/,'')
   .replace(/^(list|how many)\s+(?:the\s+)?(?:species of\s+)/,'$1 ')
   .replace(new RegExp('^(?:most (?:commonly|frequently|often) '+seen+')\\s+'),'')
   .replace(new RegExp('\\b(?:most (?:commonly|frequently|often)|especially|particularly|predominantly|mostly|mainly|primarily|typically|commonly|frequently|usually)\\s+(?='+seen+'\\b)','g'),'')
   .replace(/\b(?:most common|commonest|most frequent)\b/g,'')
   .replace(new RegExp('\\s+(?:that\\s+|which\\s+)?(?:(?:(?:are|is|were|was|have been|has been|can be)\\s+))?'+seen+'\\s+('+where+')\\b','g'),(_,p)=>' '+(p==='from'?'in':p))
   .replace(new RegExp('\\s+(?:that\\s+)?(?:can (?:i|we|you)|(?:i|we|you) can) (?:see|find|spot|observe)\\s+(?='+where+'\\b)','g'),' ')
   .replace(/\s+/g,' ').trim();
  // A checklist/occurrence question can use a geographic genitive. "birds of
  // Assam" means records in Assam, but "species of genus X" remains taxonomic.
  if(listRequest&&!/\b(?:family|genus)\b/.test(t))t=t.replace(/\b(birds?|bird species|species)\s+(?:of|for)\s+/,'$1 in ');
  if(ranked)t=t.replace(/\s+(?:are|is|were)(?=\s+(?:in|near|around|across|within|at)\b|$)/,'').trim();
  return {text:t,ranked,listNames,local:ranked||occurrence||listRequest&&/\b(?:in|across|within|near|around|from)\b/.test(t)||/\b(?:names? of|checklist of|list)\b/.test(original)};
 }
 async function contextualCatalogue(input,previous,opts){
  const t=norm(input).replace(/[?.!]+$/,'');
  const w=catalogueWording(t);
  const onlyNames=/^(?:please )?(?:just (?:the )?names|(?:give|tell|show|list) (?:me )?(?:the |their |all (?:the )?)?names(?: of (?:them|these|these birds|these species))?|list (?:them|these birds|these species))$/.test(t);
  const ref=w.text.match(/^(?:these|those|them|these birds|these species|those birds|those species|ones|the above)(?:\s+((?:in|across|within|around|near|at)\s+.+))?$/);
  const rankedOnly=/^(?:(?:which (?:ones|of these|of them)|which birds) (?:are )?)?(?:the )?(?:most common|commonest|most reported|most frequent)$/.test(t);
  if(!onlyNames&&!ref&&!rankedOnly)return null;
  if(!previous)throw Error('Ask about a group of birds or a location first so I know which birds you mean.');
  const q={...previous,ids:previous.ids?.slice()??null,pt:previous.pt?{...previous.pt}:null,chart:'species',habitat:false,listNames:true,ranked:!onlyNames&&(rankedOnly||w.ranked||!!previous.ranked)};
  delete q.populationProxy;
  if(ref?.[1]){
   const newScope=await parse('birds '+ref[1],opts);
   for(const key of ['mask','district','place','pt','radius'])q[key]=newScope[key];
   if(/\b\d{4}\b/.test(ref[1])){q.start=newScope.start;q.end=newScope.end;delete q.relativeYears}
   if(newScope.month!==-1)q.month=newScope.month;
  }
  return validate(q,opts.birds);
 }
 function analyticalWording(text){
  let t=text.replace(/^(?:please\s+|(?:can|could|would) you\s+)+/,'').trim();
  const relative=t.match(/\b(?:over the |in the |for the |over |in |for )?(?:last|latest|past)\s+(\d{1,3})\s+years\b/);
  let relativeYears=0;
  if(relative){relativeYears=+relative[1];if(!int(relativeYears,1,MAX-MIN+1))throw Error('Choose between 1 and '+(MAX-MIN+1)+' available years.');t=t.replace(relative[0],' from '+(MAX-relativeYears+1)+' to '+MAX);}
  const timeIntent=/\b(?:trends?|over time|yearly|annual(?:ly)?|year wise|year by year|year on year|by year|per year|changed over time)\b/.test(t)||(/\b(?:graph|chart|plot|figure|visuali[sz]e)\b/.test(t)&&/\b\d{4}\s+(?:to|through|and|\s)\s*(?:\d{4})\b/.test(t));
  const populationProxy=timeIntent&&/\b(?:population|abundance)\b/.test(t);
  const how=t.match(/^how (?:has|have|did) (?:the )?(?:(population|abundance) of )?(.+?) (?:changed?|varied|fluctuated|evolved) over time(.*)$/);
  if(how)t=(how[1]?how[1]+' of ':'')+how[2]+how[3]+' over time';
  // Strip only a leading presentation request; graph alone need not mean annual.
  t=t.replace(/^(?:(?:provide|give|show|draw|create|generate|make|produce|plot)(?: me)?\s+)?(?:a |the )?(?:(?:line|bar|time series) )?(?:graph|chart|plot|figure|visuali[sz]ation)\s+(?:of |for |showing )?/,'');
  if(timeIntent){
   t=t.replace(/^(?:what (?:is|are)|how (?:is|are)|explain|describe|discuss|summari[sz]e)\s+(?:the\s+)?/,'');
   // Convert the requested population trajectory into a *report* trajectory.
   // Other scientific claims (prediction, density, percent change, etc.) stay blocked.
   t=t.replace(/\b(?:population|abundance)\s+trends?\s+(?:of|for)\s+/g,'')
      .replace(/\btrends?\s+(?:in|of)\s+(?:the )?(?:population|abundance)\s+(?:of|for)\s+/g,'')
      .replace(/\b(?:population|abundance)\s+trends?\b/g,'')
      .replace(/\b(?:the )?(?:population|abundance)\s+of\s+/g,'')
      .replace(/\b(?:population|abundance)(?=\s+(?:over time|by year|per year|in \d{4}|from \d{4})|$)/g,'');
   t=t.replace(/\b(?:report(?:ing)?|record|sighting|observation)\s+trends?\b(?:\s+(?:of|for))?/g,'')
      .replace(/\btrends?\s+(?:of|for|in)\s+/g,'')
      .replace(/\b(?:trends?|over time|year wise|year by year|year on year|yearly|annually)\b/g,' ');
  }
  t=t.replace(/\bmonth wise\b|\bmonth by month\b/g,'by month').replace(/\bstate wise\b|\bstate by state\b/g,'by state');
  // 'Compare X with Y' expresses the same taxon scope as 'Compare X and Y'.
  if(/^compare\s+/.test(t))t=t.replace(/\s+(?:with|versus)\s+/,' and ');
  t=t.replace(/\s+/g,' ').trim();
  if(/^(?:in|across|within|at|near|around|from)\s+/.test(t)&&timeIntent)t='reports '+t;
  return {text:t,timeIntent,populationProxy,relativeYears};
 }
 async function parseCanonical(input,{birds,states,aliases=()=>[],resolvePlace,current}){
  if(/(?:^|\s)-\d/.test(String(input)))throw Error('Use a positive radius and valid years.');
  let t=norm(input).replace(/[?.!]+$/,'');
  if(!t||t.length>500)throw Error('Enter a question of up to 500 characters.');
  const answer=faq(t);if(answer)return {faq:answer};
  if(/^(analyse|analyze|summarise|summarize|chart|export|show) (the |my )?(current|selected) (filters|selection|results|area|map)$/.test(t)){if(!current)throw Error('Choose a selection on the map first.');return validate({...current},birds);}
  const q=blank();
  // Fronted state or district clauses occur naturally in typed questions.
  // The comma split must resolve a known geographic scope before reordering.
  const front=t.match(/^(?:in|across|within) (.+)$/);
  if(front){
   for(const comma of [...front[1].matchAll(/,\s*/g)].reverse()){
    const prefix=front[1].slice(0,comma.index).trim(),rest=front[1].slice(comma.index+comma[0].length).trim();
    if(states.some(n=>norm(n)===prefix)||D?.resolve(prefix)||/^(?:north ?east india)$/.test(prefix)){
     if(!/\b(?:why|how does|how do|research|published|papers?|studies|literature)\b/.test(rest))t=rest+' in '+prefix;
     break;
    }
   }
  }
  const catalogue=catalogueWording(t);
  if(catalogue.ranked)q.ranked=true;
  if(catalogue.listNames)q.listNames=true;
  const wording=analyticalWording(catalogue.text);t=wording.text;
  if(wording.timeIntent)q.chart='year';
  if(wording.populationProxy)q.populationProxy=true;
  if(wording.relativeYears)q.relativeYears=wording.relativeYears;
  if(/\b(population|abundance|probability|predict|population trend|rare|rarest|endangered|endemic|endemism|exclusive(?:ly)?|restricted to|unique to|native to|only (?:found|occur)|migration|breeding|density|likely|best place|hotspots?|elevation|altitude|week|day|today|yesterday|last year|last month|recent|not|except|exclude|without|absence|percentage|percent|proportion|ratio|increase|decrease|correlation|p value|statistical significance|trend|trends)\b/.test(t))throw Error('This needs information or methods beyond the mapped report-count query. Try a named species, location and date range, or ask about data limitations.');
  // "Tell me about <bird group> of/in <place>" is a regional catalogue query,
  // not a general web query. Keep the geographical scope explicit.
  t=t.replace(/^(?:tell me about|information on|information about)\s+(.+?)\s+of\s+(.+)$/,'$1 in $2')
     .replace(/^(?:tell me about|information on|information about)\s+(?=.+?\s+(?:in|within|near|around)\s+)/,'');
  // Only understood words are removed. Unsupported leftovers must resolve exactly to a bird or place.
  if(/\b(?:by|per) year\b|\bannual\b/.test(t)){q.chart='year';t=t.replace(/\b(?:by|per) year\b|\bannual\b/g,' ');}
  else if(/\b(?:by|per) month\b|\bmonthly\b/.test(t)){q.chart='month';t=t.replace(/\b(?:by|per) month\b|\bmonthly\b/g,' ');}
  else if(/\b(?:by|per) state\b/.test(t)){q.chart='state';t=t.replace(/\b(?:by|per) state\b/g,' ');}
  const top=t.match(/\btop\s+(\d+)\b/);if(top){q.top=+top[1];t=t.replace(top[0],' ');}
  if(/\bhabitat\b/.test(t)){if(wording.timeIntent)throw Error('Pokkhi has a 2022 habitat snapshot, not historical habitat trends. Ask for habitat composition around a place.');q.habitat=true;t=t.replace(/\bhabitat(?: summary| composition)?\b/g,'birds');}
  let ranges=t.match(/\b(?:from\s+|between\s+)?(\d{4})\s*(?:to|through|and|\s)\s*(\d{4})\b/);
  if(ranges){q.start=+ranges[1];q.end=+ranges[2];t=t.replace(ranges[0],' ');}
  else{
   const since=t.match(/\b(?:from|since)\s+(\d{4})\b/);
   const y=t.match(/\b(?:in|during|for)\s+(\d{4})\b|\b(\d{4})\b$/);
   if(since){q.start=+since[1];t=t.replace(since[0],' ');}
   else if(y){q.start=q.end=+(y[1]||y[2]);t=t.replace(y[0],' ');}
  }
  if(/\b\d{4}\b/.test(t))throw Error('Use a single year or one inclusive year range.');
  const monthRx=new RegExp('\\b(?:in|during|for)\\s+('+MONTHS.join('|')+')\\b','i');
  const mo=t.match(monthRx);if(mo){q.month=MONTHS.findIndex(x=>norm(x)===norm(mo[1]));t=t.replace(mo[0],' ');}
  t=t.replace(/\b(?:all dates|all years|all months)\b/g,' ').replace(/\s+/g,' ').trim();
  const near=t.match(/\b(?:within\s+)?(\d+)\s*(?:km|kilometres?|kilometers?)\s*(?:of|around|from|near)\s+(.+)$/);
  if(near){q.radius=+near[1];q.place=near[2].trim();t=t.slice(0,near.index).trim();}
  else {
   const around=t.match(/\b(?:near|around)\s+(.+)$/);
   if(around){q.place=around[1].trim();t=t.slice(0,around.index).trim();}
  }
  const loc=t.match(/\b(?:in|across|at|within)\s+(.+)$/);
  if(loc){
   const scope=loc[1].trim();t=t.slice(0,loc.index).trim();
   if(/^(northeast india|north east india|all northeast india|all eight states|all states)$/.test(scope))q.mask=255;
   else {
    const parts=scope.split(/\s*(?:,| and )\s*/);
    const ids=parts.map(p=>states.findIndex(s=>norm(s)===p));
    if(ids.every(i=>i>=0))q.mask=ids.reduce((m,i)=>m|1<<i,0);
    else if(D?.resolve(scope)){const district=D.resolve(scope);q.district=district.id;q.mask=1<<district.state;}
    else if(/\bdistrict\b/.test(scope))throw Error('I could not find that district in the 2021 boundaries. Try the district name with its state, or choose a district on the map.');
    else if(!q.place&&(parts.length===1||(parts.length===2&&ids[0]<0&&ids[1]>=0))){q.place=scope;if(parts.length===2)q.mask=1<<ids[1];}
    else throw Error('Use recognised state or district names, or one place with a radius.');
   }
  }
  // Common request phrases, not arbitrary word deletion.
  t=t.replace(/^(?:please\s+)?(?:show(?: me)?|find(?: me)?|list|count|compare|plot|chart|export|analyse|analyze|summarise|summarize|how many|what are|what|which are|which|give me|tell me|provide me)\s+/,'')
   .replace(/^(?:the\s+)?(?:number of|total|most reported|reported)\s+/,'')
   .replace(/^(?:the\s+)?(?:reports?|records?|observations?|sightings?|report counts?|observation counts?|record counts?|sighting counts?)\s+(?:of|for)\s+/,'')
   .replace(/\s+(?:species|reports?|records?|observations?|sightings?)\s*$/,'')
   .replace(/^for\s+/,'').trim();
  Object.assign(q,resolveTaxon(t,birds,aliases));
  if(q.populationProxy&&q.ids===null&&!/\b(?:birds|species)\b/.test(t))throw Error('Which bird would you like to see? Explorer can graph its recorded reports, not population estimates.');
  if(q.place){
   if(q.place==='current pin'||q.place==='my pin'){if(!current?.pt)throw Error('Pin a location on the map first.');q.pt={...current.pt};q.place=current.place||'Current pin';}
   else {if(!resolvePlace)throw Error('Place lookup is unavailable.');const p=await resolvePlace(q.place);q.pt={lat:p.lat,lng:p.lng};q.place=p.name;if(p.stateExplicit&&Number.isInteger(p.stateIndex)&&p.stateIndex>=0&&q.mask===255)q.mask=1<<p.stateIndex;}
  }
  if(q.habitat&&!q.pt)throw Error(q.district?'District habitat totals are not available yet. Pin a location to see habitat within a circle.':'Habitat composition needs a pin and radius. Try "Habitat within 10 km of Tezpur".');
  return validate(q,birds);
 }
 // Second, independent local interpretation path. Instead of requiring a
 // sentence to start with a particular command, separate known geography,
 // presentation/occurrence intent and the exact remaining taxon. This is not
 // a generic bag-of-words search: residual conditions must be understood and
 // unknown entities, research claims, exclusions and multiple scopes fail shut.
 const CHECKLIST_INTENT=/\b(?:name|names|list|lists|listing|checklist|checklists|enumerate|mention|which|what|tell|show|provide|share|give|find|known|recorded|reported|seen|found|spotted|observed|encountered|occur|occurs|live|inhabit|inhabits|reside|present|birdlife)\b/;
 const CHECKLIST_UNSUPPORTED=/\b(?:why|how many|how much|how often|how long|research|published|papers?|scientific literature|evidence|studies|population|abundance|density|trends?|predict|likely|probability|endemic|endemism|native|exclusive(?:ly)?|unique|rare|rarest|rarity|threatened|endangered|vulnerable|conservation|winter|summer|migration|migrant|migratory|resident|breeding|nesting|diet|food|eat|feeding|insect|insectivorous|forest|wetland|grassland|habitat|plumage|appearance|identification|identify|photographs?|photos?|images?|sounds?|calls?|compare|difference|not|never|except|exclude|without|absence|only|versus|vs|today|yesterday|recent|latest|this year|last year|last month|current|percentage|percent|proportion|graph|chart|plot|export|by year|by month|by state|per year|per month|count|number|top)\b/;
 // Neutral words are removable only within an explicit checklist request, and
 // only AFTER geographic/date spans are resolved. The remaining taxon must
 // resolve in full, not simply contain a word such as "bird".
 const CHECKLIST_WORDS=new Set(('a an the all every some each any complete full comprehensive entire of for to in from at across by on and or that which what who there here can could may might will would should do does did is are was were be been being have has had i we you me us my our your them their please kindly thanks thank want need like love know learn get give gimme provide share send tell show showme find findout see name names naming list lists listing checklist checklists enumerate mention specify include tellme sort sorts type types kind kinds species birdlife avifauna recorded record records reported report reports observed observations sighting sightings sighted seen found spotted spot encounter encountered occur occurs occurring occurrence occurrences inhabit inhabits inhabiting live lives living reside resides residing present known exist exists existing discover documented documented available visiting visit commonly frequently often generally particularly especially mainly mostly typically usually').split(' '));
 function checklistSubject(words,{birds,aliases}){
  // "Bird species" and "species of birds" mean the entire bird catalogue.
  // Keep species if it is the only explicit taxon; do not delete real taxon
  // words such as Black, Common or Oriental from a name.
  const explicitBird=words.some(x=>/^(?:birds?|species|birdlife|avifauna|checklists?)$/.test(x));
  const clearList=words.some(x=>/^checklists?$/.test(x))||words.some(x=>/^(?:what|which)$/.test(x))&&words.some(x=>/^(?:see|find|spot|observe|occur|occurs)$/.test(x));
  let terms=words.filter(x=>!CHECKLIST_WORDS.has(x)).join(' ').trim();
  if(!terms){if(!explicitBird&&!clearList)return null;terms='birds';}
  else if(/^(?:birds?|bird species)$/.test(terms))terms='birds';
  else terms=terms.replace(/^birds? (?=.+)/,'').replace(/\s+birds?$/,'');
  if(!terms)return null;
  let tax;
  // Resolve the whole surviving phrase. No partial-name inference or selecting
  // a neighbouring species when an unknown condition or qualifier remains.
  try{tax=resolveTaxon(terms,birds,aliases);}catch{return null;}
  if(tax.inferredNames?.length)return null;
  return {terms,tax};
 }
 function checklistGeographies(tokens,states){
  const found=[];
  for(let i=0;i<tokens.length;i++)for(let end=Math.min(tokens.length,i+8);end>i;end--){
   const key=tokens.slice(i,end).join(' ');
   const isRegion=/^(?:all )?(?:north east|northeast|north eastern) india$/.test(key);
   const state=states.findIndex(n=>norm(n)===key);
   let d=null;if(!isRegion&&state<0){try{d=D?.resolve(key);}catch{continue;}}
   if(isRegion||state>=0||d){found.push({i,end,key,scope:d?D.label(d.id):state>=0?states[state]:'Northeast India'});break;}
  }
  // Prefer the longest single exact geographical expression, e.g. Sonitpur
  // district Assam rather than the two component names. Do not collapse two
  // different requested areas into one.
  found.sort((a,b)=>(b.end-b.i)-(a.end-a.i)||a.i-b.i);
  const best=found[0];
  if(!best||found.some(x=>x.end<=best.i||x.i>=best.end))return null;
  return best;
 }
 async function recoverChecklist(input,opts){
  const raw=norm(input).replace(/[?.!]+$/,'');
  if(!raw||raw.length>500||!CHECKLIST_INTENT.test(raw)||CHECKLIST_UNSUPPORTED.test(raw))return null;
  // Do not reduce a place-radius question to the whole state or district:
  // those have their own strict parser and are otherwise for the model.
  if(/\b(?:near|around|within|km|kilometres?|kilometers?)\b/.test(raw))return null;
  // Reuse the canonical date parser. Extract at most one year range or year
  // and one month with an explicit date introducer; all other numbers and
  // unresolved month words remain in the residual and prevent recovery.
  let t=raw,dates=[];
  const year=t.match(/\b(?:from\s+|between\s+)?\d{4}\s*(?:to|through|and|\s)\s*\d{4}\b|\b(?:from|since|in|during|for)\s+\d{4}\b|\b\d{4}\b$/);
  if(year){dates.push(year[0]);t=t.replace(year[0],' ');}
  const month=t.match(new RegExp('\\b(?:in|during|for)\\s+(?:'+MONTHS.join('|')+')\\b','i'));
  if(month){dates.push(month[0]);t=t.replace(month[0],' ');}
  if(/\d/.test(t))return null;
  // Name format is presentation, not biological content. Both common and
  // scientific names are already returned in the checklist.
  t=t.replace(/\b(?:most (?:common|frequent|reported|recorded|often)|commonest)\b/g,' ').replace(/\b(?:english|common|scientific|assamese) names?\b/g,'names').replace(/\bi'd\b/g,'i would').replace(/\b(?:you're|we're)\b/g,'you are');
  const tokens=t.replace(/[,;:?!\.()[\]]/g,' ').split(/\s+/).filter(Boolean);
  const scope=checklistGeographies(tokens,opts.states);
  if(!scope)return null;
  const subject=checklistSubject([...tokens.slice(0,scope.i),...tokens.slice(scope.end)],opts);
  if(!subject)return null;
  const ranked=/\b(?:most (?:common|frequent|reported|recorded|often)|(?:especially|commonly|frequently|typically|usually|mainly|mostly|particularly) (?:found|seen|reported|recorded|observed|encountered|spotted|occur|occurs))\b/.test(raw);
  const query='list '+subject.terms+' in '+scope.scope+(dates.length?' '+dates.join(' '):'');
  // The final query goes through the same validation, district data and date
  // limits as every normal Explorer query. No invented coordinates or counts.
  let q;try{q=await parseCanonical(query,opts);}catch{return null;}
  if(q.faq||q.pt||JSON.stringify(q.ids)!==JSON.stringify(subject.tax.ids))return null;
  q.listNames=true;q.ranked=ranked;q.interpretedQuery=query;
  return validate(q,opts.birds);
 }
 async function parse(input,opts){
  // Exclude invalid raw inputs before either interpretation path.
  if(/(?:^|\s)-\d/.test(String(input)))return parseCanonical(input,opts);
  // Exact, fully explained entity recovery takes precedence for ordinary
  // checklist requests. In particular it cannot misread a trailing "name
  // them" as part of the place, or let a permissive place resolver broaden it.
  const recovered=await recoverChecklist(input,opts);
  if(recovered)return recovered;
  return parseCanonical(input,opts);
 }
 function analyse(q,{birds,states,data,years,distance}){
  validate(q,birds);
  if(!data)throw Error('Report data is not ready.');
  const full=q.start===MIN&&q.end===MAX;
  const needsYears=!full||q.chart==='year';
  if(needsYears&&!years)throw Error('Yearly index is not ready.');
  const ids=q.ids===null?null:new Set(q.ids);
  const species=new Uint32Array(birds.length),months=new Uint32Array(13),stateCounts=new Uint32Array(states.length),yearCounts=new Uint32Array(MAX-MIN+2);
  const seriesIds=q.chart==='year'&&!q.group&&q.ids?.length>1&&q.ids.length<=6?q.ids:[];
  const seriesCounts=new Map(seriesIds.map(i=>[i,new Uint32Array(MAX-MIN+2)]));
  const stateSpecies=states.map(()=>new Set());
  let total=0,locations=0;
  for(const site of data.sites){
   if(!(q.mask&(1<<site.st)))continue;
   if(q.district&&!D.contains(q.district,site.lat,site.lng))continue;
   if(q.pt&&(Math.abs(site.lat-q.pt.lat)>q.radius*1000/110000||Math.abs(site.lng-q.pt.lng)>q.radius*1000/95000||distance(q.pt,[site.lat,site.lng])>q.radius*1000))continue;
   let siteTotal=0;
   for(let j=site.start;j<site.end;j++){
    const k=data.key[j]>>4,m=data.key[j]&15;
    if(ids&&!ids.has(k)||!periodOK(m,q.month))continue;
    let n=data.amount[j];
    if(needsYears){
     n=0;
     for(let p=years.offsets[j];p<years.offsets[j+1];p++){
      const y=years.year[p],a=years.amount[p],actual=y+1802;
      if(y>223||(!full&&(actual<q.start||actual>q.end)))continue;
      n+=a;yearCounts[y]+=a;if(seriesCounts.has(k))seriesCounts.get(k)[y]+=a;
     }
     if(full&&n!==data.amount[j])throw Error('Annual and mapped counts disagree. No figure was generated.');
    }
    if(!n)continue;
    species[k]+=n;months[m]+=n;stateCounts[site.st]+=n;siteTotal+=n;
    if(birds[k].rank==='species')stateSpecies[site.st].add(k);
   }
   if(siteTotal){locations++;total+=siteTotal;}
  }
  const entries=birds.flatMap((x,i)=>species[i]||(ids&&ids.has(i))?[{id:i,label:x.name,sci:x.sci,rank:x.rank,reports:species[i]}]:[]).sort((a,b)=>b.reports-a.reports||a.label.localeCompare(b.label));
  const nSpecies=entries.filter(x=>x.rank==='species'&&x.reports>0).length,groups=entries.filter(x=>x.rank==='group'&&x.reports>0).length;
  const rows=q.chart==='year'?Array.from({length:q.end-q.start+1},(_,i)=>({label:String(q.start+i),reports:yearCounts[q.start+i-1802]})):
   q.chart==='month'?MONTHS.map((label,i)=>({label,reports:months[i+1]})).filter((x,i)=>periodOK(i+1,q.month)):
   q.chart==='state'?states.flatMap((label,i)=>q.mask&(1<<i)?[{label,reports:stateCounts[i],species:stateSpecies[i].size}]:[]):
   entries;
  const unknown=q.chart==='year'?yearCounts[0]:q.chart==='month'?months[0]:0;
  // Invariant: chart and accompanying table must reconcile to report total.
  if(rows.reduce((a,x)=>a+x.reports,0)+unknown!==total)throw Error('Result totals disagree. No figure was generated.');
  const series=seriesIds.map(id=>({id,label:birds[id].name,values:rows.map(r=>seriesCounts.get(id)[+r.label-1802]),unknown:seriesCounts.get(id)[0]}));
  if(series.length&&rows.some((row,i)=>series.reduce((n,s)=>n+s.values[i],0)!==row.reports))throw Error('Species series and combined totals disagree.');
  return {total,nSpecies,groups,locations,entries,rows,unknown,q,series};
 }
 function annualSummary(result){
  if(result.q.chart!=='year')return null;
  const known=result.rows.filter(r=>r.reports>0);if(!known.length)return null;
  const peak=known.reduce((a,b)=>b.reports>=a.reports?b:a);
  // Compare equal five-year calendar windows, not only years with records.
  const rows=result.rows;
  const window=rows.length>=10?{earlier:rows.slice(-10,-5),later:rows.slice(-5)}:null;
  const period=rs=>({start:rs[0].label,end:rs[rs.length-1].label,reports:rs.reduce((n,r)=>n+r.reports,0)});
  return {first:known[0],last:known[known.length-1],peak,yearsWithReports:known.length,knownTotal:result.total-result.unknown,comparison:window?{earlier:period(window.earlier),later:period(window.later)}:null};
 }
 function scopeLabel(q,states){
  const region=q.district?D.label(q.district)+' · 2021 boundary':q.mask===255?'Northeast India':states.filter((_,i)=>q.mask&(1<<i)).join(', ');
  return q.pt?q.radius+' km around '+(q.place||'selected pin')+(!q.district&&(q.mask===255||norm(q.place).endsWith(', '+norm(region)))?'':' · '+region):region;
 }
 function metadata(result,birds,states){
  const q=result.q;
   return {title:taxLabel(q,birds),scope:scopeLabel(q,states),period:dateLabel(q),chart:q.chart,report_count:result.total,species_count:result.nSpecies,historical_groups:result.groups,locations:result.locations,unknown:result.unknown,...(q.inferredNames?.length?{name_resolution:q.inferredNames.map(x=>x.input+' → '+x.name).join('; ')}:{}),...(q.populationProxy?{interpretation:'Report trend shown instead of a population or abundance estimate.'}:{}),...(q.knowledge||q.traitProfile?{biological_reference:'The SoIB Partnership (2023), State of India’s Birds, https://doi.org/10.5281/zenodo.11124589; dated trait classification joined by unambiguous scientific name, not an occurrence-data source.'}:{}),...(q.ranked?{ranking_basis:'Ranked by mapped reports in these filters, not relative abundance, endemicity or geographic preference.'}:{}),citation:CITATION,limitations:LIMITS+(includesWhistlingHistory(q.ids,birds)?' '+WHISTLING_NOTE:'')+(q.district?' '+D.attribution+' Reports assigned by mapped coordinates within the 2021 boundary and recorded state; not historical administrative units.':'')};
 }
 function csvCell(value){let s=String(value??'');if(/^[=+@\-\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';}
 function csv(result,birds,states){
  const m=metadata(result,birds,states),series=result.series||[], lines=[['Pokkhi Explorer — report summary'],...Object.entries(m),['Publisher citations','https://pokkhi.in/explorer/gbif-citations.txt'],[],['Category','Scientific name','Taxonomic rank','Reports','Species (state breakdown only)',...series.map(s=>s.label+' reports')]];
  for(const [i,r] of result.rows.entries())lines.push([r.label,r.sci||'',r.rank||'',r.reports,r.species??'',...series.map(s=>s.values[i])]);
  if(result.unknown)lines.push(['Date uncertain','','',result.unknown,'',...series.map(s=>s.unknown)]);
  return '\uFEFF'+lines.map(r=>r.map(csvCell).join(',')).join('\r\n');
 }
 function svg(result,birds,states){
  const m=metadata(result,birds,states),year=result.q.chart==='year',rows=result.q.chart==='species'?result.rows.slice(0,result.q.top):result.rows;
  const series=result.series||[],colors=['#205b43','#176eab','#a25416','#7355a4','#b13a66','#50642e'];
  const peak=Math.max(1,...(series.length?series.flatMap(s=>s.values):rows.map(r=>r.reports))),w=1100,plotLeft=year?100:325,plotWidth=year?930:610,top=series.length?154+Math.ceil(series.length/3)*29:146,barHeight=32,plotHeight=year?325:Math.max(60,rows.length*barHeight),h=top+plotHeight+150;
  let graphics='';
  if(year){
   const base=top+plotHeight,upper=Math.max(4,Math.ceil(peak/4)*4),x=i=>plotLeft+(rows.length===1?plotWidth/2:plotWidth*i/Math.max(1,rows.length-1)),y=n=>base-plotHeight*n/upper;
   for(let i=0;i<=4;i++){const ordinate=upper*i/4,py=y(ordinate);graphics+='<line x1="'+plotLeft+'" y1="'+py+'" x2="'+(plotLeft+plotWidth)+'" y2="'+py+'" stroke="#d6e1db"/><text x="'+(plotLeft-10)+'" y="'+(py+5)+'" text-anchor="end" font-size="16">'+format(ordinate)+'</text>';}
   graphics+='<text x="25" y="'+(top+plotHeight/2)+'" transform="rotate(-90 25 '+(top+plotHeight/2)+')" text-anchor="middle" font-size="16">Mapped reports</text>';
   for(const [j,s] of (series.length?series:[{label:m.title,values:rows.map(r=>r.reports)}]).entries()){
    const color=colors[j],dash=j%3===1?'8 4':j%3===2?'3 4':'';
    if(series.length){const lx=40+(j%3)*350,ly=152+Math.floor(j/3)*29;graphics+='<line x1="'+lx+'" y1="'+ly+'" x2="'+(lx+32)+'" y2="'+ly+'" stroke="'+color+'" stroke-width="4" stroke-dasharray="'+dash+'"/><text x="'+(lx+40)+'" y="'+(ly+5)+'" font-size="15">'+esc(s.label.length>31?s.label.slice(0,29)+'…':s.label)+'</text>';}
    graphics+='<polyline points="'+s.values.map((n,i)=>x(i).toFixed(2)+','+y(n).toFixed(2)).join(' ')+'" fill="none" stroke="'+color+'" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="'+dash+'"/>';
    s.values.forEach((n,i)=>{if(n||rows.length<35)graphics+='<circle cx="'+x(i)+'" cy="'+y(n)+'" r="'+(rows.length>70?2.5:4)+'" fill="'+color+'"><title>'+esc(s.label+' · '+rows[i].label+': '+format(n)+' reports')+'</title></circle>';});
   }
   rows.forEach((r,i)=>{if(i===0||i===rows.length-1||i%Math.ceil(rows.length/8)===0&&i<rows.length-3)graphics+='<text x="'+x(i)+'" y="'+(base+23)+'" font-size="16" text-anchor="middle">'+r.label+'</text>';});
   graphics+='<text x="'+(plotLeft+plotWidth/2)+'" y="'+(base+46)+'" font-size="15" text-anchor="middle">Report year</text>';
  } else {
   rows.forEach((r,i)=>{const y=top+i*barHeight;graphics+='<text x="'+(plotLeft-12)+'" y="'+(y+19)+'" text-anchor="end" font-size="16">'+esc(r.label.length>34?r.label.slice(0,32)+'…':r.label)+'</text><rect x="'+plotLeft+'" y="'+(y+4)+'" width="'+(plotWidth*r.reports/peak)+'" height="22" rx="3" fill="#205b43"><title>'+esc(r.label)+': '+r.reports+'</title></rect><text x="'+(plotLeft+plotWidth*r.reports/peak+9)+'" y="'+(y+20)+'" font-size="15">'+format(r.reports)+'</text>';});
  }
  const suffix=(result.q.chart==='species'&&result.rows.length>rows.length?' · Top '+rows.length+' by report count':'')+(result.unknown?' · '+format(result.unknown)+' with uncertain date not plotted':'');
  const scope=m.scope.length>105?m.scope.slice(0,102)+'…':m.scope,title=m.title.length>105?m.title.slice(0,102)+'…':m.title;
  return '<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" role="img"><title>'+esc(m.title+' — reports by '+result.q.chart)+'</title><desc>'+esc(m.scope+'; '+m.period+'; '+CITATION+'; '+LIMITS)+'</desc><rect width="100%" height="100%" fill="white"/><g font-family="Arial,sans-serif" fill="#193e30"><text x="36" y="35" font-size="15" font-weight="bold">POKKHI EXPLORER · REPORTS BY '+result.q.chart.toUpperCase()+'</text><text x="36" y="69" font-size="24" font-weight="bold">'+esc(title)+'</text><text x="36" y="98" font-size="17">'+esc(scope+' · '+m.period)+'</text><text x="36" y="125" font-size="16">'+esc(format(result.total)+' mapped reports · '+format(result.nSpecies)+' species'+suffix)+'</text>'+graphics+'<line x1="36" x2="1064" y1="'+(h-82)+'" y2="'+(h-82)+'" stroke="#d6e1db"/><text x="36" y="'+(h-59)+'" font-size="13">Source: GBIF download 10.15468/dl.htsx8w (30 Dec 2026) · AviList v2026 · CC BY-NC 4.0</text><text x="36" y="'+(h-39)+'" font-size="13">Mapped reports are not individual birds. Partial eBird coverage; reporting effort varies.</text><text x="36" y="'+(h-19)+'" font-size="13">Credit Pokkhi Explorer and contributing publishers. No reports does not mean absence.</text></g></svg>';
 }
 // Typed tool boundary. Natural language is interpreted by the model; these
 // functions resolve identifiers against authoritative local catalogues, not
 // by translating a model-written sentence through the old query parser.
 const toolOps=['list','rank','count','trend','compare','habitat','traits','profile','rank_areas'];
 const toolKeys=['operation','taxa','area_type','area','states','from_year','to_year','month','radius_km','group_by','limit','order','use_previous','filters','population_proxy','area_unit','metric'];
 function toolTaxon(term,birds,aliases){
  try{return resolveTaxon(term,birds,aliases);}catch(e){
   if(/^[a-z]{4,}$/i.test(term)&&!term.endsWith('s'))return resolveTaxon(term+'s',birds,aliases);
   throw e;
  }
 }
 // Exact entity protection, independent of model choice. Use longest matching
 // names first so a species is not broadened to its family by the guard.
 function namedConstraints(text,birds,aliases){
  const clean=s=>' '+norm(s).replace(/[^\p{L}\p{N}']+/gu,' ').trim()+' ';
  const phrase=clean(text),hits=[];
  const addHit=(term,ids)=>{if(ids?.length&&phrase.includes(clean(term)))hits.push({term:clean(term),ids});};
  for(const [i,b] of birds.entries())for(const n of namesFor(b,aliases))if(n.length>=5)addHit(n,expandWhistling([i],birds));
  const terms=new Set([...Object.keys(GROUPS),...Object.keys(GROUPS).map(s=>s.replace(/s$/,'')),'warbler','warblers']);
  for(const b of birds)if(b.rank==='species'){
   const tail=norm(b.name).split(' ').at(-1);
   if(tail.length>=4&&!['bird','common','eastern','western','northern','southern'].includes(tail)){
    terms.add(tail);terms.add(tail+'s');
   }
   if(b.family)terms.add(norm(b.family));
  }
  for(const term of terms)if(phrase.includes(clean(term))){
   try{addHit(term,toolTaxon(term,birds,aliases).ids);}catch{}
  }
  return hits.filter(x=>!hits.some(y=>y.term.length>x.term.length&&y.term.includes(x.term)));
 }
 function guardTool(q,text,opts){
  const {birds,states,aliases}=opts,phrase=' '+norm(text).replace(/[^\p{L}\p{N}']+/gu,' ').trim()+' ';
  const hits=namedConstraints(text,birds,aliases);
  if(hits.length&&(!q.ids||hits.some(h=>!h.ids.every(id=>q.ids.includes(id)))))throw Error('The proposed query dropped a named bird or bird group.');
  const explicitDistricts=D.catalogue.filter(x=>phrase.includes(' '+norm(x.name)+' '));
  if(explicitDistricts.length===1&&!q.pt&&q.district!==explicitDistricts[0].id)throw Error('The proposed query dropped the requested district.');
  const stateIds=states.flatMap((s,i)=>phrase.includes(' '+norm(s)+' ')?[i]:[]);
  if(stateIds.length&&!q.pt&&q.mask!==stateIds.reduce((m,i)=>m|1<<i,0))throw Error('The proposed query dropped or broadened the requested state.');
  const years=[...String(text).matchAll(/\b(\d{4})\b/g)].map(m=>+m[1]).filter(y=>y>=MIN&&y<=MAX);
  if(years.length&&(years.some(y=>y<q.start||y>q.end)||(q.start===MIN&&q.end===MAX&&years.length===1)))throw Error('The proposed query dropped the requested year.');
  const km=String(text).match(/\b(\d+)\s*(?:km|kilometres?|kilometers?)\b/i);if(km&&(!q.pt&&!(q.operation==='rank_areas'&&q.areaUnit==='place')||q.radius!==+km[1]))throw Error('The proposed query dropped the requested distance.');
  const geographic=geographicIntent(text);
  if(geographic&&q.operation!=='rank_areas')throw Error('The proposed query lost the geographic ranking; rank places, districts or states by recorded species or reports.');
  if(geographic&&q.operation==='rank_areas'&&(q.areaUnit!==geographic.unit||q.areaMetric!==geographic.metric||q.rankingOrder!==geographic.order))throw Error('The proposed geographic ranking used the wrong area unit, metric or order.');
  if(q.operation==='rank_areas'){
   const months=MONTHS.flatMap((m,i)=>new RegExp('\\b'+m.toLowerCase()+'\\b').test(norm(text))?[i]:[]);
   if(months.length===1&&q.month!==months[0])throw Error('The proposed geographic ranking dropped the requested month.');
   if(months.length>1)throw Error('Geographic ranking currently supports one selected month or all months. Choose one month or all dates.');
   const top=String(text).match(/\btop\s+(\d+)\b/i);if(top&&q.top!==+top[1])throw Error('The proposed geographic ranking dropped the requested number of areas.');
  }
  const ranked=/\b(?:most|least|highest|lowest|top\s+\d+|commonest|maximum|minimum)\b/i.test(text);
  if(ranked&&q.chart==='species'&&!q.ranked&&q.operation!=='rank_areas'&&q.operation!=='traits'&&q.operation!=='profile')throw Error('The proposed query lost the requested ranking.');
  return q;
 }
 function protectTraits(args,text,knowledge,states){
  const exact=knowledge?.interpret(text,{norm},states);
  // An independently recognised reference filter is attached directly to the
  // structured tool. No model-generated query string is parsed.
  if(exact?.kind==='traits'){
   const mapped=exact.filters;
   if(!args.filters||!knowledge.validFilters(args.filters)||mapped.some(f=>!args.filters.some(x=>x.field===f.field&&x.value===f.value)))
    return {...args,operation:args.operation==='rank_areas'?'rank_areas':'traits',filters:mapped,group_by:'species'};
   return {...args,operation:args.operation==='rank_areas'?'rank_areas':'traits',group_by:'species'};
  }
  const requirements=[];
  if(/\b(?:endemic\w*|exclusive(?:ly)? found|only found)\b/i.test(text))requirements.push('endemic');
  if(/\b(?:threatened|endangered|vulnerable|critically endangered|near threatened|least concern)\b/i.test(text))requirements.push('status');
  if(/\b(?:winter migrants?|summer migrants?|resident birds?|migratory birds?|migrant species)\b/i.test(text))requirements.push('migration');
  if(requirements.length&&args.operation!=='profile'&&(!knowledge?.validFilters(args.filters)||requirements.some(field=>!args.filters.some(f=>f.field===field))))throw Error('The proposed query dropped a requested biological classification. Use the dated reference traits tool, not a generic bird checklist.');
  if(requirements.length&&args.operation!=='profile')return {...args,operation:args.operation==='rank_areas'?'rank_areas':'traits',group_by:'species'};
  return args;
 }
 async function resolveTool(args,opts,text='',previous=null){
  const {birds,states,aliases,resolvePlace}=opts;
  if(!args||typeof args!=='object'||Array.isArray(args)||Object.keys(args).some(k=>!toolKeys.includes(k))||!toolOps.includes(args.operation))throw Error('Unsupported data tool arguments.');
  if(args.use_previous!==undefined&&typeof args.use_previous!=='boolean')throw Error('Invalid conversation reference.');
  if(args.use_previous&&!previous)throw Error('There is no previous data selection to refine.');
  const q=args.use_previous?{...previous,ids:previous.ids?.slice()??null,pt:previous.pt?{...previous.pt}:null}:{...blank()};
  q.operation=args.operation;
  if(q.operation==='rank_areas'){q.areaUnit=args.area_unit||previous?.areaUnit||'place';q.areaMetric=args.metric||previous?.areaMetric||'species';}else{delete q.areaUnit;delete q.areaMetric;}
  delete q.interpretedQuery;delete q.relativeYears;delete q.knowledge;delete q.traitProfile;
  q.listNames=['list','rank','traits'].includes(args.operation);
  q.ranked=args.operation==='rank';q.rankingOrder=args.order||(args.use_previous?previous?.rankingOrder:'')||'desc';q.habitat=args.operation==='habitat';
  if(!['asc','desc'].includes(q.rankingOrder))throw Error('Choose a valid ranking direction.');
  if(args.taxa!==undefined){
   if(!Array.isArray(args.taxa)||args.taxa.length>15||args.taxa.some(t=>typeof t!=='string'||!t.trim()||t.length>120))throw Error('Invalid bird names.');
   const resolved=args.taxa.map(t=>toolTaxon(t,birds,aliases));
   if(resolved.some(r=>r.ids===null)&&resolved.length>1)throw Error('A named bird group cannot be combined with all birds.');
   q.ids=resolved.length&&resolved[0].ids!==null?[...new Set(resolved.flatMap(r=>r.ids))]:null;
   q.group=resolved.length===1?resolved[0].group:'';q.inferredNames=resolved.flatMap(r=>r.inferredNames||[]);
  }
  if(args.area_type!==undefined){
   if(!['region','state','district','place','map'].includes(args.area_type))throw Error('Unsupported geographical scope.');
   if(args.area!==undefined&&(typeof args.area!=='string'||args.area.length>120))throw Error('Invalid area.');
   q.mask=255;q.district=null;q.pt=null;q.place='';
   const stateMask=values=>{
    if(!Array.isArray(values)||!values.length||values.length>8)throw Error('Choose recognised Northeast Indian states.');
    let mask=0;for(const name of values){const i=states.findIndex(s=>norm(s)===norm(name));if(i<0)throw Error('Outside the Explorer study area: '+name);mask|=1<<i;}return mask;
   };
   if(args.area_type==='state')q.mask=stateMask(args.states?.length?args.states:[args.area]);
   else if(args.area_type==='district'){
    const district=D.resolve(args.area||'');
    if(!district)throw Error('Choose a recognised district.');
    q.district=district.id;q.mask=1<<D.info(district.id).state;
   }else if(args.area_type==='place'){
    const loc=await resolvePlace(args.area||'');
    q.pt={lat:loc.lat,lng:loc.lng};q.place=loc.name;
    if(loc.stateExplicit&&loc.stateIndex>=0)q.mask=1<<loc.stateIndex;
   }else if(args.area_type==='map'){
    if(!opts.current)throw Error('No map selection available.');
    for(const key of ['mask','district','pt','place','radius'])q[key]=opts.current[key];
   }else if(args.area&&!/^(?:all |entire )?(?:northeast india|north east india|ner|region|all)$/i.test(norm(args.area)))throw Error('Explorer covers Northeast India, not the entire country.');
  }
  for(const [key,target] of [['from_year','start'],['to_year','end'],['radius_km','radius'],['limit','top']])if(args[key]!==undefined)q[target]=args[key];
  if(args.month!==undefined){if(!int(args.month,0,12))throw Error('Choose a month from 1 to 12 (0 for all).');q.month=args.month-1;}
  q.chart=args.group_by||(['trend'].includes(q.operation)?'year':q.operation==='compare'&&q.ids?.length>1?'species':'species');
  if(q.operation==='rank_areas')q.chart='species';
  if(q.operation==='rank'&&q.chart!=='species')throw Error('Species ranking requires species grouping.');
  if(q.operation==='habitat'&&!q.pt)throw Error('Choose a place or a map pin for habitat composition.');
  if(args.population_proxy!==undefined&&typeof args.population_proxy!=='boolean')throw Error('Invalid population proxy flag.');
  q.populationProxy=!!args.population_proxy||q.chart==='year'&&/\b(?:population|abundance)\b/i.test(text);
  validate(q,birds);guardTool(q,text,opts);
  return q;
 }
 // Geographic aggregation is a different dimension from ranking bird names.
 // A location contributes a species once regardless of repeat/monthly reports.
 // Reuse the same corrected counts, filters and approximate coordinates as the
 // existing map and query engine. No network or model needed for calculation.
 const bitCount=v=>{v-=(v>>>1)&0x55555555;v=(v&0x33333333)+((v>>>2)&0x33333333);return (((v+(v>>>4))&0x0f0f0f0f)*0x01010101)>>>24;};
 function rankAreas(q,{birds,states,data,years,distance,places=[]}){
  validate(q,birds);
  if(q.operation!=='rank_areas'||!data)throw Error('A geographic ranking needs loaded occurrence data.');
  const full=q.start===MIN&&q.end===MAX;
  if(!full&&!years)throw Error('Yearly index is not ready.');
  const wanted=q.ids===null?null:new Set(q.ids),words=Math.ceil(birds.length/32),cells=[],buckets=new Map(),step=.2;
  const cellKey=(y,x)=>y+':'+x;
  const within=(pt,site,r)=>Math.abs(site.lat-pt.lat)<=r*1000/110000&&Math.abs(site.lng-pt.lng)<=r*1000/95000&&distance(pt,[site.lat,site.lng])<=r*1000;
  for(const site of data.sites){
   if(!(q.mask&(1<<site.st))||q.district&&!D.contains(q.district,site.lat,site.lng)||q.pt&&!within(q.pt,site,q.radius))continue;
   let reports=0;const bits=new Uint32Array(words);
   for(let j=site.start;j<site.end;j++){
    const id=data.key[j]>>4,m=data.key[j]&15;
    if(wanted&&!wanted.has(id)||!periodOK(m,q.month))continue;
    let n=data.amount[j];
    if(!full){
     n=0;for(let k=years.offsets[j];k<years.offsets[j+1];k++){
      const yr=years.year[k]+1802;if(yr>=q.start&&yr<=q.end)n+=years.amount[k];
     }
    }
    if(!n)continue;
    reports+=n;if(birds[id].rank==='species')bits[id>>>5]|=1<<(id&31);
   }
   if(!reports)continue;
   const row={site,bits,reports};cells.push(row);
   const key=cellKey(Math.floor(site.lat/step),Math.floor(site.lng/step));
   if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(row);
  }
  function summary(rows,accept,meta){
   const bits=new Uint32Array(words);let reports=0,locations=0;
   for(const row of rows)if(accept(row.site)){reports+=row.reports;locations++;for(let w=0;w<words;w++)bits[w]|=row.bits[w];}
   return {...meta,species:bits.reduce((n,v)=>n+bitCount(v),0),reports,locations};
  }
  let rows,candidates;
  if(q.areaUnit==='state'){
   rows=states.flatMap((label,i)=>q.mask&(1<<i)?[summary(cells,s=>s.st===i,{label,mask:1<<i})]:[]);candidates=rows.length;
  }else if(q.areaUnit==='district'){
   const ds=D.catalogue.filter(x=>q.mask&(1<<x.state));
   rows=ds.map(x=>summary(cells,s=>s.st===x.state&&D.contains(x.id,s.lat,s.lng),{label:D.label(x.id),district:x.id,mask:1<<x.state}));candidates=rows.length;
  }else{
   // Compare fixed-area circles around actual named gazetteer centres, not
   // administrative or protected-area extents. Nearby circles can overlap.
   if(!Array.isArray(places)||!places.length)throw Error('The named-place gazetteer is unavailable.');
   const seen=new Set(),eligible=places.filter(p=>{
    if(!p||typeof p.name!=='string'||!p.name.trim()||!int(p.state,0,states.length-1)||!(q.mask&(1<<p.state))||!Number.isFinite(p.lat)||!Number.isFinite(p.lng)||p.lat<21||p.lat>30||p.lng<87||p.lng>98)return false;
    if(q.district&&!D.contains(q.district,p.lat,p.lng)||q.pt&&!within(q.pt,p,q.radius))return false;
    const key=norm(p.name)+':'+p.state+':'+p.lat+':'+p.lng;if(seen.has(key))return false;seen.add(key);return true;
   });
   candidates=eligible.length;
   rows=eligible.map(p=>{
    const radius=q.radius,near=[];
    for(let y=Math.floor((p.lat-radius*1000/110000)/step);y<=Math.floor((p.lat+radius*1000/110000)/step);y++)
     for(let x=Math.floor((p.lng-radius*1000/95000)/step);x<=Math.floor((p.lng+radius*1000/95000)/step);x++)near.push(...(buckets.get(cellKey(y,x))||[]));
    return summary(near,s=>within(p,s,radius),{label:p.name+', '+states[p.state],pt:{lat:p.lat,lng:p.lng},mask:q.mask,district:q.district||null,place:p.name+', '+states[p.state]});
   });
  }
  const metric=q.areaMetric,other=metric==='species'?'reports':'species',direction=q.rankingOrder==='asc'?1:-1;
  // Unrecorded areas do not establish zero richness. Exclude them from
  // rankings (especially "least rich"), while reporting coverage.
  const ranked=rows.filter(r=>r[metric]>0).sort((a,b)=>direction*(a[metric]-b[metric])||b[other]-a[other]||a.label.localeCompare(b.label)||((a.pt?.lat||0)-(b.pt?.lat||0))||((a.pt?.lng||0)-(b.pt?.lng||0)));
  return {q,areaRanking:true,rows:ranked,candidates,covered:ranked.length,metric,unit:q.areaUnit};
 }
 function areaRankingCsv(r,birds,states){
  const q=r.q,lines=[['Pokkhi Explorer — geographic ranking'],['Birds',taxLabel(q,birds)],['Scope',scopeLabel(q,states)],['Period',dateLabel(q)],['Rank by',r.metric==='species'?'Distinct recorded species':'Mapped reports'],['Area unit',r.unit==='place'?q.radius+' km named-place circles':r.unit==='district'?'2021 district boundaries':'States'],['Areas compared',r.candidates],['Areas with matching records',r.covered],['Source',CITATION],['Limitations',LIMITS+' Named-place circles can overlap; district sizes differ. Historical groups excluded from species totals.'],['Publisher citations','https://pokkhi.in/explorer/gbif-citations.txt'],...(r.unit==='district'?[['Boundary source',D.attribution]]:r.unit==='place'?[['Place centres','GeoNames India, CC BY 4.0, https://download.geonames.org/export/dump/']]:[]),[],['Rank','Area','Recorded species','Reports','Mapped locations','Centre latitude','Centre longitude']];
  for(const [i,row] of r.rows.entries())lines.push([i+1,row.label,row.species,row.reports,row.locations,row.pt?.lat??'',row.pt?.lng??'']);
  return '\uFEFF'+lines.map(row=>row.map(csvCell).join(',')).join('\r\n');
 }
 // Only certain, ordinary geographic superlatives are eligible for a free
 // local shortcut. More complex language and named taxa go to the AI's
 // native typed tool; an explicit geographic ranking can never become a
 // species ranking or a generic article.
 function geographicIntent(text){
  const t=norm(text).replace(/[^\p{L}\p{N}\s]/gu,' ');
  const geo=/\b(?:places?|districts?|states?|areas?|locations?|sites?|localities|hotspots?|towns?|villages?|where)\b/.test(t);
  const rank=/\b(?:highest|lowest|most|least|richest|poorest|maximum|minimum|top|best|greatest|largest|fewest|rank(?:ed|ing)?|more than|most diverse|hotspots?)\b/.test(t);
  const criterion=/\b(?:species|richness|diversity|diverse|birds?|reports?|records?|sightings?|observations?|hornbills?|warblers?)\b/.test(t);
  // "Which bird has most reports in Sonitpur district" targets birds, not geography.
  const target=/\b(?:which|what|name|rank|list|show|top\s*\d*)\s+(?:the\s+)?(?:\d+\s+)?(?:places?|districts?|states?|areas?|locations?|sites?|localities|hotspots?|towns?|villages?)\b|\bwhere\b|\b(?:places?|districts?|states?|areas?|locations?|sites?|localities|hotspots?)\s+(?:with|by|having|ranked|that have)\b|\b(?:richest|most diverse|best)\s+(?:places?|districts?|states?|areas?|locations?|sites?|hotspots?)\b/.test(t);
  if(!geo||!rank||!criterion||!target||/\b(?:research|studies|published|papers?|scientific literature|worldwide|rest of india|mainland india)\b/.test(t))return null;
  const explicitState=/\b(?:which|what|name|rank|list|show|top\s*\d*)\s+(?:the\s+)?(?:\d+\s+)?states?\b|\bstates?\s+(?:with|by|having|ranked)\b|\b(?:richest|most diverse) states?\b/.test(t);
  const explicitDistrict=/\b(?:which|what|name|rank|list|show|top\s*\d*)\s+(?:the\s+)?(?:\d+\s+)?districts?\b|\bdistricts?\s+(?:with|by|having|ranked)\b|\b(?:richest|most diverse) districts?\b/.test(t);
  const metric=/\b(?:reports?|records?|sightings?|observations?)\b/.test(t)&&!/\b(?:species|richness|diversity|diverse)\b/.test(t)?'reports':'species';
  return {unit:explicitState?'state':explicitDistrict?'district':'place',metric,order:/\b(?:lowest|least|poorest|minimum|fewest)\b/.test(t)?'asc':'desc'};
 }
 function localAreaArgs(text,opts){
  const intent=geographicIntent(text);if(!intent)return null;
  const t=norm(text).replace(/[^\p{L}\p{N}\s]/gu,' ').replace(/\s+/g,' ').trim();
  const hits=opts.states.filter(s=>(' '+t+' ').includes(' '+norm(s)+' '));
  const region=/\b(?:northeast india|north east india)\b/.test(t);
  if(hits.length!==1&&!region)return null;
  if(hits.length>1||intent.unit==='state'&&hits.length)return null;
  if(namedConstraints(text,opts.birds,opts.aliases).length)return null;
  // Only simple, all-date all-bird requests. Do not discard seasonal, date,
  // radius, taxonomic, treaty, or other qualifiers in order to answer locally.
  let remaining=t;
  for(const name of hits)remaining=remaining.replace(norm(name),' ');
  remaining=remaining.replace(/\b(?:northeast india|north east india)\b/g,' ');
  const top=remaining.match(/\btop\s+(\d+)\b/);
  if(top&&(!int(+top[1],1,30)))return null;
  remaining=remaining.replace(/\btop\s+\d+\b/g,' ');
  const safe=new Set('which what where name list show give me the of in among across from within all a an is are has have had with having that highest lowest highest most least richest poorest maximum minimum top best greatest largest fewest rank ranking ranked number numbers count total distinct different bird birds species avian richness diversity diverse recorded reported mapped reports report observations sightings records record places place districts district state states locations location sites site areas area localities locality hotspots hotspot town towns village villages by please can could you tell find compare and for'.split(' '));
  if(remaining.split(/\s+/).filter(Boolean).some(w=>!safe.has(w)))return null;
  return {operation:'rank_areas',taxa:[],area_type:hits.length?'state':'region',area:hits[0]||'Northeast India',area_unit:intent.unit,metric:intent.metric,order:intent.order,limit:top?+top[1]:5};
 }
  return {MIN,MAX,MONTHS,CITATION,LIMITS,examples,norm,blank,validate,parse,analyse,metadata,csv,svg,format,faq,taxLabel,scopeLabel,dateLabel,resolveTaxon,annualSummary,isLocalTrend,catalogueWording,contextualCatalogue,recoverChecklist,expandWhistling,includesWhistlingHistory,isWhistlingView,WHISTLING_NOTE,resolveTool,guardTool,namedConstraints,protectTraits,rankAreas,areaRankingCsv,geographicIntent,localAreaArgs};
});
