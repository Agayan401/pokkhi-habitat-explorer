# Pokkhi Explorer — non-commercial image preview

This is an isolated backup branch (`image-preview`). Do not merge into `main` or deploy through its GitHub Pages environment while reviewing. The main web release and observation/habitat data are unchanged.

## Design and sources

- One illustrative photo per currently accepted AviList scientific name. The historical groups intentionally do not display a representative species image.
- Pokkhi's 555 directory images are mapped by the reviewed AviList/eBird reconciliation or verified name, and version-pinned to the original repository. Original rights remain with their owners; individual photographers/permissions must be confirmed before public or commercial release.
- Missing species: prefer Commons photographs with explicit CC BY, CC BY-SA, CC0 or public-domain provenance, using Wikidata species image links or exact scientific-name categories. Fall back to research-grade iNaturalist observations where the photo itself has CC0, CC BY, CC BY-SA, CC BY-NC or CC BY-NC-SA and the observation identifies the exact species. No ND, rights-reserved third-party or licence-unknown images.
- The catalogue identifies the original source, attribution, licence, commercial-use classification, mapping method and the conversion. Photos are illustrations, not evidence for any report on the map. NC photos are for this non-commercial preview only; share-alike edits retain the source licence. A visual identity/quality review and confirmation of original Pokkhi rights are required before promotion.
- The generated 500 px WebP files are loaded lazily. Where a Pokkhi original cannot be fetched/converted, the preview uses the version-pinned source photo rather than inventing a replacement. Species without an acceptable image have a neutral “No photo” placeholder. The build does not modify the underlying species catalogue or observation datasets.

## Rebuild and view

A GitHub Actions workflow restricted to the `image-preview` branch refreshes photos, checksums and `release/photo-preview/report.json`, commits only to `image-preview`, and uploads a standalone preview artifact. It never deploys to the main site's Pages environment. On completion, download the artifact from the workflow run, unzip and run `python -m http.server 8000` in the extracted directory. Open `http://localhost:8000` to try the map and photos. To rebuild yourself: `python -m pip install Pillow==12.0.0` then `python release/photo-preview/build_photo_preview.py`; finally `python release/assemble.py _preview`.

Use `release/web/bird-photos/credits.html` and `release/photo-preview/report.json` to review coverage, licence and missing species. Replace noncommercial images or obtain permissions before commercial use. Keep this workflow on the backup branch only.
