# Pokkhi Habitat Explorer — Data Sources and Licensing

Last reviewed: 4 December 2026

This register records the external datasets used by Pokkhi Habitat Explorer, their known licence terms, attribution details and outstanding provenance checks. It is a working provenance record, not legal advice.

## Commercial-use policy

Pokkhi aims to retain the flexibility to operate, distribute and commercialise the website and derived services.

- Prefer CC0, CC BY 4.0 and permissive software licences.
- Preserve required attribution, licence notices and source links.
- Do not assume that public availability means commercial reuse is permitted.
- Review the licence of each source dataset and each software dependency separately.
- Keep third-party source data distinguishable from Pokkhi code and derived products where practical.
- Do not add datasets with non-commercial restrictions or unclear redistribution rights without a deliberate review.

## Active data sources

### 1. GBIF occurrence records

- Provider: Global Biodiversity Information Facility (GBIF).
- Download DOI: https://doi.org/10.15468/dl.2ex8cz
- Download citation date: 27 November 2026.
- Download filters reported for this project: CC0 1.0 and CC BY 4.0; coordinate requirement enabled; geospatial issues excluded; Northeast India geographic scope.
- Download request reported: 2,995,282 records from 35 published datasets.
- Website package includes 2,995,282 source observations in the archive. The map includes 2,992,296 records across 433 source tiles, including 16,012 records assigned to two historical groups.
- Licence position: the download was filtered to CC0 and CC BY 4.0 records, both of which permit commercial use. CC BY records require appropriate attribution and licence information.
- Required citation: GBIF.org (27 November 2026). GBIF Occurrence Download https://doi.org/10.15468/dl.2ex8cz
- Important: retain the original GBIF download DOI and record-level provenance. Do not imply that all GBIF records generally are commercially reusable; this statement applies to this filtered download.

### 2. GLC_FCS30D 2022 land-cover data

- Dataset: GLC_FCS30D, global 30 m land-cover dynamics, 1985–2022; project uses the 2022 layer.
- Identified source record: Zenodo v2, https://doi.org/10.5281/zenodo.15063683
- Authors: Liangyun Liu, Xiao Zhang and Zhehua Li, Aerospace Information Research Institute, Chinese Academy of Sciences.
- Licence stated on the identified Zenodo v2 record: Creative Commons Attribution 4.0 International (CC BY 4.0).
- Publication: Zhang et al. (2024), Earth System Science Data, 16, 1353–1381. https://doi.org/10.5194/essd-16-1353-2024
- Commercial-use position: permitted under CC BY 4.0, subject to attribution and other licence conditions.
- Project use: source index 0 in the active 900 m habitat package.
- Provenance check still required: confirm that the original raster files used to create the Pokkhi habitat grid were obtained from this exact v2 source record/version. The repository manifest identifies the product and year, but does not itself establish the downloaded file's source URL or checksum.

Suggested attribution:
“GLC_FCS30D data by Liangyun Liu, Xiao Zhang and Zhehua Li, Aerospace Information Research Institute, Chinese Academy of Sciences; licensed under CC BY 4.0. https://doi.org/10.5281/zenodo.15063683”

### 3. GWL_FCS30D 2022 wetland data

- Dataset: GWL_FCS30D, global annual 30 m wetland maps, 2000–2022; project uses the 2022 layer.
- Identified source record: Zenodo, https://doi.org/10.5281/zenodo.10068479
- Authors: Liangyun Liu and Xiao Zhang; produced by the Aerospace Information Research Institute, Chinese Academy of Sciences.
- Licence reported for the Zenodo dataset: Creative Commons Attribution 4.0 International (CC BY 4.0).
- Publication: Zhang et al. (2024), “Global annual wetland dataset at 30 m with a fine classification system from 2000 to 2022”, Scientific Data 11, 310. https://doi.org/10.1038/s41597-024-03143-0
- Commercial-use position: permitted under CC BY 4.0, subject to attribution and other licence conditions.
- Project use: source index 1 in the active 900 m habitat package.
- Provenance check still required: confirm that the original 2022 raster files used in the Pokkhi habitat grid came from this exact Zenodo source record/version.

Suggested attribution:
“GWL_FCS30D data by Liangyun Liu and Xiao Zhang, Aerospace Information Research Institute, Chinese Academy of Sciences; licensed under CC BY 4.0. https://doi.org/10.5281/zenodo.10068479”

The dataset authors request that users planning scientific analysis papers contact them in advance and consider acknowledgement or co-authorship. This is described as a request, not a CC BY licence condition.

### 4. AviList v2026 taxonomy

- Dataset: AviList v2026 extended checklist (20 October 2026).
- Official checklist: https://www.avilist.org/checklist/v2026/
- Project use: Pokkhi retained 958 original IDs after checking names and families, and added 31 species under separate Avibase-based IDs. Two historical groups are kept outside the species totals.
- AviList Core Team. 2026. AviList, The Global Avian Checklist, v2026. https://doi.org/10.2173/avilist.v2026. CC BY 4.0 as specified on the checklist page. Names, ranges and proposal IDs were extracted for this adapted regional catalogue.
- Commercial-use position: permitted under CC BY 4.0, subject to attribution.
- Provenance item to retain: the exact downloaded workbook and its source URL/version.
- The official workbook citation and checklist licence were checked. Occurrence assignments, aliases and exceptions are Pokkhi adaptations.

## Administrative boundary data

The repository contains an official Northeast India study-area boundary at:

`data/boundary/northeast_india_boundary.geojson`

This boundary was used to define the eight-state study region and clip the observation package. Its precise originating dataset, version, redistribution terms and attribution have not yet been established in this register.

**Status: not yet cleared for commercial redistribution.**

Do not treat the word “official” or the fact that a boundary is publicly accessible as proof of commercial reuse rights. Before using or redistributing this boundary, record its original provider, source URL, version/date, licence and required attribution. The same checks apply to any future state or district boundary layers.

## Software, maps and other dependencies

Dataset licences do not establish the licences of the website's software dependencies, map tiles, geocoding services, fonts, icons or other assets.

Before commercial release, maintain a separate software/dependency inventory covering:
- JavaScript libraries and their exact versions and licences;
- basemap and tile providers, including caching and redistribution terms;
- geocoding/search providers and their terms of service;
- fonts, icons and other visual assets;
- hosting and domain-service terms.

## Active habitat package details

The repository's active habitat package is `data/habitat_900m_v1/`.

Its README identifies:
- GLC source: `GLC_FCS30D_2022`;
- GWL source: `GWL_FCS30D_2022`;
- 900 m × 900 m cells;
- 325,206 active cells;
- 394 spatial blocks.

The package preserves original source class codes and separate GLC/GWL composition. These are Pokkhi-processed spatial summaries derived from the source rasters; they are not the original source rasters.

## Clearance summary

| Source | Current assessment | Outstanding action |
|---|---|---|
| GBIF filtered occurrence download | CC0 / CC BY 4.0 filter reported; commercial use permitted | Preserve DOI, citation and record provenance |
| GLC_FCS30D | Identified v2 record is CC BY 4.0 | Match actual downloaded raster to exact source version |
| GWL_FCS30D | Identified source record is CC BY 4.0 | Match actual downloaded raster to exact source version |
| AviList v2026 | Project source notes record CC BY 4.0 | Confirm workbook licence/readme and attribution |
| NE India boundary GeoJSON | Unverified | Identify source and commercial redistribution terms |
| Future state/district boundaries | Not selected | Select only after licence and geometry validation |
| Software, basemaps and services | Not audited here | Complete separate dependency and service-terms review |

A source marked as commercially usable here is not a guarantee that every form of redistribution, database extraction or downstream use is automatically permitted. Preserve notices, comply with the applicable licence version, and obtain legal review before a significant commercial launch.
