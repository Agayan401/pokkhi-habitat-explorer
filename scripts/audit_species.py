"""Check every source row against both search indexes. --build writes the species index."""
import argparse
import csv
import gzip
import json
from collections import Counter, defaultdict
from pathlib import Path

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--build', action='store_true')
args = parser.parse_args()
data = Path.cwd() / 'data'
root = data / 'observations_25km_v1'
catalogue = json.loads((data / 'pokkhi_taxon_species_map_v3.json').read_text())['mapping']
manifest = json.loads((root / 'manifest.json').read_text())
spatial = root / 'spatial_cells_v1'
cells = json.loads((spatial / 'manifest.json').read_text())['cells']
species = root / 'species'
groups = defaultdict(list)
ids = {}
by_tile = defaultdict(list)
for cell in cells.values():
    by_tile[cell['source_tile']].append(cell)


def read(folder, entry):
    with gzip.open(folder / entry['file']) as stream:
        rows = list(stream)
    if len(rows) != entry['count']:
        raise ValueError(f"Incorrect count for {entry['file']}")
    return rows


for key, tile in manifest['tiles'].items():
    source = read(root / 'tiles', tile)
    indexed = []
    for cell in by_tile.pop(key, []):
        for line in read(spatial,cell):
            if b'"end_year"' in line and json.loads(line)['end_year'] > cell['max_year']:
                raise ValueError(f"Date interval clipped in {cell['file']}")
            indexed.append(line)
    if Counter(source) != Counter(indexed):
        raise ValueError(f'Spatial index differs from source tile {key}')
    for line in source:
        row = json.loads(line)
        if not row['id'] or row['id'] in ids or row['taxon'] not in catalogue:
            raise ValueError(f"Duplicate, unidentified or unmapped record {row['id']}")
        ids[row['id']] = (row['taxon'],row['date'])
        if not tile['min_year'] <= row['year'] <= row.get('end_year',row['year']) <= tile['max_year']:
            raise ValueError(f"Invalid tile dates for {row['id']}")
        groups[row['taxon']].append(line)

if by_tile or len(ids) != manifest['observation_count'] or len(manifest['tiles']) != manifest['tile_count']:
    raise ValueError('Manifest and source counts disagree')

report = root / 'species-coverage.csv'
if args.build:
    species.mkdir(exist_ok=True)
    with report.open('w', newline='', encoding='utf-8') as file:
        writer = csv.writer(file, lineterminator='\n')
        writer.writerow(['taxon', 'common_name', 'scientific_name', 'records'])
        for key, info in catalogue.items():
            writer.writerow([key, info['common_name'], info['scientific_name'], len(groups[key])])
    manifest['species_counts'] = {key: len(groups[key]) for key in catalogue}
    (root / 'manifest.json').write_text(json.dumps(manifest, separators=(',', ':')) + '\n')

with report.open(encoding='utf-8') as file:
    expected = {r['taxon']: int(r['records']) for r in csv.DictReader(file)}
counts = {key: len(groups[key]) for key in catalogue}
if counts != expected or counts != manifest['species_counts']:
    raise ValueError('Species coverage changed. Review the source and rebuild the index.')
for key, rows in groups.items():
    path = species / (key + '.ndjson.gz')
    if not rows:
        if path.exists():
            raise ValueError(f'Stale species file {key}')
        continue
    if args.build:
        path.write_bytes(gzip.compress(b''.join(rows), compresslevel=6, mtime=0))
    with gzip.open(path) as stream:
        if list(stream) != rows:
            raise ValueError(f'Incorrect species index for {key}')
species_keys = [k for k,v in catalogue.items() if not v.get('group')]
print(f'{len(ids):,} unique records, {sum(bool(counts[k]) for k in species_keys)}/{len(species_keys)} species represented')
print(f'{sum(counts[k] for k in catalogue if catalogue[k].get("group")):,} records in separately counted groups')

# The source archive is a superset of the mapped records.
archive = data / 'archive'
index = json.loads((archive / 'index.json').read_text())
mapped = {int(k) for k in ids}
seen = set()
coverage = Counter()
for chunk in index['chunks']:
    with gzip.open(archive / chunk['file']) as stream:
        rows = json.load(stream)
    if len(rows) != chunk['count'] or rows[0][0] != chunk['first'] or rows[-1][0] != chunk['last']:
        raise ValueError(chunk['file'])
    if sorted({r[1] for r in rows}) != chunk['names']:
        raise ValueError('Incorrect search index')
    status = chunk['status']
    coverage[status] += len(rows)
    for row in rows:
        key = row[0]
        if key in seen or (key in mapped) != (status == 0):
            raise ValueError(f'Archive ID mismatch {key}')
        taxon=index['names'][row[1]][5]
        if status==0 and ids[str(key)] != (taxon,row[2].split('T')[0]):
            raise ValueError(f'Date or taxon mismatch {key}')
        if bool(taxon) != (status == 0):
            raise ValueError(f'Archive assignment mismatch {key}')
        seen.add(key)
if [coverage[i] for i in range(4)] != manifest["archive_counts"] or index["counts"] != manifest["archive_counts"] or not mapped <= seen or len(seen) != 2995282:
    raise ValueError('Unexpected release coverage')
print(f'{len(seen):,} unique GBIF archive records verified')
