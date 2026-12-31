/* 2021 district boundaries: geoBoundaries / Pathways Data Pvt. Ltd. and LGD.
 * ODbL 1.0; separate district geometry database, not combined with bird records.
 * Reproducible source, attribution, encoding and checksums: districts-manifest.json. */
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;else root.PokkhiDistricts=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 'use strict';
 const YEAR=2021,SCALE=1000000;
 const states=['Arunachal Pradesh','Assam','Manipur','Meghalaya','Mizoram','Nagaland','Sikkim','Tripura'];
 const catalogue=[["76128533B55878637000592","Anjaw",0],["76128533B9558749744242","Changlang",0],["76128533B11651252780045","Dibang Valley",0],["76128533B76129461078086","East Kameng",0],["76128533B53717296822608","East Siang",0],["76128533B19898496046456","Kamle",0],["76128533B12129983841645","Kra Daadi",0],["76128533B31405919461443","Kurung Kumey",0],["76128533B25448742967716","Leparada",0],["76128533B6828791241172","Lohit",0],["76128533B22715430000002","Longding",0],["76128533B38784530776316","Lower Dibang Valley",0],["76128533B49993259380917","Lower Siang",0],["76128533B90913053845537","Lower Subansiri",0],["76128533B1875965515331","Namsai",0],["76128533B24017517661394","Pakke Kessang",0],["76128533B17472905712757","Papum Pare",0],["76128533B46084756537322","Shi Yomi",0],["76128533B95910687666425","Siang",0],["76128533B18668117085772","Tawang",0],["76128533B99469070633974","Tirap",0],["76128533B76058958071350","Upper Siang",0],["76128533B84689409020934","Upper Subansiri",0],["76128533B61235952222315","West Kameng",0],["76128533B95764075909869","West Siang",0],["76128533B8221925175605","Baksa",1],["76128533B47772746709007","Barpeta",1],["76128533B40714385808093","Biswanath",1],["76128533B46490409917345","Bongaigaon",1],["76128533B26964150246712","Cachar",1],["76128533B89228414823983","Charaideo",1],["76128533B56012535339305","Chirang",1],["76128533B96719327593873","Darrang",1],["76128533B50650763703739","Dhemaji",1],["76128533B25835998628545","Dhubri",1],["76128533B57825981663822","Dibrugarh",1],["76128533B66125202864966","Dima Hasao",1],["76128533B91472319248603","Goalpara",1],["76128533B55519385298440","Golaghat",1],["76128533B16749627383755","Hailakandi",1],["76128533B70315194619807","Hojai",1],["76128533B334793883930","Jorhat",1],["76128533B66682530790248","Kamrup",1],["76128533B38230828972906","Kamrup Metropolitan",1],["76128533B38548995376745","Karbi Anglong East",1],["76128533B57995625790051","Karbi Anglong West",1],["76128533B23092176497025","Karimganj",1],["76128533B91480770176940","Kokrajhar",1],["76128533B85627242103654","Lakhimpur",1],["76128533B15157901669242","Majuli",1],["76128533B17968019348564","Morigaon",1],["76128533B13437137070957","Nagaon",1],["76128533B40995085026980","Nalbari",1],["76128533B21722277889516","Sivasagar",1],["76128533B41005496708834","Sonitpur",1],["76128533B20298037622173","South Salmara-Mankachar",1],["76128533B8920527783032","Tinsukia",1],["76128533B20307518801538","Udalguri",1],["76128533B14403163214152","Bishnupur",2],["76128533B59855617266389","Chandel",2],["76128533B50969226102213","Churachandpur",2],["76128533B30779259886340","Imphal East",2],["76128533B99807650893733","Imphal West",2],["76128533B64881202564500","Jiribam",2],["76128533B82279368215419","Kakching",2],["76128533B66815680293072","Kamjong",2],["76128533B56326354019534","Kangpokpi",2],["76128533B36594996191182","Noney",2],["76128533B71254158898830","Pherzawl",2],["76128533B95642877176862","Senapati",2],["76128533B11421856387892","Tamenglong",2],["76128533B61831576863813","Tengnoupal",2],["76128533B44197302080139","Thoubal",2],["76128533B44190672061408","Ukhrul",2],["76128533B40535123096970","East Garo Hills",3],["76128533B70185077694103","East Jaintia Hills",3],["76128533B49246671500878","East Khasi Hills",3],["76128533B35759455556328","North Garo Hills",3],["76128533B70570208114113","Ribhoi",3],["76128533B79750857313751","South Garo Hills",3],["76128533B52906466328910","South West Garo Hills",3],["76128533B27102120636500","South West Khasi Hills",3],["76128533B96195300293897","West Garo Hills",3],["76128533B84622469201834","West Jaintia Hills",3],["76128533B42153891534463","West Khasi Hills",3],["76128533B34203923268864","Aizawl",4],["76128533B39039541714099","Champhai",4],["76128533B64903504311414","Hnahthial",4],["76128533B41321006511827","Khawzawl",4],["76128533B38141181853016","Kolasib",4],["76128533B70210707786180","Lawngtlai",4],["76128533B97836280165555","Lunglei",4],["76128533B77336742344288","Mamit",4],["76128533B35468154415031","Saiha",4],["76128533B62486414019241","Saitual",4],["76128533B49456368048033","Serchhip",4],["76128533B85747247216737","Dimapur",5],["76128533B49100243723360","Kiphire",5],["76128533B53671786151110","Kohima",5],["76128533B66411945144923","Longleng",5],["76128533B82793215586362","Mokokchung",5],["76128533B23611090346849","Mon",5],["76128533B2970909480221","Peren",5],["76128533B13733639953372","Phek",5],["76128533B82052450002431","Tuensang",5],["76128533B67210465807627","Wokha",5],["76128533B58058152513003","Zunheboto",5],["76128533B67639510673366","East District",6],["76128533B65820903826030","North District",6],["76128533B10270619600482","South District",6],["76128533B30151252629779","West District",6],["76128533B42970684683247","Dhalai",7],["76128533B94126463611805","Gomati",7],["76128533B67044589012853","Khowai",7],["76128533B77134386587213","North Tripura",7],["76128533B43965372582859","Sipahijula",7],["76128533B67748245133340","South Tripura",7],["76128533B4720703924950","Unokoti",7],["76128533B97225684979956","West Tripura",7]].map(([id,name,state])=>Object.freeze({id,name,state}));
 const byId=new Map(catalogue.map(d=>[d.id,d])),packed=new Map(),pending=new Map(),compiled=new Map();
 const textKey=s=>String(s||'').toLowerCase().normalize('NFKC').replace(/[-‐‑–—]/g,' ').replace(/\s+/g,' ').trim();
 const aliases={'karbi anglong east':['east karbi anglong','karbi anglong'],'karbi anglong west':['west karbi anglong'],'kamrup metropolitan':['kamrup metro','kamrup metropolitan district'],'ribhoi':['ri bhoi'],'morigaon':['marigaon'],'sivasagar':['sibsagar'],'south salmara mankachar':['south salmara'],'kra daadi':['kra dadi'],'leparada':['lepa rada'],'pakke kessang':['pakke kesang'],'sipahijula':['sepahijala','sipahijala'],'unokoti':['unakoti'],'east district':['east sikkim'],'west district':['west sikkim'],'north district':['north sikkim'],'south district':['south sikkim']};
 function resolve(input){
  let key=textKey(input),st=-1;
  for(let i=0;i<states.length;i++){
   const s=textKey(states[i]);if(key.endsWith(', '+s)){st=i;key=key.slice(0,-s.length-2).trim();break;}
   if(key.endsWith(' of '+s)){st=i;key=key.slice(0,-s.length-4).trim();break;}
   if(key.endsWith(' '+s)){st=i;key=key.slice(0,-s.length-1).trim();break;}
  }
  const explicit=/\bdistrict$/.test(key);const short=key.replace(/\s+district$/,'');
  const matches=catalogue.filter(d=>{
   if(st>=0&&d.state!==st)return false;
   const n=textKey(d.name);return [n,...(aliases[n]||[])].some(v=>textKey(v)===key||((explicit||st>=0||!n.endsWith(' district'))&&textKey(v).replace(/\s+district$/,'')===short));
  });
  if(matches.length>1)throw Error('More than one district matches. Add its state.');
  return matches[0]||null;
 }
 const info=id=>byId.get(id)||null;
 const label=id=>{const d=info(id);return d?d.name+(d.name.toLowerCase().endsWith(' district')?'':' district')+', '+states[d.state]:'';};
 function unpack(encoded){
  if(typeof module==='object'&&module.exports)return JSON.parse(require('node:zlib').gunzipSync(Buffer.from(encoded.trim(),'base64')).toString('utf8'));
  return JSON.parse(new TextDecoder().decode(pako.ungzip(Uint8Array.from(atob(encoded.trim()),a=>a.charCodeAt(0)))));
 }
 function compile(row){
  const bounds=[Infinity,Infinity,-Infinity,-Infinity];
  const polygons=row[1].map(poly=>poly.map(r=>{
   if(!Array.isArray(r)||r.length<8||r.length%2)throw Error('Invalid district ring');
   const points=new Int32Array(r.length),box=[Infinity,Infinity,-Infinity,-Infinity];let x=0,y=0;
   for(let i=0;i<r.length;i+=2){
    if(!Number.isInteger(r[i])||!Number.isInteger(r[i+1]))throw Error('Invalid district coordinate');
    x+=r[i];y+=r[i+1];if(x<85000000||x>99000000||y<20000000||y>31000000)throw Error('District coordinate out of range');
    points[i]=x;points[i+1]=y;box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],y);box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],y);
   }
   if(points[0]!==points.at(-2)||points[1]!==points.at(-1))throw Error('Unclosed district ring');
   bounds[0]=Math.min(bounds[0],box[0]);bounds[1]=Math.min(bounds[1],box[1]);bounds[2]=Math.max(bounds[2],box[2]);bounds[3]=Math.max(bounds[3],box[3]);return {points,box};
  }));
  if(!polygons.length)throw Error('Empty district boundary');
  return {polygons,bounds};
 }
 async function load(id,reader){
  const d=info(id);if(!d)throw Error('Unknown district');
  if(compiled.has(id))return compiled.get(id);
  if(!packed.has(d.state)){
   if(!pending.has(d.state)){
    const name='districts-'+d.state+'.txt';
    const read=reader||(typeof module==='object'&&module.exports?(p=>require('node:fs').readFileSync(require('node:path').join(__dirname,p),'utf8')):(async p=>{const r=await fetch(p+'?v=2021-1');if(!r.ok)throw Error('District boundary unavailable. Try again.');return r.text();}));
    pending.set(d.state,Promise.resolve().then(()=>read(name)).then(unpack).then(rows=>{
     const correct=catalogue.filter(x=>x.state===d.state);if(!Array.isArray(rows)||rows.length!==correct.length||new Set(rows.map(x=>x[0])).size!==rows.length||rows.some(x=>!correct.some(y=>y.id===x[0])))throw Error('District file does not match catalogue');
     packed.set(d.state,new Map(rows.map(x=>[x[0],x])));
    }).finally(()=>pending.delete(d.state)));
   }
   await pending.get(d.state);
  }
  if(!compiled.has(id))compiled.set(id,compile(packed.get(d.state).get(id)));
  return compiled.get(id);
 }
 function get(id){const g=compiled.get(id);if(!g)throw Error('District boundary has not loaded');return g;}
 const inBox=(b,x,y)=>x>=b[0]&&x<=b[2]&&y>=b[1]&&y<=b[3];
 // Return 2 on a boundary segment, 1 within a ring, 0 outside it.
 function ringHit(r,x,y){
  if(!inBox(r.box,x,y))return 0;
  const p=r.points;let inside=false;
  for(let i=0;i<p.length-2;i+=2){
   const ax=p[i],ay=p[i+1],bx=p[i+2],by=p[i+3],dx=bx-ax,dy=by-ay;
   if(x>=Math.min(ax,bx)&&x<=Math.max(ax,bx)&&y>=Math.min(ay,by)&&y<=Math.max(ay,by)&&Math.abs((x-ax)*dy-(y-ay)*dx)<1e-6)return 2;
   if((ay>y)!==(by>y)&&x<ax+(y-ay)*dx/dy)inside=!inside;
  }
  return inside?1:0;
 }
 function contains(id,lat,lng){
  const g=get(id),x=lng*SCALE,y=lat*SCALE;if(!inBox(g.bounds,x,y))return false;
  for(const poly of g.polygons){const outer=ringHit(poly[0],x,y);if(!outer)continue;if(outer===2)return true;
   let hole=false;for(const r of poly.slice(1)){const h=ringHit(r,x,y);if(h===2)return true;if(h===1){hole=true;break;}}if(!hole)return true;
  }return false;
 }
 function geometry(id){
  const coordinates=get(id).polygons.map(poly=>poly.map(({points:p})=>Array.from({length:p.length/2},(_,i)=>[p[2*i]/SCALE,p[2*i+1]/SCALE])));
  return {type:'MultiPolygon',coordinates};
 }
 function bounds(id){const b=get(id).bounds;return [[b[1]/SCALE,b[0]/SCALE],[b[3]/SCALE,b[2]/SCALE]];}
 const attribution='District boundaries: geoBoundaries / Pathways Data Pvt. Ltd. and LGD (2021), ODbL 1.0.';
 return {YEAR,states,catalogue,resolve,info,label,load,contains,geometry,bounds,attribution};
});
