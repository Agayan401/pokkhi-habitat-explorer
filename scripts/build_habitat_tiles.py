#!/usr/bin/env python3
"""Build high-quality static XYZ habitat tiles from the validated 900 m block package."""
import gzip, json, os, shutil, subprocess
from pathlib import Path
import numpy as np
from osgeo import gdal, osr

ROOT=Path(__file__).resolve().parents[1]
DATA=ROOT/"data"/"habitat_900m_v1"
OUT=ROOT/"data"/"habitat_tiles"
TMP=ROOT/"build"/"habitat"
WIDTH,HEIGHT=1031,933
LEFT,TOP,CELL=-444600,444600,900
PALETTE={
10:(242,193,78),11:(246,189,96),12:(247,160,114),20:(231,111,81),
51:(112,193,179),52:(42,157,143),61:(167,201,87),62:(106,153,78),
71:(56,102,65),72:(27,67,50),81:(144,190,109),82:(67,170,139),
91:(138,201,12),92:(25,130,196),120:(201,166,107),121:(188,108,37),
122:(221,161,94),130:(233,196,106),140:(216,226,220),150:(176,137,104),
153:(167,201,87),181:(0,180,216),182:(72,202,228),183:(144,224,239),
190:(209,73,91),200:(156,102,68),201:(127,85,57),210:(39,125,161),220:(202,240,248)}
def main():
    manifest=json.loads((DATA/"manifest.json").read_text())
    classes=np.zeros((HEIGHT,WIDTH),dtype=np.uint16)
    total=0
    for key,meta in manifest["blocks"].items():
        path=DATA/meta["file"]
        with gzip.open(path,"rt",encoding="utf-8") as f: block=json.load(f)
        by_cell={}
        for comp in block["composition"]:
            if comp[2]!=0: continue
            k=(comp[0],comp[1])
            if k not in by_cell or comp[4]>by_cell[k][1]: by_cell[k]=(comp[3],comp[4])
        for cell in block["cells"]:
            row,col=int(cell[0]),int(cell[1])
            if cell[3]<=0 or (row,col) not in by_cell: continue
            code=by_cell[(row,col)][0]
            if code in PALETTE: classes[row,col]=code;total+=1
    TMP.mkdir(parents=True,exist_ok=True)
    OUT.mkdir(parents=True,exist_ok=True)
    rgba=np.zeros((4,HEIGHT,WIDTH),dtype=np.uint8)
    for code,color in PALETTE.items():
        mask=classes==code
        for band,value in enumerate(color): rgba[band][mask]=value
        rgba[3][mask]=255
    src=TMP/"habitat_aea.tif"
    drv=gdal.GetDriverByName("GTiff")
    ds=drv.Create(str(src),WIDTH,HEIGHT,4,gdal.GDT_Byte,options=["TILED=YES","COMPRESS=DEFLATE"])
    ds.SetGeoTransform((LEFT,CELL,0,TOP,0,-CELL))
    srs=osr.SpatialReference();srs.ImportFromProj4("+proj=aea +lat_1=22 +lat_2=29 +lat_0=25.5 +lon_0=92.5 +datum=WGS84 +units=m +no_defs")
    ds.SetProjection(srs.ExportToWkt())
    for i in range(4): ds.GetRasterBand(i+1).WriteArray(rgba[i])
    ds=None
    warped=TMP/"habitat_3857.tif"
    subprocess.run(["gdalwarp","-q","-t_srs","EPSG:3857","-r","near","-dstalpha",str(src),str(warped)],check=True)
    if OUT.exists(): shutil.rmtree(OUT)
    OUT.mkdir(parents=True)
    subprocess.run(["gdal2tiles.py","--xyz","-z","3-10","-w","none","--processes=2",str(warped),str(OUT)],check=True)
    (OUT/"README.txt").write_text("Pokkhi EcoExplorer habitat map tiles. Generated from the validated 900 m GLC_FCS30D_2022 dominant-class grid. XYZ PNG tiles, zoom levels 3-10. Transparent NoData.\n")
    print(f"Built tiles from {total:,} valid GLC cells.")
if __name__=="__main__": main()
