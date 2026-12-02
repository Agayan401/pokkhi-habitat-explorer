# Pokkhi Habitat & Bird Occurrence Explorer — Development Plan

## Project objective

Extend the existing Pokkhi Habitat Explorer into a research-oriented, interactive biodiversity and landscape explorer. Preserve the current v2 Tezpur–Brahmaputra habitat map and its scientific interpretation. The explorer is a research byproduct and must remain separate from the Perch identification/reranking engine.

## Existing application baseline (verified 2026-12-02)

- Repository: `Agayan401/pokkhi-habitat-explorer`
- Production branch: `main`
- Existing deployment: GitHub Pages
- Current habitat dataset: `data/pokkhi_tezpur_habitat_context_900m_v2.json.gz`
- Study area: approximately 400 km² Tezpur–Brahmaputra pilot
- Grid: 529 clipped 900 m cells (441 full, 88 partial)
- Source rasters: GLC_FCS30D 2022 and GWL_FCS30D 2022, with 30 m native source resolution
- Existing UI: Leaflet map, street/imagery basemaps, cell selection/search, independent GLC/GWL composition, coverage and NoData reporting
- Deployment workflow: GitHub Actions deploys the static site on pushes to `main`
- Historical 100 m files in the repository are not loaded by the active v2 application.

## Product principles

1. Preserve the current v2 application and habitat data. Develop on a feature branch and merge only after validation.
2. Keep GLC and GWL independent. Never average or majority-vote their classes.
3. Keep observation evidence separate from landscape-associated ecological evidence.
4. GBIF occurrence-record counts are not counts of individual birds, abundance estimates, or probabilities of presence.
5. Missing GBIF records do not establish ecological absence.
6. Landscape composition is not habitat preference, selection, dependency, or suitability.
7. Show data coverage, provenance, uncertainty, and evidence support wherever relevant.
8. Never use regional occurrence frequency to positively boost Perch scores. This explorer does not implement Perch reranking.

## Proposed user experience

### Map and selection
- Retain the existing habitat grid and cell inspector.
- Allow map click or coordinate search to select a location.
- Add an adjustable observation radius and date range.
- Draw the selected point and search-radius circle.
- Add observation point layers with clustering/scale-aware display.

### Observed birds
- Show records inside the selected radius and date interval.
- Provide species-level record counts, latest/earliest observation dates, and links to original GBIF records where available.
- Allow filtering to a species and inspecting individual records.
- Clearly label these as occurrence records, not individual bird counts.

### Neighbourhood habitat context
- Summarise GLC and GWL separately for the selected cell and a configurable neighbourhood.
- Make the neighbourhood definition explicit (selected cell, adjacent grid cells, or a user-defined radius).
- Use area-aware aggregation and report valid-data and NoData coverage.
- Do not treat GWL non-wetland class 0 as NoData or as a Pokkhi habitat category.

### Landscape-associated species
- Integrate the Stage 9 species-category evidence and reliability diagnostics.
- Present this as a separate ecological-context panel, never merged with nearby GBIF observations.
- Display source, category, composition, prevalence, effective support, concentration, and coverage.
- Initially use transparent evidence matching/explanation, not an unvalidated probability or opaque confidence score.
- Species with missing evidence remain unknown, not ecologically absent.

## Data architecture

The current site is static GitHub Pages. The browser must not download all 2.7 million occurrence records on initial load.

Preferred first implementation: a reproducible preprocessing pipeline that creates spatially and temporally partitioned, compressed static data shards plus a compact manifest/index. Candidate spatial indexing (e.g. H3 or geohash) and shard format will be selected after inspecting the actual GBIF export schema, file size, coordinate/date completeness, and browser performance. The browser fetches only intersecting spatial/time shards, then applies exact radius and date filters to records.

If the complete processed data volume or GitHub Pages delivery limits make this unsuitable, move the data assets to static object storage/CDN while keeping the application frontend on GitHub Pages. Do not introduce a paid service without explicit approval.

## Development phases

### Phase 0 — Baseline and safeguards
- Inspect the complete current app, deployment workflow, and v2 data schema.
- Create a feature branch.
- Add automated checks for the existing habitat payload and current app baseline.
- Keep production `main` unchanged during development.

### Phase 1 — Observation data audit and pipeline
- Inspect the canonical GBIF occurrence export and taxonomic reconciliation.
- Confirm fields, coordinate/date completeness, duplicates, taxon mapping, licensing and attribution requirements.
- Build a reproducible transformation/indexing script.
- Produce a data manifest and validation report.
- Do not discard raw occurrence provenance.

### Phase 2 — Map observations
- Add spatially indexed GBIF observations to the map.
- Add point clustering and species/date filtering.
- Validate selected points and counts against source records.

### Phase 3 — Radius and time analysis
- Add configurable radius and date controls.
- Calculate exact selected-area record counts and species summaries.
- Show individual records and source links.

### Phase 4 — Neighbourhood habitat analysis
- Aggregate habitat composition around a selected location.
- Provide selected-cell and neighbourhood views.
- Keep GLC/GWL composition, valid coverage and NoData separate.
- Validate calculations against the source grid.

### Phase 5 — Species ecological evidence
- Integrate the Stage 9 category-level evidence, coverage and reliability outputs.
- Explain why each species appears in the landscape-associated list.
- Keep observed and landscape-associated species lists distinct.

### Phase 6 — QA, documentation and deployment
- Test small/large radii, date boundaries, empty areas, edge cells, partial cells, missing dates/coordinates and source NoData.
- Test mobile and desktop layouts and browser performance.
- Document data sources, processing, caveats, and version metadata.
- Deploy only after review and validation.

## Automation and division of work

ChatGPT-led:
- Repository inspection and architecture
- Frontend implementation and refactoring
- Data-processing scripts and validation scripts
- GitHub Actions workflows
- Documentation, testing, bug fixes and release preparation
- GitHub feature branches and pull requests

User input required only where access or scientific judgement is unavoidable:
- Provide the actual processed GBIF export and Stage 9 outputs if they are not already accessible through connected files.
- Approve any new paid hosting/service, if required.
- Review the scientific interpretation and final user-facing behaviour before production release.

## Immediate next action

Complete Phase 0: inspect the existing app/data schema and establish automated baseline checks. Then audit the actual GBIF export before choosing the final spatial shard/index format. No production files are to be overwritten during this work.
