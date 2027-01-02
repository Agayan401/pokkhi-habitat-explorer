/* Illustrations only. Map data and taxonomy stay independent of remote media. */
(function (global) {
  'use strict';
  const directory = 'https://pokkhi.in/images/birds/';
  // Uploaded AVIF originals: exact scientific-name mapping, independent of common-name spellings.
  const refreshed = Object.freeze({
  "Ficedula hodgsoni": "pygmy-flycatcher",
  "Helopsaltes certhiola": "pallas-s-grasshopper-warbler",
  "Phoenicurus auroreus": "daurian-redstart",
  "Acridotheres ginginianus": "bank-myna",
  "Glareola lactea": "small-pratincole",
  "Dicaeum minullum": "plain-flowerpecker",
  "Phylloscopus trochiloides": "greenish-warbler",
  "Phylloscopus reguloides": "blyth-s-leaf-warbler",
  "Lophotriorchis kienerii": "rufous-bellied-eagle",
  "Alophoixus flaveolus": "white-throated-bulbul",
  "Chalcophaps indica": "asian-emerald-dove",
  "Myiomela leucura": "white-tailed-robin",
  "Cissa chinensis": "common-green-magpie",
  "Mixornis gularis": "pin-striped-tit-babbler",
  "Hemiprocne coronata": "crested-treeswift",
  "Treron apicauda": "pin-tailed-green-pigeon",
  "Motacilla maderaspatensis": "white-browed-wagtail",
  "Phylloscopus humei": "hume-s-warbler",
  "Thinornis placidus": "long-billed-plover",
  "Serilophus rubropygius": "grey-lored-broadbill",
  "Myophonus flavirostris": "yellow-billed-whistling-thrush"
});
  const explorerOnly = new Set(["pygmy-flycatcher","blyth-s-leaf-warbler"]);
  const photoVersion = '?v=20270102photos';
  // Six independently checked file pages; these reduced-size copies retain the source and licence.
  const curated = {
  "Aethopyga nipalensis": {
    "kind": "commons",
    "title": "Aethopyga nipalensis male in India.jpg",
    "author": "Egor Vlasov (egorbirder)",
    "license": "CC BY 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by/4.0/",
    "source": "https://commons.wikimedia.org/wiki/File:Aethopyga_nipalensis_male_in_India.jpg",
    "thumbnailSource": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/42/Aethopyga_nipalensis_male_in_India.jpg/330px-Aethopyga_nipalensis_male_in_India.jpg"
  },
  "Heterophasia pulchella": {
    "kind": "commons",
    "title": "Heterophasia pulchella.jpg",
    "author": "Yathin S Krishnappa",
    "license": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/",
    "source": "https://commons.wikimedia.org/wiki/File:Heterophasia_pulchella.jpg",
    "thumbnailSource": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/29/Heterophasia_pulchella.jpg/330px-Heterophasia_pulchella.jpg"
  },
  "Parus monticolus": {
    "kind": "commons",
    "title": "Green-backed Tit I IMG 6450.jpg",
    "author": "J.M.Garg",
    "license": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/",
    "source": "https://commons.wikimedia.org/wiki/File:Green-backed_Tit_I_IMG_6450.jpg",
    "thumbnailSource": "https://thumb.wikimedia.org/wikipedia/commons/thumb/4/45/Green-backed_Tit_I_IMG_6450.jpg/330px-Green-backed_Tit_I_IMG_6450.jpg"
  },
  "Actinodura egertoni": {
    "kind": "commons",
    "title": "Actinodura egertoni.jpg",
    "author": "Pkspks",
    "license": "CC BY-SA 3.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/3.0/",
    "source": "https://commons.wikimedia.org/wiki/File:Actinodura_egertoni.jpg",
    "thumbnailSource": "https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a9/Actinodura_egertoni.jpg/330px-Actinodura_egertoni.jpg"
  },
  "Trochalopteron erythrocephalum": {
    "kind": "commons",
    "title": "Chestnut-crowned laughingthrush (Trochalopteron erythrocephalum) JEG1168.jpg",
    "author": "PJeganathan",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
    "source": "https://commons.wikimedia.org/wiki/File:Chestnut-crowned_laughingthrush_(Trochalopteron_erythrocephalum)_JEG1168.jpg",
    "thumbnailSource": "https://thumb.wikimedia.org/wikipedia/commons/thumb/9/98/Chestnut-crowned_laughingthrush_(Trochalopteron_erythrocephalum)_JEG1168.jpg/330px-Chestnut-crowned_laughingthrush_(Trochalopteron_erythrocephalum)_JEG1168.jpg"
  },
  "Phylloscopus reguloides": {
    "kind": "commons",
    "title": "Blyth's Leaf Warbler in Lava May 2025 by Tisha Mukherjee 02.jpg",
    "author": "Tisha Mukherjee",
    "license": "CC BY-SA 4.0",
    "licenseUrl": "https://creativecommons.org/licenses/by-sa/4.0/",
    "source": "https://commons.wikimedia.org/wiki/File:Blyth%27s_Leaf_Warbler_in_Lava_May_2025_by_Tisha_Mukherjee_02.jpg",
    "thumbnailSource": "https://thumb.wikimedia.org/wikipedia/commons/thumb/2/2e/Blyth%27s_Leaf_Warbler_in_Lava_May_2025_by_Tisha_Mukherjee_02.jpg/330px-Blyth%27s_Leaf_Warbler_in_Lava_May_2025_by_Tisha_Mukherjee_02.jpg"
  }
};
  // The static, checksum-verified catalogue is loaded before this script.
  Object.assign(curated, global.PokkhiPhotoCatalogue || {});
  let seedPromise = null;
  function seedImage(bird) {
    const record = eligible(bird) && curated[bird.sci];
    if (!record) return Promise.resolve(null);
    if (typeof record.thumb==='string' && /^bird-photos\/[a-z-]+\.jpg$/.test(record.thumb)) return Promise.resolve(record);
    if (!seedPromise) {
      seedPromise = fetch('bird-image-previews.json?v=20270101',{credentials:'same-origin'})
        .then(r=>{if(!r.ok)throw Error('Preview asset unavailable');return r.json()})
        .catch(()=>{seedPromise=null;return {}});
    }
    return seedPromise.then(data=>{
      const thumb=data[bird.sci];
      return typeof thumb==='string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(thumb) ? {...record,thumb} : null;
    });
  }
  const eligible = bird => bird && bird.rank === 'species' && /^[A-Z][a-z-]+ [a-z-]+$/.test(bird.sci);
  function ownImage(bird, regional) {
    if (!eligible(bird)) return null;
    const updated = Object.hasOwn(refreshed,bird.sci);
    const slug = updated ? refreshed[bird.sci] : regional && regional[3];
    if (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
    return {kind:'pokkhi', thumb:directory+'cards/'+slug+'.avif'+(updated?photoVersion:''), source:directory+slug+'.avif'+(updated?photoVersion:''), ...(updated?{author:explorerOnly.has(slug)?'Pokkhi photo collection':'Pokkhi directory',displayModification:'Original supplied AVIF; no re-encoding'}:{})};
  }
  async function openImage(bird) {
    return eligible(bird)?seedImage(bird):null;
  }
  function link(url,label) {
    const a = document.createElement('a');
    a.href=url;a.textContent=label;a.target='_blank';a.rel='noopener noreferrer';
    return a;
  }
  function image(src, alt) {
    const img = document.createElement('img');
    img.alt=alt;img.loading='lazy';img.decoding='async';img.referrerPolicy='no-referrer';img.src=src;
    return img;
  }
  function snippet(bird, regional) {
    const p = ownImage(bird,regional), seed = eligible(bird) && curated[bird.sci];
    if (!p && !seed) return null;
    const span=document.createElement('span');
    span.className='bird-snippet';
    span.setAttribute('aria-hidden','true');
    const add=record=>{
      if(!record){span.remove();return;}
      const img=image(record.thumb,'');
      img.addEventListener('error',()=>span.remove(),{once:true});
      span.append(img);
    };
    if(p)add(p);else seedImage(bird).then(add);
    return span;
  }
  function creditHref(bird,record) {
    const args=new URLSearchParams({species:bird.sci,name:bird.name});
    if(record.kind==='pokkhi'){
      const slug=record.source.match(/\/([a-z0-9-]+)\.avif(?:\?[^#]*)?$/);
      if(slug)args.set('pokkhi',slug[1]);
    }
    return 'photo-credits.html?'+args.toString();
  }
  function put(host,bird,p,onError) {
    const img=image(p.thumb,'Illustrative photograph of '+bird.name);
    const caption=document.createElement('figcaption');
    const credit=document.createElement('span');credit.className='bird-credit-short';
    credit.textContent=p.kind==='pokkhi'?(p.author||'Pokkhi directory'):p.author+' · '+p.license;
    credit.title=credit.textContent;
    const details=link(creditHref(bird,p),'Photo credits');
    details.className='bird-credit-more';
    details.setAttribute('aria-label','Detailed photo attribution for '+bird.name);
    caption.append(credit,details);
    const picture=link(p.source,'');picture.className='bird-image-link';
    picture.setAttribute('aria-label','View original photograph and source');
    picture.append(img);
    img.addEventListener('error',onError,{once:true});
    host.replaceChildren(picture,caption);host.hidden=false;
  }
  function creditRecord(sci,slug) {
    if (typeof sci!=='string'||!/^[A-Z][a-z-]+ [a-z-]+$/.test(sci))return null;
    if(Object.hasOwn(refreshed,sci)) {
      const p=ownImage({rank:'species',sci},null);
      return {...p,title:'Pokkhi photograph'};
    }
    if(typeof slug==='string'&&/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug))
      return {kind:'pokkhi',title:'Pokkhi bird directory photograph',author:'Pokkhi bird directory',source:directory+slug+'.avif'};
    return Object.hasOwn(curated,sci)?curated[sci]:null;
  }
  function creditEntries() {return Object.entries(curated).sort(([a],[b])=>a.localeCompare(b));}
  async function render(host,bird,regional) {
    if (!host) return;
    const key=eligible(bird)?bird.sci:'';
    if (host.dataset.imageKey === key) return;
    host.dataset.imageKey=key;host.replaceChildren();host.hidden=true;
    if (!key) return;
    // A token prevents an older request from replacing a newly selected bird,
    // including the case where the user selects A, B, and then A again.
    const token={};host._birdImageToken=token;
    const current=()=>host._birdImageToken===token && host.dataset.imageKey===key;
    const fallback=async()=>{
      if (!current()) return;
      host.replaceChildren();host.hidden=false;
      const status=document.createElement('small');status.className='bird-image-status';status.textContent='Loading photograph…';host.append(status);
      const p=await openImage(bird);
      if (!current()) return;
      if (!p) {status.textContent='No verified photograph available.';return;}
      put(host,bird,p,()=>{if(current()){host.replaceChildren();host.hidden=true;}});
    };
    const own=ownImage(bird,regional);
    if (own) put(host,bird,own,fallback);
    else await fallback();
  }
  global.PokkhiBirdImages={render,snippet,creditRecord,creditEntries};
  // Pure helpers exposed solely for regression tests in Node.
  if (typeof module==='object' && module.exports) module.exports={ownImage,eligible,creditRecord,creditEntries};
})(typeof window!=='undefined'?window:globalThis);
