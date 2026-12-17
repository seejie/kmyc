import {
  MS_DAY,
  clamp,
  lerp,
  parseDay,
  smoothstep,
} from "./dates";
import type {
  Arrow,
  Campaign,
  FrontLine,
  Keyframe,
  LngLat,
  Order,
  Phase,
  RenderArrow,
  RenderFront,
  RenderModel,
  RenderUnit,
  Unit,
} from "../types";

export function pathLength(path: LngLat[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i += 1) {
    total += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
  }
  return total;
}

export function pointAt(path: LngLat[], distance: number): LngLat {
  if (path.length === 0) return [0, 0];
  if (path.length === 1 || distance <= 0) return [path[0][0], path[0][1]];
  let walked = 0;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1];
    const b = path[i];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (walked + seg >= distance || i === path.length - 1) {
      const t = seg === 0 ? 0 : clamp((distance - walked) / seg, 0, 1);
      return [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
    }
    walked += seg;
  }
  const last = path[path.length - 1];
  return [last[0], last[1]];
}

export function resample(path: LngLat[], count: number): LngLat[] {
  if (path.length === 0 || count <= 0) return [];
  if (count === 1 || path.length === 1) return [[path[0][0], path[0][1]]];
  const total = pathLength(path);
  if (total === 0) return Array.from({ length: count }, () => [path[0][0], path[0][1]] as LngLat);
  const out: LngLat[] = [];
  for (let i = 0; i < count; i += 1) out.push(pointAt(path, (total * i) / (count - 1)));
  return out;
}

export function lerpPath(a: LngLat[], b: LngLat[], t: number, samples = 48): LngLat[] {
  const left = resample(a, samples);
  const right = resample(b, samples);
  return left.map((point, index) => [
    lerp(point[0], right[index][0], t),
    lerp(point[1], right[index][1], t),
  ]);
}

/** Slice of a path between fractional distances along its length. */
export function sliceByFraction(path: LngLat[], start: number, end: number): LngLat[] {
  if (path.length === 0) return [];
  const total = pathLength(path);
  if (total === 0) return [[path[0][0], path[0][1]]];
  const d0 = clamp(start, 0, 1) * total;
  const d1 = clamp(end, 0, 1) * total;
  if (d1 <= d0 + 1e-8) return [pointAt(path, d0)];
  const points: LngLat[] = [pointAt(path, d0)];
  let walked = 0;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1];
    const b = path[i];
    const seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const next = walked + seg;
    if (next > d0 && walked < d1 && seg > 0) {
      if (next < d1 && next > d0) points.push([b[0], b[1]]);
    }
    walked = next;
  }
  points.push(pointAt(path, d1));
  return points;
}

export function bearingDeg(from: LngLat, to: LngLat): number {
  const degrees = (Math.atan2(to[0] - from[0], to[1] - from[1]) * 180) / Math.PI;
  return (degrees + 360) % 360;
}

/** Break a line into dash segments. Lengths are in degree units. */
export function dashLine(path: LngLat[], dash: number, gap: number): LngLat[][] {
  if (path.length < 2) return [];
  const segments: LngLat[][] = [];
  let drawing = true;
  let remain = dash;
  let cursor = path[0];
  let current: LngLat[] = [[cursor[0], cursor[1]]];
  for (let i = 1; i < path.length; i += 1) {
    const end = path[i];
    let left = Math.hypot(end[0] - cursor[0], end[1] - cursor[1]);
    if (left === 0) continue;
    const ux = (end[0] - cursor[0]) / left;
    const uy = (end[1] - cursor[1]) / left;
    while (left > 1e-8) {
      const step = Math.min(remain, left);
      cursor = [cursor[0] + ux * step, cursor[1] + uy * step];
      left -= step;
      remain -= step;
      if (drawing) current.push([cursor[0], cursor[1]]);
      if (remain <= 1e-8) {
        if (drawing && current.length >= 2) segments.push(current);
        drawing = !drawing;
        remain = drawing ? dash : gap;
        current = drawing ? [[cursor[0], cursor[1]]] : [];
      }
    }
  }
  if (drawing && current.length >= 2) segments.push(current);
  return segments;
}

function sortedFrames(campaign: Campaign): Keyframe[] {
  return [...campaign.keyframes].sort((a, b) => parseDay(a.date) - parseDay(b.date));
}

export function phaseAt(campaign: Campaign, iso: string): Phase {
  const time = parseDay(iso);
  return (
    campaign.phases.find((phase) => time >= parseDay(phase.start) && time <= parseDay(phase.end)) ??
    campaign.phases[campaign.phases.length - 1]
  );
}

function blendLines(a: FrontLine[], b: FrontLine[], t: number): RenderFront[] {
  const ids = new Set([...a.map((line) => line.id), ...b.map((line) => line.id)]);
  const out: RenderFront[] = [];
  for (const id of ids) {
    const left = a.find((line) => line.id === id);
    const right = b.find((line) => line.id === id);
    if (left && right) {
      out.push({ id, coordinates: lerpPath(left.coordinates, right.coordinates, t), opacity: 1 });
    } else if (left) {
      out.push({ id, coordinates: left.coordinates, opacity: 1 - t });
    } else if (right) {
      out.push({ id, coordinates: right.coordinates, opacity: t });
    }
  }
  return out.filter((line) => line.opacity > 0.02);
}

function blendUnits(a: Unit[], b: Unit[], t: number): RenderUnit[] {
  const ids = new Set([...a.map((unit) => unit.id), ...b.map((unit) => unit.id)]);
  const out: RenderUnit[] = [];
  for (const id of ids) {
    const left = a.find((unit) => unit.id === id);
    const right = b.find((unit) => unit.id === id);
    if (left && right) {
      const source = t < 0.5 ? left : right;
      out.push({
        id,
        name: source.name,
        side: source.side,
        position: [
          lerp(left.position[0], right.position[0], t),
          lerp(left.position[1], right.position[1], t),
        ],
        opacity: 1,
        echelon: source.echelon,
        parentId: source.parentId,
        schematic: source.schematic,
        remainder: source.remainder,
        role: source.role,
        sector: source.sector,
        force: source.force,
      });
    } else if (left) {
      out.push({ ...left, opacity: 1 - t });
    } else if (right) {
      out.push({ ...right, opacity: t });
    }
  }
  return out.filter((unit) => unit.opacity > 0.02);
}

function collectArrows(frames: Keyframe[], time: number): RenderArrow[] {
  const arrows: RenderArrow[] = [];
  for (let index = 0; index < frames.length; index += 1) {
    const frame = frames[index];
    const frameTime = parseDay(frame.date);
    const next = frames[index + 1];
    const defaultEnd = next ? parseDay(next.date) - MS_DAY : frameTime;
    for (const arrow of frame.arrows ?? []) {
      const start = arrow.activeFrom ? parseDay(arrow.activeFrom) : frameTime;
      const end = arrow.activeTo ? parseDay(arrow.activeTo) : defaultEnd;
      if (time < start || time > end) continue;
      const span = Math.max(MS_DAY, end - start);
      const reveal = clamp((time - start) / (span * 0.4), 0, 1);
      arrows.push({
        id: arrow.id,
        side: arrow.side,
        path: arrow.path,
        label: arrow.label,
        reveal: smoothstep(reveal),
      });
    }
  }
  return arrows;
}

function positionOnOrder(order: Order, time: number): LngLat {
  const sorted = [...order.positions].sort((a, b) => parseDay(a.date) - parseDay(b.date));
  let position = sorted[0].position;
  for (let index = 0; index < sorted.length - 1; index += 1) {
    const start = parseDay(sorted[index].date);
    const end = parseDay(sorted[index + 1].date);
    if (time < start) break;
    if (time >= end) {
      position = sorted[index + 1].position;
      continue;
    }
    const t = start === end ? 0 : (time - start) / (end - start);
    position = [
      lerp(sorted[index].position[0], sorted[index + 1].position[0], t),
      lerp(sorted[index].position[1], sorted[index + 1].position[1], t),
    ];
    break;
  }
  return position;
}

export function unitsFromOrders(orders: Order[] | undefined, iso: string): RenderUnit[] {
  if (!orders?.length) return [];
  const time = parseDay(iso);
  const units: RenderUnit[] = [];
  for (const order of orders) {
    if (time < parseDay(order.presentFrom) || time > parseDay(order.presentTo)) continue;
    units.push({
      id: order.id,
      name: order.name,
      side: order.side,
      position: positionOnOrder(order, time),
      opacity: 1,
      echelon: order.echelon,
      parentId: order.parentId,
      remainder: order.remainder,
      role: order.role,
      sector: order.sector,
      force: order.force,
    });
  }
  return units;
}

export function frameAt(campaign: Campaign, iso: string): RenderModel {
  const time = parseDay(iso);
  const frames = sortedFrames(campaign);
  let index = 0;
  for (let i = 0; i < frames.length - 1; i += 1) {
    if (time >= parseDay(frames[i].date)) index = i;
  }
  const left = frames[index];
  const right = frames[Math.min(index + 1, frames.length - 1)];
  const leftTime = parseDay(left.date);
  const rightTime = parseDay(right.date);
  const raw = leftTime === rightTime ? 0 : clamp((time - leftTime) / (rightTime - leftTime), 0, 1);
  const t = smoothstep(raw);
  const fadeStart = parseDay(campaign.lines.armisticeVisibleFrom);
  const fadeEnd = parseDay(campaign.meta.end);
  const armisticeOpacity =
    fadeEnd === fadeStart ? 1 : smoothstep((time - fadeStart) / (fadeEnd - fadeStart));
  return {
    date: iso,
    front: blendLines(left.frontLines, right.frontLines, t),
    units: [...blendUnits(left.units, right.units, t), ...unitsFromOrders(campaign.orders, iso)],
    arrows: collectArrows(frames, time),
    armisticeOpacity,
    phase: phaseAt(campaign, iso),
  };
}

export function battleActive(start: string, end: string, iso: string): boolean {
  const time = parseDay(iso);
  return time >= parseDay(start) && time <= parseDay(end);
}

export type { Arrow };
