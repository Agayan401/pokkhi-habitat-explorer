#!/usr/bin/env python3
"""Build a complete 0.05-degree spatial-cell index for Pokkhi observation tiles.

Run from the repository root:
    python scripts/build_observation_spatial_index.py

The source tiles remain authoritative and are never modified. The generated cells
contain the original NDJSON records verbatim. Invalid/missing coordinates are
counted separately because the Explorer's spatial searches cannot match them.
"""
from __future__ import annotations

import argparse
import gzip
import json
import io
import math
import os
import shutil
import tempfile
from collections import defaultdict
from pathlib import Path
from typing import Any, Iterable

CELL_SIZE = 0.05
LAT_KEYS = ("lat", "decimalLatitude", "latitude")
LON_KEYS = ("lon", "decimalLongitude", "longitude", "lng")
DATE_KEYS = ("date", "eventDate", "event_date", "verbatimEventDate")
YEAR_KEYS = ("year", "eventYear")


def first_value(row: dict[str, Any], keys: Iterable[str]) -> Any:
    for key in keys:
        value = row.get(key)
        if value is not None and value != "":
            return value
    return None


def record_year(row: dict[str, Any]) -> int | None:
    date = first_value(row, DATE_KEYS)
    year = first_value(row, YEAR_KEYS)
    candidate = str(date)[:4] if date else (str(year)[:4] if year else "")
    try:
        parsed = int(candidate)
        return parsed if 1000 <= parsed <= 3000 else None
    except (TypeError, ValueError):
        return None


def coordinate(row: dict[str, Any]) -> tuple[float, float] | None:
    try:
        lat = float(first_value(row, LAT_KEYS))
        lon = float(first_value(row, LON_KEYS))
    except (TypeError, ValueError):
        return None
    if not (math.isfinite(lat) and math.isfinite(lon)):
        return None
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        return None
    return lat, lon


def cell_bounds(lat_i: int, lon_i: int) -> dict[str, float]:
    south = lat_i * CELL_SIZE
    west = lon_i * CELL_SIZE
    return {
        "west": round(west, 10),
        "east": round(west + CELL_SIZE, 10),
        "south": round(south, 10),
        "north": round(south + CELL_SIZE, 10),
    }


def build(root: Path, output_override: Path | None = None) -> dict[str, Any]:
    data_dir = root / "data" / "observations_25km_v1"
    source_manifest_path = data_dir / "manifest.json"
    source_dir = data_dir / "tiles"
    output_dir = output_override or (data_dir / "spatial_cells_v1")
    manifest = json.loads(source_manifest_path.read_text(encoding="utf-8"))
    source_tiles = manifest["tiles"]
    expected_total = int(manifest["observation_count"])

    output_dir.parent.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix="spatial_cells_build_", dir=output_dir.parent))
    cells_meta: dict[str, dict[str, Any]] = {}
    tile_report: dict[str, dict[str, int]] = {}
    total_rows = total_located = total_unlocated = 0

    try:
        for tile_key, tile_info in sorted(source_tiles.items()):
            source_path = source_dir / tile_info["file"]
            if not source_path.is_file():
                raise FileNotFoundError(f"Missing source tile: {source_path}")

            # Each source tile is processed independently; memory is bounded by
            # the largest source tile, not by the entire 2.7M-record dataset.
            grouped: dict[tuple[int, int], list[str]] = defaultdict(list)
            cell_years: dict[tuple[int, int], list[int]] = defaultdict(list)
            rows_in_tile = located = unlocated = 0

            with gzip.open(source_path, "rt", encoding="utf-8") as stream:
                for line_no, line in enumerate(stream, 1):
                    if not line.strip():
                        continue
                    try:
                        row = json.loads(line)
                    except json.JSONDecodeError as exc:
                        raise ValueError(f"{source_path}:{line_no}: invalid JSON: {exc}") from exc
                    if not isinstance(row, dict):
                        raise ValueError(f"{source_path}:{line_no}: expected a JSON object")
                    rows_in_tile += 1
                    point = coordinate(row)
                    if point is None:
                        unlocated += 1
                        continue
                    lat, lon = point
                    lat_i = math.floor(lat / CELL_SIZE)
                    lon_i = math.floor(lon / CELL_SIZE)
                    key = (lat_i, lon_i)
                    grouped[key].append(line.rstrip("\r\n"))
                    yr = record_year(row)
                    if yr is not None:
                        cell_years[key].append(yr)
                        if "end_year" in row:
                            cell_years[key].append(int(row["end_year"]))
                    located += 1

            expected_tile = int(tile_info["count"])
            if rows_in_tile != expected_tile:
                raise ValueError(
                    f"Source count mismatch for {tile_key}: manifest={expected_tile}, read={rows_in_tile}"
                )

            for (lat_i, lon_i), lines in grouped.items():
                cell_id = f"{tile_key}__{lat_i}_{lon_i}"
                filename = f"{cell_id}.ndjson.gz"
                with (staging / filename).open("wb") as raw_file:
                    with gzip.GzipFile(fileobj=raw_file, mode="wb", mtime=0) as compressed:
                        with io.TextIOWrapper(compressed, encoding="utf-8", newline="\n") as out:
                            out.write("\n".join(lines))
                            out.write("\n")
                years = cell_years[(lat_i, lon_i)]
                bounds = cell_bounds(lat_i, lon_i)
                cells_meta[cell_id] = {
                    "file": filename,
                    "count": len(lines),
                    "min_year": min(years) if years else 0,
                    "max_year": max(years) if years else 9999,
                    **bounds,
                    "source_tile": tile_key,
                }

            tile_report[tile_key] = {
                "source_count": rows_in_tile,
                "indexed_coordinate_count": located,
                "unlocated_count": unlocated,
                "cell_count": len(grouped),
            }
            total_rows += rows_in_tile
            total_located += located
            total_unlocated += unlocated
            print(
                f"{tile_key}: {rows_in_tile:,} rows | {located:,} indexed | "
                f"{unlocated:,} unlocated | {len(grouped):,} cells"
            )

        if total_rows != expected_total:
            raise ValueError(f"Dataset total mismatch: manifest={expected_total}, read={total_rows}")

        # A source tile is complete for spatial queries when every coordinate-
        # valid record is indexed. The app ignores invalid coordinates anyway.
        indexed_tiles = sum(
            1 for report in tile_report.values()
            if report["indexed_coordinate_count"] + report["unlocated_count"] == report["source_count"]
        )
        cell_total = sum(cell["count"] for cell in cells_meta.values())
        if cell_total != total_located:
            raise ValueError(f"Cell count mismatch: cells={cell_total}, located records={total_located}")

        output_manifest = {
            "version": "spatial_cells_v2_0.05deg",
            "cell_size_degrees": CELL_SIZE,
            "source_tiles": indexed_tiles,
            "source_tile_count": len(source_tiles),
            "cells": cells_meta,
            "coverage": {
                "source_observation_count": total_rows,
                "indexed_coordinate_count": total_located,
                "unlocated_count": total_unlocated,
                "cell_record_count": cell_total,
                "all_source_tiles_validated": len(tile_report) == len(source_tiles),
                "source_tile_counts_verified": True,
            },
        }
        (staging / "manifest.json").write_text(
            json.dumps(output_manifest, separators=(",", ":"), ensure_ascii=False) + "\n",
            encoding="utf-8",
        )
        (staging / "validation_report.json").write_text(
            json.dumps({
                "source_dataset": source_manifest_path.relative_to(root).as_posix(),
                "source_tile_count": len(source_tiles),
                "indexed_tile_count": indexed_tiles,
                "cell_count": len(cells_meta),
                "totals": output_manifest["coverage"],
                "tiles": tile_report,
            }, indent=2, ensure_ascii=False) + "\n",
            encoding="utf-8",
        )

        # Replace the old pilot only after every source tile and count validates.
        backup = output_dir.with_name(output_dir.name + ".previous")
        if backup.exists():
            shutil.rmtree(backup)
        if output_dir.exists():
            os.replace(output_dir, backup)
        os.replace(staging, output_dir)
        if backup.exists():
            shutil.rmtree(backup)

        print("\nVALIDATION PASSED")
        print(f"Source records: {total_rows:,}")
        print(f"Coordinate-indexed records: {total_located:,}")
        print(f"Unlocated records (excluded from spatial cells): {total_unlocated:,}")
        print(f"Spatial cells: {len(cells_meta):,}")
        print(f"Source tiles validated: {len(tile_report):,}/{len(source_tiles):,}")
        print(f"Output: {output_dir}")
        return output_manifest
    except Exception:
        if staging.exists():
            shutil.rmtree(staging)
        raise


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=Path.cwd(), help="Repository root")
    parser.add_argument("--output-dir", type=Path, default=None, help="Optional output directory")
    args = parser.parse_args()
    build(args.root.resolve(), args.output_dir.resolve() if args.output_dir else None)


if __name__ == "__main__":
    main()
