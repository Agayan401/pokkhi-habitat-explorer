/* Illustrations only. Map data and taxonomy stay independent of remote media. */
(function (global) {
  'use strict';
  const directory = 'https://pokkhi.in/images/birds/';
  const wikidata = 'https://www.wikidata.org/w/api.php';
  const commons = 'https://commons.wikimedia.org/w/api.php';
  const cache = new Map(), pending = new Map(), queue = [];
  let active = 0;
  const maxParallel = 2;
  const eligible = bird => bird && bird.rank === 'species' && /^[A-Z][a-z-]+ [a-z-]+$/.test(bird.sci);
  function ownImage(bird, regional) {
    if (!eligible(bird)) return null;
    const slug = regional && regional[3];
    if (typeof slug !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return null;
    return {kind:'pokkhi', thumb:directory+'cards/'+slug+'.avif', source:directory+slug+'.avif'};
  }
  function httpsAt(value, host) {
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname === host && !url.username && !url.password && !url.port ? url : null;
    } catch { return null; }
  }
  function plain(value) {
    const template = document.createElement('template');
    template.innerHTML = String(value || '');
    return template.content.textContent.replace(/\s+/g,' ').trim();
  }
  function claimValues(entity, prop) {
    const values = (entity?.claims?.[prop] || []).filter(c => c.rank !== 'deprecated' && c.mainsnak?.snaktype === 'value');
    const preferred = values.filter(c => c.rank === 'preferred');
    return (preferred.length ? preferred : values).map(c => c.mainsnak.datavalue?.value).filter(v => v != null);
  }
  function matchingEntity(entity, sci) {
    return claimValues(entity,'P225').some(v => v === sci) &&
      claimValues(entity,'P105').some(v => v?.id === 'Q7432');
  }
  function licensedImage(info, filename) {
    if (!info || !['image/jpeg','image/png','image/webp'].includes(info.mime)) return null;
    const meta = info.extmetadata || {};
    const get = k => plain(meta[k]?.value);
    const licenseVal = get('LicenseShortName');
    const licenseName = licenseVal.replace(/\s+/g,' ');
    const urlStr = get('LicenseUrl').replace(/^http:\/\/creativecommons\.org\//,'https://creativecommons.org/');
    const license = httpsAt(urlStr,'creativecommons.org');
    let licenseUrl = license?.href || '';
    const licenseMatch = licenseName.match(/^CC (BY(?:-SA)?) (1\.0|2\.0|2\.5|3\.0|4\.0)$/i);
    if (licenseMatch) {
      const expected = '/licenses/'+licenseMatch[1].toLowerCase()+'/'+licenseMatch[2]+'/';
      if (!license || !license.pathname.startsWith(expected)) return null;
    } else if (/^CC0(?: 1\.0)?$/i.test(licenseName)) {
      if (!license || !license.pathname.startsWith('/publicdomain/zero/1.0/')) return null;
    } else if (/^(public domain|public domain mark(?: 1\.0)?)$/i.test(licenseName)) {
      // The actual Commons file page supplies the public-domain rationale.
      licenseUrl = 'https://creativecommons.org/publicdomain/mark/1.0/';
    } else return null;
    const author = get('Artist'), attribution = get('Attribution'), restrictions = get('Restrictions');
    if (!author || author.length > 800 || attribution.length > 1000 || restrictions) return null;
    const thumb = httpsAt(info.thumburl || info.url,'upload.wikimedia.org');
    const source = httpsAt(info.descriptionurl,'commons.wikimedia.org');
    if (!thumb || !source || !/^\/wiki\/File:/i.test(source.pathname)) return null;
    return {kind:'commons', thumb:thumb.href, source:source.href, author, attribution,
      license:licenseName, licenseUrl, title:filename.replace(/^File:/i,'').replace(/_/g,' ')};
  }
  async function getJSON(endpoint, args) {
    const url = new URL(endpoint);
    url.search = new URLSearchParams({...args,format:'json',formatversion:2,origin:'*',maxlag:5});
    const controller = new AbortController();
    const timer = setTimeout(()=>controller.abort(),10000);
    try {
      const res = await fetch(url,{signal:controller.signal,credentials:'omit'});
      if (!res.ok) throw new Error('Media service unavailable');
      const data = await res.json();
      if (data.error) throw new Error('Media service error');
      return data;
    } finally { clearTimeout(timer); }
  }
  async function lookup(sci) {
    const search = await getJSON(wikidata,{action:'wbsearchentities',search:sci,language:'en',type:'item',limit:5});
    const ids = (search.search || []).map(r=>r.id).filter(id=>/^Q[0-9]+$/.test(id)).slice(0,5);
    if (!ids.length) return null;
    const data = await getJSON(wikidata,{action:'wbgetentities',ids:ids.join('|'),props:'claims'});
    const files = [];
    for (const id of ids) {
      const entity = data.entities?.[id];
      if (!matchingEntity(entity,sci)) continue;
      for (const file of claimValues(entity,'P18')) {
        if (typeof file === 'string' && file.length < 300 && !/[|\u0000-\u001f]/.test(file) && !files.includes(file)) files.push(file);
      }
    }
    if (!files.length) return null;
    const result = await getJSON(commons,{action:'query',titles:files.slice(0,3).map(f=>'File:'+f).join('|'),
      prop:'imageinfo',iiprop:'url|mime|extmetadata',iiurlwidth:330,
      iiextmetadatafilter:'Artist|Attribution|LicenseShortName|LicenseUrl|Restrictions',redirects:1});
    for (const page of result.query?.pages || []) {
      const picture = licensedImage(page.imageinfo?.[0],page.title || '');
      if (picture) return picture;
    }
    return null;
  }
  function runQueue() {
    while (active < maxParallel && queue.length) {
      const {sci,resolve} = queue.shift(); active++;
      lookup(sci).then(result=>{
        cache.set(sci,{result,until:Date.now()+(result?24*60*60*1000:10*60*1000)});
        resolve(result);
      }).catch(()=>resolve(null)).finally(()=>{
        active--;pending.delete(sci);runQueue();
      });
    }
  }
  function openImage(bird) {
    if (!eligible(bird)) return Promise.resolve(null);
    const sci = bird.sci, saved = cache.get(sci);
    if (saved && saved.until > Date.now()) return Promise.resolve(saved.result);
    if (pending.has(sci)) return pending.get(sci);
    let resolve;
    const promise = new Promise(done=>{resolve=done});
    pending.set(sci,promise);
    queue.push({sci,resolve});runQueue();
    return promise;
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
    const p = ownImage(bird,regional);
    if (!p) return null;
    const span=document.createElement('span');
    span.className='bird-snippet';
    span.setAttribute('aria-hidden','true');
    const img=image(p.thumb,'');
    img.addEventListener('error',()=>span.remove(),{once:true});
    const credit=document.createElement('small');credit.textContent='Pokkhi';
    span.append(img,credit);
    return span;
  }
  function put(host,bird,p,onError) {
    const img = image(p.thumb,'Illustrative image of '+bird.name);
    const caption = document.createElement('figcaption');
    const label = document.createElement('strong');label.textContent='Species illustration';
    caption.append(label);
    const credit = document.createElement('span');
    credit.className='bird-image-credit';
    if (p.kind === 'pokkhi') {
      credit.append(link(p.source,'Pokkhi bird directory image'));
    } else {
      credit.append(document.createTextNode(p.author));
      if (p.attribution && p.attribution !== p.author) credit.append(document.createTextNode(' · '+p.attribution));
      credit.append(document.createElement('br'),link(p.source,p.title ? 'Wikimedia Commons · '+p.title : 'Wikimedia Commons file'),document.createTextNode(' · '),link(p.licenseUrl,p.license));
    }
    const note = document.createElement('small');note.textContent='Illustrative only; not a mapped sighting.';
    caption.append(credit,note);
    const picture=link(p.source,'');picture.className='bird-image-link';picture.setAttribute('aria-label','View original image and source');picture.append(img);
    img.addEventListener('error',onError,{once:true});
    host.replaceChildren(picture,caption);host.hidden=false;
  }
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
      const status=document.createElement('small');status.className='bird-image-status';status.textContent='Looking for a verified illustration…';host.append(status);
      const p=await openImage(bird);
      if (!current()) return;
      if (!p) {status.textContent='No verified illustration available.';return;}
      put(host,bird,p,()=>{if(current()){host.replaceChildren();host.hidden=true;}});
    };
    const own=ownImage(bird,regional);
    if (own) put(host,bird,own,fallback);
    else await fallback();
  }
  global.PokkhiBirdImages={render,snippet};
  // Pure helpers exposed solely for regression tests in Node.
  if (typeof module==='object' && module.exports) module.exports={ownImage,matchingEntity,licensedImage,lookup,eligible};
})(typeof window!=='undefined'?window:globalThis);
