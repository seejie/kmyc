import type { StyleSpecification } from "maplibre-gl";

function graticule() {
  const west = 123;
  const south = 33;
  const east = 131;
  const north = 43;
  const features = [];
  for (let lng = west; lng <= east; lng += 1) {
    features.push({
      type: "Feature" as const,
      properties: {},
      geometry: {
        type: "LineString" as const,
        coordinates: [
          [lng, south],
          [lng, north],
        ],
      },
    });
  }
  for (let lat = south; lat <= north; lat += 1) {
    features.push({
      type: "Feature" as const,
      properties: {},
      geometry: {
        type: "LineString" as const,
        coordinates: [
          [west, lat],
          [east, lat],
        ],
      },
    });
  }
  return { type: "FeatureCollection" as const, features };
}

export function createBaseStyle(maxZoom = 9): StyleSpecification {
  return {
    version: 8,
    name: "kmyc-sand",
    sources: {
      dem: {
        type: "raster-dem",
        tiles: ["/tiles/terrarium/{z}/{x}/{y}.png"],
        encoding: "terrarium",
        tileSize: 256,
        minzoom: 4,
        maxzoom: maxZoom,
      },
      "dem-shade": {
        type: "raster-dem",
        tiles: ["/tiles/terrarium/{z}/{x}/{y}.png"],
        encoding: "terrarium",
        tileSize: 256,
        minzoom: 4,
        maxzoom: maxZoom,
      },
      land: { type: "geojson", data: "/geo/land.geojson" },
      countries: { type: "geojson", data: "/geo/countries.geojson" },
      lakes: { type: "geojson", data: "/geo/lakes.geojson" },
      rivers: { type: "geojson", data: "/geo/rivers.geojson" },
      graticule: { type: "geojson", data: graticule() },
    },
    layers: [
      { id: "sea", type: "background", paint: { "background-color": "#0b1418" } },
      {
        id: "land",
        type: "fill",
        source: "land",
        paint: { "fill-color": "#161b16" },
      },
      {
        id: "countries",
        type: "fill",
        source: "countries",
        paint: {
          "fill-color": [
            "match",
            ["get", "iso_a3"],
            "PRK",
            "#2c3428",
            "KOR",
            "#26312a",
            "CHN",
            "#171c17",
            "JPN",
            "#151a16",
            "RUS",
            "#141916",
            "#1a1f1a",
          ],
        },
      },
      {
        id: "lakes",
        type: "fill",
        source: "lakes",
        paint: { "fill-color": "#102028" },
      },
      {
        id: "hillshade",
        type: "hillshade",
        source: "dem-shade",
        paint: {
          "hillshade-exaggeration": 0.62,
          "hillshade-shadow-color": "#050605",
          "hillshade-highlight-color": "#d9c7a2",
          "hillshade-accent-color": "#4a3c2c",
          "hillshade-illumination-direction": 318,
          "hillshade-illumination-anchor": "map",
        },
      },
      {
        id: "graticule",
        type: "line",
        source: "graticule",
        paint: { "line-color": "#c6a36a", "line-width": 0.6, "line-opacity": 0.14 },
      },
      {
        id: "borders",
        type: "line",
        source: "countries",
        paint: { "line-color": "#c6a36a", "line-width": 0.7, "line-opacity": 0.28 },
      },
      {
        id: "rivers",
        type: "line",
        source: "rivers",
        paint: { "line-color": "#6f92a0", "line-width": 1.05, "line-opacity": 0.55 },
      },
      {
        id: "coast",
        type: "line",
        source: "land",
        paint: { "line-color": "#b7ab96", "line-width": 1.1, "line-opacity": 0.7 },
      },
    ],
  };
}
