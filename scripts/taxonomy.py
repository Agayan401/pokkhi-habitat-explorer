"""AviList 2026 reconciliation rules for GBIF 0020214-261118162104854."""
import csv
import json
from pathlib import Path
from functools import lru_cache
from openpyxl import load_workbook

DATA = Path(__file__).resolve().parents[1] / 'data'
# Pre-split source observations remain visible without inflating species counts.
GROUPS = {
    'Myophonus caeruleus sensu lato': ('GRP-WHISTLING', 'Blue Whistling Thrush (pre-split group)', 'Myophonus caeruleus', '2026-070', ['Myophonus flavirostris']),
    'Enicurus leschenaulti sensu lato': ('GRP-FORKTAIL', 'White-crowned Forktail (pre-split group)', 'Enicurus leschenaulti', '2026-056', ['Enicurus sinensis','Enicurus frontalis']),
}
EXCEPTIONS = {
    'Prinia criniger catharia': 'Striped / Himalayan Prinia locality and subspecies conflict',
    'Montifringilla davidiana': 'Verify historical snowfinch locality and name',
    'Dicaeum concolor': 'Historical flowerpecker complex',
    'Ardea ibis': 'Western Cattle Egret locality warrants verification',
    'Cinnyris ornatus': 'Confirm regional record for the split sunbird complex',
    'Treron pompadora': 'Historical green pigeon complex',
    'Pteruthius aenobarbus': 'Historical shrike-babbler complex',
    'Cuculus fugax': 'Historical hawk-cuckoo complex',
    'Niltava vivida': 'Historical niltava complex',
    'Tyto alba': 'Barn owl split requires original identification',
    'Staphida everetti': 'Bornean range. Check identification',
    'Rostratula australis': 'Australian range. Check identification',
    'Rhipidura rufifrons': 'Check historical Australian fantail identification',
    'Dicrurus bracteatus': 'Historical drongo complex',
    'Cypsiurus parvus': 'Historical palm swift complex',
    # An old broad species name cannot uniquely identify a modern split.
    'Psilopogon duvaucelii': 'Older Blue-eared Barbet complex or inconsistent label',
    'Serilophus lunatus': 'Silver-breasted / Grey-lored Broadbill split',
    'Chloropsis cochinchinensis': 'Blue-winged / Javan Leafbird split',
    'Hypsipetes virescens': 'Historical bulbul name with uncertain species limits',
    'Megalaima australis': 'Historical barbet complex',
    'Garrulax delesserti': 'Historical laughingthrush complex',
    'Troglodytes hiemalis': 'Historical wren complex',
    'Criniger ochraceus': 'Historical bulbul complex and range conflict',
    'Alophoixus bres': 'Historical bulbul complex and range conflict',
    'Garrulax chinensis': 'Historical identification requires locality verification',
    'Stachyris pyrrhops': 'Verify Himalayan locality and historical identification',
    'Oroanassa magnifica': 'Exceptional locality. Check original observation evidence',
    'Ardenna tenuirostris': 'Inland seabird report. Check original observation evidence',
    'Phalacrocorax pygmeus': 'Verify historical cormorant identification and locality',
}
ENGLISH = {
    'Apus affinis': ['House Swift'], 'Apus pacificus': ["Blyth’s Swift", "Blyth's Swift"],
    'Saxicola maurus': ['Amur Stonechat'], 'Cyanoderma rufifrons': ['Buff-chested Babbler'],
    'Serilophus rubropygius': ['Gray-lored Broadbill'],
}

class Checklist:
    def __init__(self, path):
        book = load_workbook(path, read_only=True, data_only=True)
        self.avi = {r[4]: r for r in book['AviList v2026'].values if r[1]=='species'}
        book.close()
        self.mapping = json.loads((DATA/'pokkhi_taxon_species_map_v2.json').read_text())['mapping']
        self.keys = {v['scientific_name']: k for k,v in self.mapping.items()}
        self.original = set(self.keys)
        if len(self.keys) != 958 or len(self.avi) != 11172:
            raise ValueError('Expected 958 original species and the 20 October 2026 checklist')
        for name,k in self.keys.items():
            if (self.mapping[k]['common_name'], self.mapping[k]['family']) != (self.avi[name][7], self.avi[name][3]):
                raise ValueError(name)
        self.aliases = {}
        for file in ['gbif_aliases', 'historical_names', 'reviewed_names']:
            with Path(__file__).with_name(file+'.tsv').open() as f:
                for source, target, *note in csv.reader(f,delimiter='\t'):
                    if target not in self.avi or source in self.avi or source in self.aliases:
                        raise ValueError(source)
                    self.aliases[source] = (target, note[0] if note else 'Prior Pokkhi name mapping')

    @lru_cache(None)
    def resolve(self, pub, rank, gbif):
        parts = pub.split('(')[0].split()
        two, three = ' '.join(parts[:2]), ' '.join(parts[:3])
        if rank.lower() in ('family','order','class','genus') or (pub and len(parts)<2):
            return '', 'Rank missing species detail or inconsistent with name'
        if three in self.aliases:
            return self.aliases[three]
        if three in EXCEPTIONS:
            return '',EXCEPTIONS[three]
        modern=self.aliases.get(two,(two,''))[0]
        for full,(_,_,base,proposal,_) in GROUPS.items():
            if modern==base:
                return full,'Unresolved pre-split name, AviList '+proposal
        if two in EXCEPTIONS:
            return '', EXCEPTIONS[two]
        if two in self.avi:
            return two, 'Publisher name matches AviList'
        if two in self.aliases:
            return self.aliases[two]
        if not pub and gbif in self.original:
            return gbif, 'GBIF species where publisher scientific name is blank'
        return '', 'No unambiguous species assignment'

    def key(self, name):
        if name not in self.keys:
            if name in GROUPS:
                key,common,base,proposal,others=GROUPS[name]
                self.mapping[key]=dict(scientific_name=name,common_name=common,family=self.avi[base][3],
                                       group=True,related=[base]+others)
                self.keys[name]=key
                return key
            row = self.avi[name]
            key = 'AVI-'+row[19].removeprefix('avibase-')
            if key in self.mapping:
                raise ValueError('Duplicated Avibase ID '+key)
            self.mapping[key] = dict(scientific_name=name,common_name=row[7],family=row[3])
            self.keys[name] = key
        return self.keys[name]

    def save(self, out, counts):
        for k,v in self.mapping.items():
            n = v['scientific_name']
            if n in GROUPS:
                v['aliases'] = [GROUPS[n][2]] + [src for src,(dest,_) in self.aliases.items() if dest==GROUPS[n][2]]
                continue
            v['aliases'] = sorted([src for src,(dest,_) in self.aliases.items()
                                   if dest==n and len(src.split())==2 and n+" sensu lato" not in GROUPS]+ENGLISH.get(n,[]))
        document = dict(schema='pokkhi_taxon_species_map_v3', mapping_count=len(self.keys),
                        taxonomy_source='AviList Core Team (2026), v2026',
                        taxonomy_source_url='https://doi.org/10.2173/avilist.v2026',mapping=self.mapping)
        (out/'pokkhi_taxon_species_map_v3.json').write_text(json.dumps(document,ensure_ascii=False,separators=(',',':')))
        with (out/'catalogue-audit.csv').open('w', newline='') as f:
            writer=csv.writer(f,lineterminator='\n')
            writer.writerow(['Pokkhi ID','Scientific name','English name','Family','Catalogue decision','Avibase ID','AviList proposal','Mapped records','AviList range'])
            for n,k in sorted(self.keys.items()):
                if n in GROUPS:
                    continue
                row=self.avi[n]
                writer.writerow([k,n,row[7],row[3],'Retained' if n in self.original else 'Added',row[19],row[11],counts[k],row[13]])
