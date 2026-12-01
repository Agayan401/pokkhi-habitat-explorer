# Pokkhi Habitat Explorer

A public, read-only interactive web map for exploring the Pokkhi ecological habitat layers.

## Tezpur pilot

- Pilot area: Tezpur, Assam, India
- Working grid: 100 m
- Sources: ESA WorldCover 2021, GLC_FCS30D 2022, GWL_FCS30D 2022
- Map interaction: click a location to inspect the full class composition of its grid cell.
- Layer selection: inspect WorldCover, GLC, or GWL independently.

## Scientific interpretation

- The three source datasets remain independent. Their classifications are not averaged or majority-voted.
- The map popup reports fractional area composition, not only the dominant category.
- Original source-class codes are retained for provenance.
- GWL class 0 is valid non-wetland, not NoData.
- Missing regional records or source data are not evidence of absence.
- Cell fractions are area estimates derived from raster aggregation. Partial boundary cells follow the approved pilot aggregation method.

## Data package expected at repository root

The Colab export will provide these four files:

- `tezpur_100m.json.gz` — full cell-level class composition and metadata
- `worldcover_100m.png` — WorldCover dominant-class display overlay
- `glc_100m.png` — GLC dominant-class display overlay
- `gwl_100m.png` — GWL dominant-class display overlay

The PNGs are for map display. The compressed JSON remains the source for cell-click details.

## Local development

Open `index.html` through a local HTTP server (not directly as a file URL) after placing the four data files at the repository root.

## Deployment

GitHub Actions deploys the static site to GitHub Pages on pushes to `main`. Once the first deployment succeeds, the public link will be:

https://agayan401.github.io/pokkhi-habitat-explorer/

## Status

The interactive interface and GitHub Pages workflow are committed. The verified Tezpur 100 m data package still needs to be added before the explorer can be used.
