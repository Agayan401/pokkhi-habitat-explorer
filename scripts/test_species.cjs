// Run from the repository root with Node.js.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const zlib = require('node:zlib');
const html = fs.readFileSync('index.html', 'utf8');
const taxonSpeciesMap = require('../data/pokkhi_taxon_species_map_v3.json').mapping;
const context = vm.createContext({ taxonSpeciesMap });
for (const name of ['valueOf','normaliseObservation','dateMatches','distanceKm','filterSpeciesRows']) {
  const start = html.indexOf('function '+name+'(');
  assert.ok(start >= 0);
  vm.runInContext(html.slice(start,html.indexOf('\n}',start)+2),context);
}
context.foldStateName = vm.runInContext('('+html.match(/function foldStateName[^\n]+/)[0]+')',context);
const taxon = Object.keys(taxonSpeciesMap).find(k=>taxonSpeciesMap[k].common_name==='Black Eagle');
const rows = zlib.gunzipSync(fs.readFileSync('data/observations_25km_v1/species/'+taxon+'.ndjson.gz'))
  .toString().trim().split('\n').map(line=>JSON.parse(line));
const state = {mode:'state',state:'Assam'};
const search = (scope,from,to) => context.filterSpeciesRows(rows,taxon,scope,from,to);
assert.equal(search(state,'1800-01-01','1800-12-31').length,0);
const full = search(state,'1800-01-01','2026-12-31');
assert.ok(full.length>0);
assert.equal(full.length,rows.filter(r=>r.state==='Assam').length);
const point = full[0];
const nearby = search({mode:'location',point,radius:1},point.date,point.date);
assert.ok(nearby.some(r=>r.id===point.id));
assert.ok(nearby.every(r=>r.date===point.date));
assert.throws(()=>context.filterSpeciesRows(rows,'wrong',state,'1800','2026'),/mismatch/);
console.log('Black Eagle searches passed for state, expanded dates and exact-day radius.');
for (const [date,day,expected] of [
 ['2015-04/2018-02','2016-06-15',true],['2015-04/2018-02','2018-03-01',false],
 ['2015-04/2018-02','2018-02-28',true],['1873-07','1873-07-15',true],
 ['1873-07','1873-06-30',false],['1896','1896-04-05',true],['','2010-01-01',false]
]) assert.equal(context.dateMatches({date},day,day),expected);
const iso=context.normaliseObservation({date:'2022-04-16T08:22',taxon},taxonSpeciesMap);
assert.equal(iso.date,'2022-04-16');
const byName=Object.values(taxonSpeciesMap);
assert.ok(byName.find(x=>x.scientific_name==='Pericrocotus flammeus').aliases.includes('Pericrocotus speciosus'));
assert.ok(byName.find(x=>x.common_name==='Little Heron').scientific_name==='Butorides atricapilla');
assert.ok(byName.find(x=>x.common_name==='Striated Heron').scientific_name==='Butorides striata');
console.log('Date precision, Scarlet Minivet and heron checks passed.');
const groups=byName.filter(x=>x.group);
assert.equal(groups.length,2);
assert.equal(byName.length-groups.length,989);
assert.ok(groups.some(x=>x.related.includes('Myophonus flavirostris')));
assert.ok(groups.some(x=>x.related.includes('Enicurus sinensis')));
const covered=require('../data/observations_25km_v1/manifest.json');
assert.deepEqual(covered.archive_counts,[2992296,72,686,2228]);
assert.equal(covered.species_counts['GRP-WHISTLING'],14896);
assert.equal(covered.species_counts['GRP-FORKTAIL'],1116);
const regional=require('../data/pokkhi_regional_names_v2.json').species;
assert.equal(regional.find(x=>x.id==='white-crowned-forktail').canonicalScientificName,'Enicurus sinensis');
for(const r of regional.filter(x=>x.canonicalScientificName)){
  assert.ok(byName.some(x=>x.scientific_name===r.canonicalScientificName),r.canonicalScientificName);
}
