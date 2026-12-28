# Pokkhi EcoExplorer

A public map and searchable archive for bird observations and habitat context across Northeast India.

## Historical habitat pilot v2

- Study area: 400 km² Tezpur-Brahmaputra pilot.
- Context grid: 900 m × 900 m, clipped to the pilot boundary.
- Native working source resolution: 30 m.
- Grid: 529 intersecting cells (441 full and 88 partial).
- Active sources: GLC_FCS30D 2022 and GWL_FCS30D 2022.
- Geometry: clipped WGS84 cell polygons; clicking a polygon selects that exact cell.
- Search: grid-cell IDs such as `R10_C20`.

## Data package

The original pilot used the file below. The current explorer loads its regional assets from data/.

`data/pokkhi_tezpur_habitat_context_900m_v2.json.gz`

The compressed GeoJSON contains the cell polygons, metadata, per-cell source composition, data-coverage fields, and original source-class provenance. The file is decompressed in the browser using the Web Streams `DecompressionStream` API.

## Scientific interpretation

- GLC and GWL remain independent observations. The explorer never averages or majority-votes across sources.
- The cell panel reports the full Pokkhi habitat composition for the selected source.
- Percentages use each source's own valid classified area as the denominator.
- Boundary coverage, valid-data coverage, and NoData coverage are reported separately.
- GWL class 0 is valid non-wetland, not a Pokkhi habitat code and not NoData.
- GWL class 255 is treated as NoData according to the source raster metadata.
- Original source-class codes and mapping status are retained for provenance.
- Map fill colour shows only the dominant class for visual orientation; it is not used for ecological inference.
- Habitat context is descriptive and probabilistic, not a hard species filter. Regional occurrence frequency must never positively increase a species' identification rank.

## Historical files

The previous 100 m pilot assets may remain in the repository as historical v1 material, but they are not loaded by the current explorer. ESA WorldCover is not an active source in v2.

## Local development

Serve the repository through a local HTTP server (rather than opening `index.html` as a file URL). Keep the compressed data file at the path shown above. The page uses Leaflet from its public CDN for map display.

## Deployment

GitHub Actions deploys the static site to GitHub Pages when changes are pushed to `main`.

Public application:

https://agayan401.github.io/pokkhi-habitat-explorer/

## Regional bird observations

The current site has a map (index.html) and complete source search (archive.html).
The [GBIF download](https://doi.org/10.15468/dl.2ex8cz) contains 2,995,282 observations.
All are in the source archive. Under the reviewed release 2,992,296 are mapped.
The other records are listed in data/observations_25km_v1/unmapped.csv. The first
applicable exclusion is used, in order of boundary, date and identification.

* A point on the existing border is included. A point outside is excluded
  without rounding, snapping or adding a buffer. Distances in boundary-audit.csv
  are approximate metres to the project polygon calculated using local azimuthal
  equidistant projections centered on each point. The state filter uses the
  reported state with spelling and suffix normalization.
* The calendar date of an ISO timestamp is retained without UTC conversion.
  A reported month, year or interval overlaps a search if any part intersects
  the requested dates. The entire reported precision is displayed. Undated
  records remain available through the archive.
* The registry preserves the original 958 Pokkhi IDs, adds 31 species and
  provides two pre-split groups. Names, families and ranges use
  [AviList v2026](https://doi.org/10.2173/avilist.v2026). The map counts these
  groups separately. See data/catalogue-audit.csv and the name decisions in
  data/observations_25km_v1/taxonomy-review.csv. The latter includes all
  assignments, grouped by publisher name, rank, GBIF species and map status.
* Matching uses publisher scientific names with explicit historical and
  subspecies rules in scripts/taxonomy.py and the three TSV tables. Where
  a scientific name is absent, an existing GBIF species match can be used.
  A recorded occurrence is not independent confirmation of a sighting.
  There is no inference of species identity from habitat or proximity.

## Rebuilding this release

The scripts target this particular GBIF download and checklist. Use Python 3.12,
openpyxl, Shapely 2.1 or later, pyproj and Node.js. Start at the repository
root. Download the original Darwin Core archive from GBIF and the
[extended AviList workbook](https://www.avilist.org/wp-content/uploads/2026/10/AviList-v2026-20Oct2026-extended-version.xlsx).
Use a fresh staging directory, with inputs outside it.

    python scripts/recover_observations.py 0020214-261118162104854.zip AviList-v2026-20Oct2026-extended-version.xlsx stage
    python scripts/build_observation_spatial_index.py --root stage
    (cd stage && python ../scripts/audit_species.py --build)

The first input can also be data/archive, which contains the required source
fields from the same GBIF archive. The importer discards prior Pokkhi
assignments. It expects the existing study boundary, projection metadata and
original v2 catalogue. Keep these inputs in place. Review coverage changes.
Replace the generated archive and observations_25km_v1 directories in data
with the staged directories, and copy the staged v3 lookup and catalogue
audit to data. Keep the other habitat, boundary and naming assets.

    python scripts/audit_species.py
    node scripts/test_species.cjs
    python scripts/build_archive.py data/archive Pokkhi-reviewed-all.csv.gz

The first two checks run before GitHub Pages deployment. They compare the map
and archive IDs, dates, assignments and index contents, and test searches.
When making a different release, update the source totals, taxonomic rules
and data version, and review the reports before publishing.

Regional names use data/pokkhi_regional_names_v2.json. The prior file is
retained. The Northern Forktail label now points to Enicurus sinensis,
and the existing Grey-lored Broadbill, Little Heron, Little Swift and
Grey-headed Swamphen labels link to their current catalogue entries.
The Assamese strings are preserved. The original ID remains unchanged
for each pre-existing species, including the 39 with no qualifying rows.
