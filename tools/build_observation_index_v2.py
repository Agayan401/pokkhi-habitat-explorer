#!/usr/bin/env python3
"""Build Pokkhi's spatial + yearly observation partitions from observations_25km_v1.

This is an offline build step. It does not alter the source v1 package or
change observation fields. Each output partition contains the original NDJSON
records for one existing 25 km spatial tile and one calendar year.
"""
from __future__ import annotations

import argparse
import gzip
import json
import re
from collections import defaultdict
from pathlib import Path
from typing import Any


SCHEMA = "pokkhi_observation_index_v2"


def record_year(row: dict[str, Any], line_no: int, source: Path) -> int | None:
    """Return a valid year, recovering from date when possible.

    None means the record has no defensible year and belongs in the
    spatial tile's unknown_year partition; the record is never discarded.
    """
    candidates = (row.get("year"), row.get("date") or row.get("eventDate") or "")
    for value in candidates:
        if value in (None, ""):
            continue
        try:
            year = int(str(value).strip()[:4])
        except (TypeError, ValueError):
            continue
        if 1000 <= year <= 2200:
            return year
    return None


def load_manifest(path: Path) -> dict[str, Any]:
    with path.open("r", encoding="utf-8") as handle:
        data = json.load(handle)
    if not isinstance(data.get("tiles"), dict) or not data["tiles"]:
        raise ValueError(f"Unexpected v1 manifest structure: {path}")
    return data


def build(source_dir: Path, output_dir: Path) -> dict[str, Any]:
    source_manifest_path = source_dir / "manifest.json"
    source_manifest = load_manifest(source_manifest_path)
    tile_dir = source_dir / "tiles"
    if not tile_dir.is_dir():
        raise FileNotFoundError(f"Missing source tile directory: {tile_dir}")

    output_tiles = output_dir / "tiles"
    output_tiles.mkdir(parents=True, exist_ok=True)

    partitions: dict[str, dict[str, Any]] = {}
    total_rows = 0
    total_bytes = 0
    source_tiles_seen = 0

    for tile_key, tile_meta in sorted(source_manifest["tiles"].items()):
        source_file = tile_dir / tile_meta["file"]
        if not source_file.is_file():
            raise FileNotFoundError(f"Missing source tile: {source_file}")

        # Only one source tile's year-partition writers are open at a time.
        writers: dict[int | None, Any] = {}
        counts: defaultdict[int | None, int] = defaultdict(int)
        try:
            with gzip.open(source_file, "rt", encoding="utf-8") as source:
                for line_no, line in enumerate(source, start=1):
                    if not line.strip():
                        continue
                    try:
                        row = json.loads(line)
                    except json.JSONDecodeError as exc:
                        raise ValueError(f"{source_file}:{line_no}: invalid JSON: {exc}") from exc
                    if not isinstance(row, dict):
                        raise ValueError(f"{source_file}:{line_no}: expected a JSON object")

                    year = record_year(row, line_no, source_file)
                    partition_year = str(year) if year is not None else "unknown"
                    if year not in writers:
                        safe_tile = re.sub(r"[^A-Za-z0-9_-]", "_", tile_key)
                        filename = f"tile_{safe_tile}_{partition_year}.ndjson.gz"
                        destination = output_tiles / filename
                        writers[year] = gzip.open(destination, "wt", encoding="utf-8", newline="\n")
                        partitions[f"{tile_key}/{partition_year}"] = {
                            "file": f"tiles/{filename}",
                            "tile": tile_key,
                            "year": year,
                            "year_unknown": year is None,
                            "count": 0,
                            # Parent-tile bounds are conservative and safe for candidate selection.
                            "west": tile_meta["west"],
                            "east": tile_meta["east"],
                            "south": tile_meta["south"],
                            "north": tile_meta["north"],
                        }
                    writers[year].write(json.dumps(row, ensure_ascii=False, separators=(",", ":")) + "\n")
                    counts[year] += 1
                    total_rows += 1
        finally:
            for handle in writers.values():
                handle.close()

        for year, count in counts.items():
            partition_year = str(year) if year is not None else "unknown"
            partitions[f"{tile_key}/{partition_year}"]["count"] = count
        source_tiles_seen += 1
        print(f"[{source_tiles_seen}/{len(source_manifest['tiles'])}] {tile_key}: "
              f"{sum(counts.values()):,} records in {len(counts)} year partitions")

    for item in partitions.values():
        total_bytes += (output_dir / item["file"]).stat().st_size

    expected = int(source_manifest.get("observation_count", total_rows))
    if total_rows != expected:
        raise RuntimeError(
            f"Record-count validation failed: source manifest={expected:,}, output={total_rows:,}"
        )

    manifest = {
        "schema": SCHEMA,
        "dataset": source_manifest.get("dataset", "Pokkhi Northeast India GBIF Observations"),
        "version": "spatial_year_v2",
        "source_version": source_manifest.get("version", "25km_v1"),
        "source_manifest": "data/observations_25km_v1/manifest.json",
        "boundary": source_manifest.get("boundary"),
        "tile_size_m": source_manifest.get("tile_size_m"),
        "projection": source_manifest.get("projection"),
        "format": "NDJSON gzip",
        "partitioning": ["existing_25km_spatial_tile", "calendar_year", "unknown_year"],
        "observation_count": total_rows,
        "source_tile_count": source_tiles_seen,
        "partition_count": len(partitions),
        "compressed_size_bytes": total_bytes,
        "partitions": partitions,
    }
    output_dir.mkdir(parents=True, exist_ok=True)
    with (output_dir / "manifest.json").open("w", encoding="utf-8") as handle:
        json.dump(manifest, handle, ensure_ascii=False, separators=(",", ":"))
        handle.write("\n")
    return manifest


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, required=True,
                        help="Path to observations_25km_v1")
    parser.add_argument("--output", type=Path, required=True,
                        help="New/empty output directory for spatial_year_v2")
    args = parser.parse_args()
    manifest = build(args.source, args.output)
    print("\nBUILD COMPLETE")
    print(f"Observations: {manifest['observation_count']:,}")
    print(f"Spatial source tiles: {manifest['source_tile_count']:,}")
    print(f"Spatial/year partitions: {manifest['partition_count']:,}")
    print(f"Compressed output: {manifest['compressed_size_bytes']:,} bytes")
    print(f"Manifest: {args.output / 'manifest.json'}")


if __name__ == "__main__":
    main()
