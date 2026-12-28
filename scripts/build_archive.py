"""Read unaltered GBIF fields and write searchable compressed chunks."""
from pathlib import Path
from zipfile import ZipFile
import csv
import gzip
import json

STATUSES = ['Mapped','Taxonomy review','Date unavailable','Outside boundary']
TOTAL = 2995282


def read_source(source):
    if source.is_dir():
        index = json.loads((source/'index.json').read_text())
        for ch in index['chunks']:
            for row in json.loads(gzip.decompress((source/ch['file']).read_bytes())):
                yield row, index['names'][row[1]][:5]
        return

    def table(name, columns):
        with archive.open(name) as f:
            fields = next(f).decode().strip().split('\t')
            cols = [fields.index(k) for k in columns.split()]
            for line in f:
                row = line.rstrip(b'\r\n').split(b'\t')
                yield int(row[0]), [row[i].decode() for i in cols]

    with ZipFile(source) as archive:
        publishers = dict(table('verbatim.txt', 'scientificName taxonRank vernacularName'))
        for key, values in table('occurrence.txt', 'license basisOfRecord eventDate year stateProvince decimalLatitude decimalLongitude class species scientificName'):
            license_, basis, date, year, state, lat, lon, group, species, sci = values
            if group!='Aves':
                raise ValueError(key)
            yield [key,None,date,state,lat,lon,basis,license_,year], publishers.pop(key)+[species,sci]
        if publishers:
            raise ValueError('Incomplete GBIF join')


class Archive:
    def __init__(self, path):
        self.path = path
        path.mkdir()
        self.names = {}
        self.buffer = [[] for _ in STATUSES]
        self.chunks = []
        self.counts = [0]*len(STATUSES)

    def add(self, row, name, status):
        row[1] = self.names.setdefault(name,len(self.names))
        self.buffer[status].append(row)
        self.counts[status] += 1
        if len(self.buffer[status])==30000:
            self.flush(status)

    def flush(self,status):
        rows = self.buffer[status]
        if not rows:
            return
        rows.sort()
        file = f'{len(self.chunks)}.json.gz'
        content = json.dumps(rows,separators=(',',':')).encode()
        (self.path/file).write_bytes(gzip.compress(content,compresslevel=4,mtime=0))
        self.chunks.append(dict(file=file,status=status,count=len(rows),first=rows[0][0],
                                last=rows[-1][0],names=sorted(set(r[1] for r in rows))))
        rows.clear()

    def finish(self):
        for s in range(len(STATUSES)):
            self.flush(s)
        index = dict(names=list(self.names),statuses=STATUSES,chunks=self.chunks,counts=self.counts)
        (self.path/'index.json').write_text(json.dumps(index,separators=(',',':')))


def export(source, file):
    index = json.loads((source/'index.json').read_text())
    with gzip.open(file,'wt',newline='',compresslevel=3) as out:
        writer = csv.writer(out)
        writer.writerow(['GBIF ID','Publisher name','Rank','Publisher common name','GBIF species','GBIF scientific name','Pokkhi ID','Pokkhi common name','Pokkhi scientific name','Date','State supplied','Latitude','Longitude','Basis','License','Year','Status'])
        for ch in index['chunks']:
            for key,i,*values in json.loads(gzip.decompress((source/ch['file']).read_bytes())):
                writer.writerow([key,*index['names'][i],*values,index['statuses'][ch['status']]])


if __name__=='__main__':
    import sys
    export(Path(sys.argv[1]),sys.argv[2])
