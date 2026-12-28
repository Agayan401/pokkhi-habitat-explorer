"""Rebuild GBIF download 0020214-261118162104854 in a new staging directory."""
import calendar
import csv
from collections import Counter,defaultdict
from datetime import date,datetime
from functools import lru_cache
import gzip
import json
import math
from pathlib import Path
import sys

from pyproj import Transformer
import shapely
from taxonomy import Checklist,DATA
from build_archive import Archive, STATUSES, TOTAL, read_source

ROOT = 'observations_25km_v1'
STATES = {'Assam','Arunachal Pradesh','Sikkim','Nagaland','Mizoram','Manipur','Meghalaya','Tripura'}


def endpoint(value,last):
    if 'T' in value:
        return datetime.fromisoformat(value).date()
    if len(value)==4:
        return date(int(value),12,31) if last else date(int(value),1,1)
    if len(value)==7:
        y,m=map(int,value.split('-'))
        return date(y,m,calendar.monthrange(y,m)[1] if last else 1)
    return date.fromisoformat(value)


@lru_cache(None)
def period(value):
    if not value:
        return None
    parts=value.split('/')
    if len(parts)>2:
        raise ValueError(value)
    first,last=endpoint(parts[0],False),endpoint(parts[-1],True)
    if last<first:
        raise ValueError(value)
    label=first.isoformat() if first==last else value
    return label,first.year,last.year


class Boundary:
    def __init__(self,projection):
        features=json.loads((DATA/'boundary/northeast_india_boundary.geojson').read_text())['features']
        self.shape=shapely.union_all([shapely.from_geojson(json.dumps(f['geometry'])) for f in features])
        if not self.shape.is_valid:
            raise ValueError('Invalid boundary')
        shapely.prepare(self.shape)
        self.project=Transformer.from_crs('EPSG:4326',projection,always_xy=True)
        self.outside=Counter()

    @lru_cache(None)
    def locate(self,x,y):
        if not shapely.intersects_xy(self.shape,x,y):
            # Radial distances from the observation are in metres in this local projection.
            crs=f'+proj=aeqd +lat_0={y} +lon_0={x} +datum=WGS84 +units=m'
            transform=Transformer.from_crs('EPSG:4326',crs,always_xy=True)
            line=shapely.transform(self.shape.boundary,transform.transform,interleaved=False)
            return None,round(line.distance(shapely.Point(0,0)),1)
        east,north=self.project.transform(x,y)
        return f'{math.floor(east/25000)}_{math.floor(north/25000)}',None


def write_csv(path,heading,rows):
    with path.open('w',newline='') as out:
        w=csv.writer(out,lineterminator='\n')
        w.writerow(heading)
        w.writerows(rows)


def build(source,workbook,stage):
    check=Checklist(workbook)
    out=stage/'data'
    root=out/ROOT
    tiles=root/'tiles'
    tiles.mkdir(parents=True,exist_ok=False)
    archive=Archive(out/'archive')
    manifest=json.loads((DATA/ROOT/'manifest.json').read_text())
    manifest.pop('species_counts',None)
    boundary=Boundary(manifest['projection'])
    counts,decisions,precision=Counter(),Counter(),Counter()
    groups=defaultdict(bytearray)
    bounds={}
    exceptions=[]
    ids=set()
    for row,fields in read_source(source):
        key,_,raw,state,lat,lon,basis,license_,year=row
        if key in ids or license_ not in ('CC_BY_4_0','CC0_1_0'):
            raise ValueError(key)
        ids.add(key)
        pub,rank,common,gbif,sci=fields
        name,reason=check.resolve(pub,rank.lower(),gbif)
        x,y=float(lon),float(lat)
        tile,distance=boundary.locate(x,y)
        dates=period(raw)
        status=3 if not tile else 2 if not dates else 1 if not name else 0
        taxon=english=''
        if status==0:
            label,start,end=dates
            taxon=check.key(name)
            english=check.mapping[taxon]['common_name']
            counts[taxon]+=1
            precision['interval' if '/' in raw else 'timestamp' if 'T' in raw else {4:'year',7:'month',10:'day'}[len(raw)]]+=1
            region=state.removeprefix('State of ').removesuffix(' State').removesuffix(' prov').rstrip('?')
            if region not in STATES:
                raise ValueError(region)
            item=dict(id=str(key),taxon=taxon,date=label,year=start,lat=y,lon=x,basis=basis,state=region)
            if start!=end:
                item['end_year']=end
            groups[tile].extend((json.dumps(item,separators=(',',':'))+'\n').encode())
            b=bounds.setdefault(tile,dict(file=f'tile_{tile}.ndjson.gz',count=0,min_year=start,max_year=end,west=x,east=x,south=y,north=y))
            b.update(count=b['count']+1,min_year=min(start,b['min_year']),max_year=max(end,b['max_year']),
                     west=min(x,b['west']),east=max(x,b['east']),south=min(y,b['south']),north=max(y,b['north']))
        else:
            if status==3:
                boundary.outside[(x,y,distance)]+=1
            exceptions.append([STATUSES[status],key,pub,rank,common,gbif,state,raw,license_,f'https://www.gbif.org/occurrence/{key}',lat,lon,distance,name,reason])
        decisions[pub,rank,gbif,name,reason,STATUSES[status]]+=1
        archive.add(row,(*fields,taxon,english,name if taxon else ''),status)
    if len(ids)!=TOTAL:
        raise ValueError(len(ids))
    archive.finish()
    print('Archive',archive.counts,'precision',precision,'species',len(counts),len(check.mapping),flush=True)
    check.save(out,counts)
    write_csv(root/'taxonomy-review.csv',['Publisher scientific name','Rank','GBIF species','AviList assignment','Basis or review reason','Status','Records'],
              [(*k,v) for k,v in decisions.most_common()])
    write_csv(root/'boundary-audit.csv',['Longitude','Latitude','Distance to boundary (m)','Records'],
              [(*k,v) for k,v in sorted(boundary.outside.items(),key=lambda p:p[0][2])])
    write_csv(root/'unmapped.csv',['Reason','GBIF ID','Publisher name','Rank','Publisher common name','GBIF species','State supplied','Date','Licence','Record URL','Latitude','Longitude','Distance outside (m)','Name candidate','Name decision'],exceptions)
    for tile,content in groups.items():
        (tiles/bounds[tile]['file']).write_bytes(gzip.compress(content,compresslevel=5,mtime=0))
    manifest.update(tiles=bounds,version='25km_v3',tile_count=len(bounds),observation_count=sum(counts.values()),
                    compressed_size_bytes=sum(p.stat().st_size for p in tiles.iterdir()),
                    date_precision=precision,archive_counts=archive.counts)
    (root/'manifest.json').write_text(json.dumps(manifest,separators=(',',':'))+'\n')


if __name__=='__main__':
    build(*map(Path,sys.argv[1:]))
