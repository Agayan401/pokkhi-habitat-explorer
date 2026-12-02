# Pokkhi Habitat Explorer

A public, read-only interactive map for exploring the Pokkhi habitat-context pilot around Tezpur, Assam, India.

## Current pilot: v2

- Study area: 400 km² Tezpur-Brahmaputra pilot.
- Context grid: 900 m × 900 m, clipped to the pilot boundary.
- Native working source resolution: 30 m.
- Grid: 529 intersecting cells (441 full and 88 partial).
- Active sources: GLC_FCS30D 2022 and GWL_FCS30D 2022.
- Geometry: clipped WGS84 cell polygons; clicking a polygon selects that exact cell.
- Search: grid-cell IDs such as `R10_C20`.

## Data package

The explorer loads:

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
