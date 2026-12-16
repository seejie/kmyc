#!/usr/bin/env python3
"""Prepare self-hosted map data for the Korean War sand table.

Downloads:
- Natural Earth 1:10m land, countries, lakes and rivers (public domain)
- Mapzen Terrarium DEM tiles from the AWS Open Data terrain bucket

Writes:
- frontend/public/geo/*.geojson
- frontend/public/tiles/terrarium/{z}/{x}/{y}.png
- frontend/public/geo/terrain-manifest.json

The site never requests these hosts at runtime. Re-run is safe: existing
tiles are skipped. Requires network once. Python 3.11+ and shapely.
"""

from __future__ import annotations

import json
import math
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

from shapely.geometry import box, mapping, shape
from shapely.validation import make_valid

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "scripts" / ".cache"
GEO = ROOT / "frontend" / "public" / "geo"
TILES = ROOT / "frontend" / "public" / "tiles" / "terrarium"

# Wider than the camera, so edge tiles exist when the map pans.
WEST, SOUTH, EAST, NORTH = 121.5, 31.2, 133.2, 45.0
MIN_ZOOM = 4
MAX_ZOOM = 9
SIMPLIFY = 0.004  # degrees, about 400 m

NE_FILES = {
    "land": "https://raw.githubusercontent.com/martynafford/natural-earth-geojson/master/10m/physical/ne_10m_land.json",
    "countries": "https://raw.githubusercontent.com/martynafford/natural-earth-geojson/master/10m/cultural/ne_10m_admin_0_countries.json",
    "lakes": "https://raw.githubusercontent.com/martynafford/natural-earth-geojson/master/10m/physical/ne_10m_lakes.json",
    "rivers": "https://raw.githubusercontent.com/martynafford/natural-earth-geojson/master/10m/physical/ne_10m_rivers_lake_centerlines.json",
}

TERRARIUM = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
UA = "kmyc-map-prepare/1.0 (local sand-table; educational)"

# Used only if Natural Earth rivers in the bbox are too sparse to read.
FALLBACK_RIVERS = [
    {
        "type": "Feature",
        "properties": {"name": "清川江"},
        "geometry": {
            "type": "LineString",
            "coordinates": [
                [125.42, 39.58],
                [125.85, 39.68],
                [126.35, 39.72],
                [126.85, 39.66],
            ],
        },
    },
    {
        "type": "Feature",
        "properties": {"name": "大同江"},
        "geometry": {
            "type": "LineString",
            "coordinates": [
                [125.42, 38.72],
                [125.75, 39.03],
                [126.15, 39.08],
                [126.55, 39.02],
            ],
        },
    },
]


def download(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    if dest.exists() and dest.stat().st_size > 0:
        print(f"cache {dest.name}")
        return
    print(f"get {url}")
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    tmp = dest.with_suffix(dest.suffix + ".part")
    with urllib.request.urlopen(req, timeout=120) as resp, tmp.open("wb") as out:
        while True:
            chunk = resp.read(1024 * 256)
            if not chunk:
                break
            out.write(chunk)
    tmp.replace(dest)


def prop(props: dict, *keys: str):
    if not props:
        return None
    lower = {str(k).lower(): v for k, v in props.items()}
    for key in keys:
        value = lower.get(key.lower())
        if value not in (None, "", "-99"):
            return value
    return None


def round_geom(obj, nd: int = 4):
    if isinstance(obj, float):
        return round(obj, nd)
    if isinstance(obj, list):
        return [round_geom(v, nd) for v in obj]
    if isinstance(obj, dict):
        return {k: round_geom(v, nd) for k, v in obj.items()}
    return obj


def clip_features(raw: dict, keep) -> list[dict]:
    bbox = box(WEST, SOUTH, EAST, NORTH)
    features = []
    for feature in raw.get("features", []):
        geometry = feature.get("geometry")
        if not geometry:
            continue
        try:
            geom = make_valid(shape(geometry))
        except Exception:
            continue
        if geom.is_empty or not geom.intersects(bbox):
            continue
        clipped = geom.intersection(bbox)
        if clipped.is_empty:
            continue
        clipped = clipped.simplify(SIMPLIFY, preserve_topology=True)
        if clipped.is_empty:
            continue
        properties = keep(feature.get("properties") or {})
        features.append(
            {
                "type": "Feature",
                "properties": properties,
                "geometry": round_geom(mapping(clipped)),
            }
        )
    return features


def write_fc(path: Path, features: list[dict]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    payload = {"type": "FeatureCollection", "features": features}
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    size = path.stat().st_size
    print(f"wrote {path.relative_to(ROOT)} features={len(features)} bytes={size}")


def lng_x(lng: float, z: int) -> int:
    return int((lng + 180.0) / 360.0 * (2**z))


def lat_y(lat: float, z: int) -> int:
    n = 2**z
    lat_r = math.radians(lat)
    merc = math.log(math.tan(math.pi / 4 + lat_r / 2))
    return int((1 - merc / math.pi) / 2 * n)


def tile_jobs() -> list[tuple[int, int, int]]:
    jobs = []
    for z in range(MIN_ZOOM, MAX_ZOOM + 1):
        x0, x1 = lng_x(WEST, z), lng_x(EAST, z)
        y0, y1 = lat_y(NORTH, z), lat_y(SOUTH, z)
        for x in range(x0, x1 + 1):
            for y in range(y0, y1 + 1):
                jobs.append((z, x, y))
    return jobs


def fetch_tile(job: tuple[int, int, int]) -> tuple[int, bool]:
    z, x, y = job
    dest = TILES / str(z) / str(x) / f"{y}.png"
    if dest.exists() and dest.stat().st_size > 0:
        return dest.stat().st_size, False
    dest.parent.mkdir(parents=True, exist_ok=True)
    url = TERRARIUM.format(z=z, x=x, y=y)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    last_error: Exception | None = None
    for attempt in range(4):
        try:
            with urllib.request.urlopen(req, timeout=40) as resp:
                data = resp.read()
            if not data:
                raise RuntimeError("empty tile")
            dest.write_bytes(data)
            return len(data), True
        except Exception as exc:  # noqa: BLE001 — retry network flakes
            last_error = exc
            time.sleep(0.4 * (attempt + 1))
    raise RuntimeError(f"tile {z}/{x}/{y} failed: {last_error}")


def prepare_vectors() -> None:
    CACHE.mkdir(parents=True, exist_ok=True)
    paths = {}
    for name, url in NE_FILES.items():
        dest = CACHE / f"ne_10m_{name}.json"
        download(url, dest)
        paths[name] = dest

    land = json.loads(paths["land"].read_text(encoding="utf-8"))
    countries = json.loads(paths["countries"].read_text(encoding="utf-8"))
    lakes = json.loads(paths["lakes"].read_text(encoding="utf-8"))
    rivers = json.loads(paths["rivers"].read_text(encoding="utf-8"))

    write_fc(GEO / "land.geojson", clip_features(land, lambda _p: {"kind": "land"}))
    write_fc(
        GEO / "countries.geojson",
        clip_features(
            countries,
            lambda p: {
                "iso_a3": prop(p, "ISO_A3", "ADM0_A3", "iso_a3") or "",
                "name": prop(p, "NAME_ZH", "NAME_LONG", "ADMIN", "NAME", "name") or "",
            },
        ),
    )
    write_fc(
        GEO / "lakes.geojson",
        clip_features(lakes, lambda p: {"name": prop(p, "name", "NAME") or ""}),
    )

    def keep_river(p: dict) -> dict | None:
        rank = prop(p, "scalerank", "scaleRank")
        try:
            if rank is not None and float(rank) > 9:
                return None
        except (TypeError, ValueError):
            pass
        return {"name": prop(p, "name", "NAME") or ""}

    river_features = []
    for feature in rivers.get("features", []):
        kept = keep_river(feature.get("properties") or {})
        if kept is None:
            continue
        feature = {**feature, "properties": kept}
        river_features.extend(clip_features({"features": [feature]}, lambda p: p))
    if len(river_features) < 4:
        print("Natural Earth rivers sparse in bbox; using hand-traced major rivers")
        river_features = FALLBACK_RIVERS
    else:
        river_features = FALLBACK_RIVERS + river_features
    write_fc(GEO / "rivers.geojson", river_features)


def prepare_tiles() -> dict:
    jobs = tile_jobs()
    print(f"terrarium tiles z{MIN_ZOOM}-z{MAX_ZOOM}: {len(jobs)}")
    downloaded = 0
    total = 0
    done = 0
    with ThreadPoolExecutor(max_workers=16) as pool:
        futures = [pool.submit(fetch_tile, job) for job in jobs]
        for future in as_completed(futures):
            size, fresh = future.result()
            total += size
            downloaded += int(fresh)
            done += 1
            if done % 80 == 0 or done == len(jobs):
                print(f"  tiles {done}/{len(jobs)}  fresh {downloaded}  bytes {total}")
    manifest = {
        "source": "Mapzen Terrarium via AWS elevation-tiles-prod (SRTM and other open DEMs)",
        "encoding": "terrarium",
        "tileSize": 256,
        "minzoom": MIN_ZOOM,
        "maxzoom": MAX_ZOOM,
        "bbox": [WEST, SOUTH, EAST, NORTH],
        "count": len(jobs),
        "bytes": total,
        "probe": "/tiles/terrarium/6/54/24.png",
        "note": "Generated by scripts/prepare_map_data.py. Not requested from AWS at runtime.",
    }
    (GEO / "terrain-manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    probe = TILES / "6" / "54" / "24.png"
    if not probe.exists():
        print(f"warning: probe tile missing at {probe}", file=sys.stderr)
    print(f"terrain bytes={total} ({total / (1024 * 1024):.1f} MiB) fresh={downloaded}")
    return manifest


def main() -> None:
    prepare_vectors()
    prepare_tiles()
    print("map data ready")


if __name__ == "__main__":
    main()
