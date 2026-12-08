#!/usr/bin/env python3
"""Build XYZ habitat tiles using GWL wetland priority and GLC land-cover fallback."""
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
153:(167,201,87),180:(39,125,161),181:(0,180,216),182:(72,202,228),
183:(144,224,239),184:(130,130,130),185:(245,122,182),186:(102,205,171),
187:(68,79,137),190:(209,73,91),200:(156,102,68),201:(127,85,57),
202:(180,145,112),210:(39,125,161),220:(202,240,248)
}
GWL_WETLAND_CODES={180,181,182,183,184,185,186,187}
def dominant_classes(composition):
    """Return the largest-area class for each source and grid cell."""
    by_source_cell={}
    for comp in composition:
        row,col,source,code,area=comp[:5]
        source=int(source);code=int(code);area=float(area)
        # GLC 0 is NoData. GWL 255 is NoData; GWL 0 is valid non-wetland.
        if (source==0 and code==0) or (source==1 and code==255):
            continue
        key=(source,int(row),int(col))
        if key not in by_source_cell or area>by_source_cell[key][1]:
            by_source_cell[key]=(code,area)
    return by_source_cell
def main():
    manifest=json.loads((DATA/"manifest.json").read_text())
    classes=np.zeros((HEIGHT,WIDTH),dtype=np.uint16)
    total=0
    counts={"gwl_wetland_priority":0,"glc_fallback":0}
    for meta in manifest["blocks"].values():
        path=DATA/meta["file"]
        with gzip.open(path,"rt",encoding="utf-8") as f: block=json.load(f)
        by_source_cell=dominant_classes(block["composition"])
        for cell in block["cells"]:
            row,col=int(cell[0]),int(cell[1])
            glc_valid=float(cell[3])>0
            gwl_valid=float(cell[7])>0
            glc=by_source_cell.get((0,row,col))
            gwl=by_source_cell.get((1,row,col))
            # A dominant GWL wetland class overrides GLC, even where GLC
            # reports another land-cover class. GWL non-wetland is not
            # rendered as a habitat class; GLC remains the land-cover fallback.
            if gwl_valid and gwl and gwl[0] in GWL_WETLAND_CODES:
                code=gwl[0]
                counts["gwl_wetland_priority"]+=1
            elif glc_valid and glc:
                code=glc[0]
                counts["glc_fallback"]+=1
            else:
                # Includes GWL-only cells classified as non-wetland.
                continue
            if code in PALETTE:
                classes[row,col]=code
                total+=1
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
    (OUT/"README.txt").write_text(
        "Pokkhi EcoExplorer habitat map tiles. Built from the validated 900 m GLC_FCS30D_2022 and GWL_FCS30D_2022 composition grid. "
        "Dominant GWL wetland classes 180-187 take priority per cell; otherwise GLC supplies land cover. "
        "GWL class 0 is valid non-wetland (not NoData) and is not rendered as a habitat class; GWL 255 and GLC 0 are NoData. "
        "XYZ PNG tiles, zoom levels 3-10. Transparent NoData.\\n"
    )
    print(f"Built {total:,} mapped cells: {counts['gwl_wetland_priority']:,} GWL wetland priority, {counts['glc_fallback']:,} GLC fallback.")
if __name__=="__main__": main()
