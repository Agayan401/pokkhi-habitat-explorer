"""Reproduce the separate ODbL district geometry layer. No occurrence data is used."""
import argparse, base64, collections, gzip, hashlib, json, pathlib
from shapely.geometry import shape
from shapely import set_precision

STATES=['Arunachal Pradesh','Assam','Manipur','Meghalaya','Mizoram','Nagaland','Sikkim','Tripura']
SNAPSHOT='64c2d8ecd0fe8481558ab931dbeeb8a5f74353ee79406e3b10576d22fb4e03ed'
SOURCE=f'https://www.geoboundaries.org/data/snapshots/{SNAPSHOT}/gbOpen/IND/ADM2/geoBoundaries-IND-ADM2.geojson'
SHA='dce11b25f7f746eac034f5cced28df7e337efde2f09582659d56f3ad1beeec45'
SCALE=1000000
def encode_ring(coords):
    prevx=prevy=0; out=[]
    for a,b in coords:
        x,y=round(a*SCALE),round(b*SCALE)
        out.extend((x-prevx,y-prevy));prevx,prevy=x,y
    return out
def main():
    p=argparse.ArgumentParser();p.add_argument('source',type=pathlib.Path);p.add_argument('out',type=pathlib.Path);a=p.parse_args()
    raw=a.source.read_bytes();assert hashlib.sha256(raw).hexdigest()==SHA,"Source checksum changed"
    features=[f for f in json.loads(raw)['features'] if f['properties']['ADM1_NAME'] in STATES]
    a.out.mkdir(parents=True,exist_ok=True);records=[];manifest=[]
    for i,state in enumerate(STATES):
        selected=sorted((f for f in features if f['properties']['ADM1_NAME']==state),key=lambda f:f['properties']['shapeName'])
        pack=[]
        for f in selected:
            prop=f['properties'];g=shape(f['geometry']);assert g.is_valid and not g.is_empty
            geom=set_precision(g,1/SCALE);assert geom.is_valid and not geom.is_empty
            # Rounding is sub-metre and retains all polygon components.
            assert geom.geom_type in ('Polygon','MultiPolygon')
            parts=[geom] if geom.geom_type=='Polygon' else list(geom.geoms)
            assert len(parts)==(1 if g.geom_type=='Polygon' else len(g.geoms))
            assert abs(g.area-geom.area)/g.area<0.0001
            identifier=prop['shapeID']
            entry=[identifier,prop['shapeName'],i]
            records.append(entry)
            pack.append([identifier,[[encode_ring(poly.exterior.coords),*[encode_ring(r.coords) for r in poly.interiors]] for poly in parts]])
        name=f'districts-{i}.txt'
        data=base64.b64encode(gzip.compress(json.dumps(pack,separators=(',',':')).encode(),compresslevel=9,mtime=0))
        (a.out/name).write_bytes(data)
        manifest.append(dict(state=state,districts=len(pack),file=name,bytes=len(data),sha256=hashlib.sha256(data).hexdigest()))
    assert len(records)==119 and len({r[0] for r in records})==119
    meta={'source':SOURCE,'source_sha256':SHA,'boundary_id':'IND-ADM2-76128533','year':2021,'source_attribution':'geoBoundaries / Pathways Data Pvt. Ltd. and lgdirectory.gov.in','license':'ODbL 1.0','license_url':'https://opendatacommons.org/licenses/odbl/1-0/','changes':'Northeast states subset; coordinate precision rounded to 0.000001 degree; delta-encoded, gzip and base64; no bird records included.','encoding_scale':SCALE,'catalogue':records,'files':manifest}
    (a.out/'districts-manifest.json').write_text(json.dumps(meta,indent=2,ensure_ascii=False)+'\n')
    print('district counts:',[(m['state'],m['districts'],m['bytes']) for m in manifest]);print('Total bytes:',sum(m['bytes'] for m in manifest))
if __name__=='__main__': main()
