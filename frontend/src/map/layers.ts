import type { Layer } from "@deck.gl/core";
import { PathLayer, PolygonLayer, ScatterplotLayer, TextLayer } from "@deck.gl/layers";
import { ECHELON_RANK, FORCE_META, visibleUnitIds, type Echelon, type Force } from "../lib/echelon";
import { battleActive, dashLine, sliceByFraction } from "../lib/interpolate";
import type { Campaign, LngLat, RenderArrow, RenderModel, RenderUnit, Side } from "../types";

const RED: [number, number, number] = [198, 68, 54];
const BLUE: [number, number, number] = [66, 132, 198];
const SAND: [number, number, number] = [214, 196, 160];
const IVORY: [number, number, number] = [236, 228, 210];
const BRASS: [number, number, number] = [198, 163, 106];

const FONT =
  '"Noto Serif SC", "Songti SC", "STSong", "PingFang SC", "Noto Sans SC", "WenQuanYi Micro Hei", "Droid Sans Fallback", serif';

function sideColor(side: Side): [number, number, number] {
  return side === "un" ? BLUE : RED;
}

function withAlpha(rgb: [number, number, number], alpha: number): [number, number, number, number] {
  return [rgb[0], rgb[1], rgb[2], Math.round(alpha)];
}

function markerRadius(echelon?: Echelon | null): number {
  const rank = echelon ? ECHELON_RANK[echelon] : 1;
  return [10, 7.4, 6.2, 5.2, 4.3, 3.5][rank] ?? 6;
}

function labelSize(echelon?: Echelon | null): number {
  const rank = echelon ? ECHELON_RANK[echelon] : 1;
  return [20, 15, 14, 13, 12, 12][rank] ?? 13;
}

function forceColor(force?: Force | null): [number, number, number] {
  return force ? FORCE_META[force].color : [198, 163, 106];
}

/** Stack labels that would sit on the same spot, and keep the dots on the position. */
function labelOffsets(units: RenderUnit[], zoom: number): Map<string, [number, number]> {
  const thresh = (18 * 360) / (512 * 2 ** zoom);
  const sorted = [...units].sort(
    (a, b) => b.position[1] - a.position[1] || a.position[0] - b.position[0],
  );
  const occupied: { lng: number; lat: number; row: number }[] = [];
  const offsets = new Map<string, [number, number]>();
  for (const unit of sorted) {
    let row = 0;
    while (
      row < 10 &&
      occupied.some(
        (item) =>
          Math.abs(item.lng - unit.position[0]) < thresh &&
          Math.abs(item.lat - unit.position[1]) < thresh &&
          item.row === row,
      )
    ) {
      row += 1;
    }
    occupied.push({ lng: unit.position[0], lat: unit.position[1], row });
    offsets.set(unit.id, [12, -row * 15]);
  }
  return offsets;
}

export function buildSceneLayers(
  campaign: Campaign,
  model: RenderModel,
  zoom: number,
  selectedBattleId: string | null,
  labels = true,
  selectedUnitId: string | null = null,
): Layer[] {
  const visible = visibleUnitIds(model.units, zoom);
  const units = model.units.filter((unit) => visible.has(unit.id));
  const offsets = labelOffsets(units, zoom);
  const places = campaign.places.filter((place) => {
    if (place.rank <= 0) return zoom < 7.1;
    if (place.rank === 1) return true;
    return zoom >= 6.9;
  });

  const parallel = dashLine(campaign.lines.parallel38, 0.16, 0.1);

  const battles = campaign.battles.map((battle) => ({
    ...battle,
    active: battleActive(battle.start, battle.end, model.date),
    selected: battle.id === selectedBattleId,
  }));

  return [
    new PathLayer({
      id: "front-glow",
      data: model.front,
      getPath: (line) => line.coordinates,
      getColor: (line) => withAlpha(SAND, 42 * line.opacity),
      getWidth: 16,
      widthUnits: "pixels",
      capRounded: true,
      jointRounded: true,
    }),
    new PathLayer({
      id: "front-core",
      data: model.front,
      getPath: (line) => line.coordinates,
      getColor: (line) => withAlpha(SAND, 230 * line.opacity),
      getWidth: 2.4,
      widthUnits: "pixels",
      capRounded: true,
      jointRounded: true,
    }),
    new PathLayer({
      id: "parallel-38",
      data: parallel,
      getPath: (path: LngLat[]) => path,
      getColor: withAlpha(BRASS, 210),
      getWidth: 1.6,
      widthUnits: "pixels",
      capRounded: true,
    }),
    new PathLayer({
      id: "armistice",
      data: model.armisticeOpacity > 0.03 ? [campaign.lines.armistice] : [],
      getPath: (path: LngLat[]) => path,
      getColor: withAlpha(IVORY, 230 * model.armisticeOpacity),
      getWidth: 2.2,
      widthUnits: "pixels",
      capRounded: true,
      jointRounded: true,
    }),
    new PolygonLayer({
      id: "battle-areas",
      data: battles,
      getPolygon: (battle) => battle.area,
      getFillColor: (battle) => {
        if (battle.selected) return [196, 71, 56, 64];
        if (battle.active) return [196, 71, 56, 34];
        return [198, 163, 106, 16];
      },
      getLineColor: (battle) =>
        battle.selected || battle.active ? [232, 214, 176, 220] : [198, 163, 106, 80],
      getLineWidth: 1.4,
      lineWidthUnits: "pixels",
      filled: true,
      stroked: true,
      pickable: true,
      autoHighlight: true,
      highlightColor: [198, 163, 106, 48],
    }),
    new ScatterplotLayer<RenderUnit>({
      id: "unit-rings",
      data: units.filter((unit) => unit.echelon !== "camp" && unit.force),
      getPosition: (unit) => unit.position,
      getFillColor: [0, 0, 0, 0],
      getLineColor: (unit) => withAlpha(forceColor(unit.force), 220 * unit.opacity),
      stroked: true,
      filled: true,
      lineWidthMinPixels: 2,
      getRadius: (unit) => markerRadius(unit.echelon) + 3.5,
      radiusUnits: "pixels",
    }),
    new ScatterplotLayer<RenderUnit>({
      id: "unit-marks",
      data: units,
      getPosition: (unit) => unit.position,
      getFillColor: (unit) => withAlpha(sideColor(unit.side), 230 * unit.opacity),
      getLineColor: (unit) => (unit.id === selectedUnitId ? [239, 231, 216, 240] : [8, 10, 8, 220]),
      stroked: true,
      filled: true,
      lineWidthMinPixels: 1,
      getLineWidth: (unit) => (unit.id === selectedUnitId ? 3 : 1),
      lineWidthUnits: "pixels",
      getRadius: (unit) => markerRadius(unit.echelon) + (unit.id === selectedUnitId ? 2 : 0),
      radiusUnits: "pixels",
      pickable: true,
    }),
    ...(labels
      ? [
    new TextLayer<RenderUnit>({
      id: "unit-badges",
      data: units.filter((unit) => unit.echelon !== "camp" && unit.force),
      getText: (unit) => (unit.force ? FORCE_META[unit.force].mark : ""),
      getPosition: (unit) => unit.position,
      getPixelOffset: (unit) => {
        const [x, y] = offsets.get(unit.id) ?? [12, 0];
        return [x - 2, y];
      },
      getTextAnchor: "end",
      getAlignmentBaseline: "center",
      getSize: (unit) => Math.max(11, labelSize(unit.echelon) - 1),
      sizeUnits: "pixels",
      getColor: (unit) => withAlpha(forceColor(unit.force), 245 * unit.opacity),
      fontFamily: FONT,
      fontWeight: 600,
      fontSettings: { sdf: true },
      outlineWidth: 3,
      outlineColor: [8, 10, 8, 230],
      characterSet: "auto",
    }),
    new TextLayer({
      id: "unit-names",
      data: units,
      getText: (unit) => unit.name,
      getPosition: (unit) => unit.position,
      getPixelOffset: (unit) => {
        const [x, y] = offsets.get(unit.id) ?? [12, 0];
        return unit.echelon === "camp" || !unit.force ? [x, y] : [x + 4, y];
      },
      getTextAnchor: "start",
      getAlignmentBaseline: "center",
      getSize: (unit) => labelSize(unit.echelon),
      sizeUnits: "pixels",
      getColor: (unit) => withAlpha(sideColor(unit.side), 235 * unit.opacity),
      fontFamily: FONT,
      fontWeight: 500,
      fontSettings: { sdf: true },
      outlineWidth: 3,
      outlineColor: [8, 10, 8, 220],
      characterSet: "auto",
    }),
    new TextLayer({
      id: "places",
      data: places,
      getText: (place) => place.name,
      getPosition: (place) => place.position,
      getSize: (place) => (place.rank <= 0 ? 20 : place.rank === 1 ? 15 : 12),
      sizeUnits: "pixels",
      getColor: (place) =>
        place.rank <= 0 ? [198, 163, 106, 110] : [236, 228, 210, 220],
      fontFamily: FONT,
      fontWeight: 500,
      fontSettings: { sdf: true },
      outlineWidth: 4,
      outlineColor: [8, 10, 8, 210],
      characterSet: "auto",
    }),
    new TextLayer({
      id: "battle-names",
      data: battles.filter((battle) => battle.selected || battle.active || zoom >= 7.4),
      getText: (battle) => battle.name,
      getPosition: (battle) => battle.center,
      getSize: 13,
      sizeUnits: "pixels",
      getColor: [239, 231, 216, 210],
      getPixelOffset: [0, -16],
      fontFamily: FONT,
      fontWeight: 600,
      fontSettings: { sdf: true },
      outlineWidth: 3,
      outlineColor: [8, 10, 8, 200],
      characterSet: "auto",
    }),
    new TextLayer({
      id: "line-labels",
      data: [
        { id: "p38", text: "三八线", position: [127.15, 38.12] as LngLat, color: withAlpha(BRASS, 230) },
        ...(model.armisticeOpacity > 0.45
          ? [
              {
                id: "mdl",
                text: "军事分界线",
                position: [128.15, 38.72] as LngLat,
                color: withAlpha(IVORY, 180 * model.armisticeOpacity),
              },
            ]
          : []),
      ],
      getText: (label) => label.text,
      getPosition: (label) => label.position,
      getColor: (label) => label.color,
      getSize: 12,
      sizeUnits: "pixels",
      fontFamily: FONT,
      fontWeight: 500,
      fontSettings: { sdf: true },
      outlineWidth: 3,
      outlineColor: [8, 10, 8, 200],
      characterSet: "auto",
    }),
        ]
      : []),
  ];
}

function arrowHead(tip: LngLat, from: LngLat, zoom: number): LngLat[] {
  const dx = tip[0] - from[0];
  const dy = tip[1] - from[1];
  const len = Math.hypot(dx, dy) || 1e-6;
  const ux = dx / len;
  const uy = dy / len;
  const length = 0.085 / 2 ** (zoom - 6);
  const wing = length * 0.45;
  const base: LngLat = [tip[0] - ux * length, tip[1] - uy * length];
  return [
    tip,
    [base[0] + -uy * wing, base[1] + ux * wing],
    [base[0] - -uy * wing, base[1] - ux * wing],
  ];
}

export function buildFlowLayers(
  arrows: RenderArrow[],
  now: number,
  zoom: number,
  showLabels = true,
): Layer[] {
  const flow = (now % 2800) / 2800;
  const trails: { id: string; side: Side; path: LngLat[] }[] = [];
  const pulses: { id: string; side: Side; path: LngLat[] }[] = [];
  const heads: { id: string; side: Side; polygon: LngLat[] }[] = [];
  const marks: { id: string; side: Side; text: string; position: LngLat }[] = [];

  for (const arrow of arrows) {
    if (arrow.reveal < 0.04 || arrow.path.length < 2) continue;
    const trail = sliceByFraction(arrow.path, 0, arrow.reveal);
    if (trail.length >= 2) trails.push({ id: arrow.id, side: arrow.side, path: trail });
    const start = flow * arrow.reveal * 0.78;
    const end = Math.min(arrow.reveal, start + arrow.reveal * 0.24);
    const pulse = sliceByFraction(arrow.path, start, end);
    if (pulse.length >= 2) {
      pulses.push({ id: arrow.id, side: arrow.side, path: pulse });
      const tip = pulse[pulse.length - 1];
      const prev = pulse[Math.max(0, pulse.length - 2)];
      heads.push({
        id: arrow.id,
        side: arrow.side,
        polygon: arrowHead(tip, prev, zoom),
      });
    }
    if (arrow.label && trail.length >= 2) {
      const mid = trail[Math.floor(trail.length / 2)];
      marks.push({ id: arrow.id, side: arrow.side, text: arrow.label, position: mid });
    }
  }

  return [
    new PathLayer({
      id: "arrow-glow",
      data: trails,
      getPath: (arrow) => arrow.path,
      getColor: (arrow) => withAlpha(sideColor(arrow.side), 70),
      getWidth: 10,
      widthUnits: "pixels",
      capRounded: true,
      jointRounded: true,
    }),
    new PathLayer({
      id: "arrow-core",
      data: trails,
      getPath: (arrow) => arrow.path,
      getColor: (arrow) => withAlpha(sideColor(arrow.side), 210),
      getWidth: 2.2,
      widthUnits: "pixels",
      capRounded: true,
      jointRounded: true,
    }),
    new PathLayer({
      id: "arrow-pulse",
      data: pulses,
      getPath: (arrow) => arrow.path,
      getColor: (arrow) => withAlpha(sideColor(arrow.side), 255),
      getWidth: 3.4,
      widthUnits: "pixels",
      capRounded: true,
      jointRounded: true,
    }),
    new PolygonLayer({
      id: "arrow-heads",
      data: heads,
      getPolygon: (head) => head.polygon,
      getFillColor: (head) => withAlpha(sideColor(head.side), 235),
      filled: true,
      stroked: false,
    }),
    ...(showLabels
      ? [
          new TextLayer({
            id: "arrow-labels",
            data: marks,
            getText: (label) => label.text,
            getPosition: (label) => label.position,
            getPixelOffset: [0, -14],
            getSize: 12,
            sizeUnits: "pixels",
            getColor: (label) => withAlpha(sideColor(label.side), 230),
            fontFamily: FONT,
            fontWeight: 500,
            fontSettings: { sdf: true },
            outlineWidth: 3,
            outlineColor: [8, 10, 8, 210],
            characterSet: "auto",
          }),
        ]
      : []),
  ];
}
