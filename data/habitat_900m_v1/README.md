# Pokkhi Northeast India Habitat Blocks v1

## Overview

This package contains the validated 900 m habitat grid for the
Pokkhi Northeast India study area.

- Spatial resolution: 900 m × 900 m grid cells
- Source resolution: 30 m
- Active habitat cells: 325,206
- Spatial blocks: 394
- Block dimensions: 32 × 32 grid positions
- Habitat sources: GLC_FCS30D_2022 and GWL_FCS30D_2022

Each block is stored as a compressed JSON file. The manifest
provides block filenames, grid bounds, geographic bounding boxes,
record counts and compressed sizes.

## Files

- `manifest.json`: package metadata and block index
- `block_<row>_<col>.json.gz`: one spatial block

## Grid reference

Projection:

`+proj=aea +lat_1=22 +lat_2=29 +lat_0=25.5 +lon_0=92.5 +datum=WGS84 +units=m +no_defs`

Grid bounds:

- Left: -444600 m
- Top: 444600 m
- Cell size: 900 m
- Grid dimensions: 1031 columns × 933 rows

Cell centre:

- x = -444600 + (grid_col + 0.5) × 900
- y = 444600 - (grid_row + 0.5) × 900

GPS lookup must transform WGS84 longitude/latitude into the
grid CRS, then calculate:

- grid_col = floor((x + 444600) / 900)
- grid_row = floor((444600 - y) / 900)

The grid is sparse. Always verify that the calculated row/column
exists in the active habitat cells.

## Block lookup

For a grid position:

- block_row = floor(grid_row / 32)
- block_col = floor(grid_col / 32)

Block filename:

`block_<block_row>_<block_col>.json.gz`

Only occupied blocks are included in the manifest.

## Block schema

Each block contains:

- `schema`: `pokkhi_habitat_block_v1`
- `block`: block row, column, size and cell size
- `sources`: source dataset names
- `cell_fields`: ordered cell field names
- `composition_fields`: ordered composition field names
- `cells`: positional cell records
- `composition`: positional class-composition records

### Cell record fields

| Index | Field | Meaning |
|---:|---|---|
| 0 | grid_row | Grid row |
| 1 | grid_col | Grid column |
| 2 | boundary_area_m2 | Actual cell area inside study boundary |
| 3 | glc_valid_area_m2 | Valid GLC area |
| 4 | glc_nodata_area_m2 | GLC NoData area |
| 5 | glc_valid_pct | Valid GLC share of boundary area |
| 6 | glc_nodata_pct | GLC NoData share of boundary area |
| 7 | gwl_valid_area_m2 | Valid GWL area |
| 8 | gwl_nodata_area_m2 | GWL NoData area |
| 9 | gwl_valid_pct | Valid GWL share of boundary area |
| 10 | gwl_nodata_pct | GWL NoData share of boundary area |

### Composition record fields

| Index | Field | Meaning |
|---:|---|---|
| 0 | grid_row | Grid row |
| 1 | grid_col | Grid column |
| 2 | source_index | 0 = GLC, 1 = GWL |
| 3 | class_code | Original source class code |
| 4 | class_area_m2 | Area of class in square metres |
| 5 | pct_of_valid_area | Percentage of valid source area |
| 6 | pct_of_boundary_area | Percentage of actual boundary area |

## Source identifiers

- Source index 0: `GLC_FCS30D_2022`
- Source index 1: `GWL_FCS30D_2022`

Original source class codes are retained. Consult the master
source mapping and habitat dictionary for their ecological
interpretation.

## Interpretation rules

1. GLC and GWL are independent sources. Do not combine them
   through a majority vote.
2. GWL class 0 is valid non-wetland data, not NoData and not a
   Pokkhi habitat class.
3. GLC class 0 is NoData.
4. GWL class 255 is NoData according to the source raster metadata.
5. Preserve valid area and NoData area separately.
6. Use `pct_of_valid_area` to describe composition within valid
   source coverage.
7. Use `pct_of_boundary_area` to describe composition relative
   to the actual clipped cell boundary.
8. Do not discard small class areas or impose arbitrary class
   percentage thresholds.
9. Partial boundary cells must retain their actual boundary area.
10. Missing habitat data must never be interpreted as evidence
    that a habitat is absent.

## Validation

The complete package passed read-back validation:

- 394 readable block files
- 325,206 active cells
- 2,399,937 GLC composition records
- 432,970 GWL composition records
- 650,175 source-cell percentage groups checked
- Zero integrity errors

The SQLite master database remains the authoritative source.
