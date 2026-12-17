import type { Echelon, Force } from "./lib/echelon";

export type Side = "cpv" | "kpa" | "un";
export type { Echelon, Force };
export type LngLat = [number, number];

export interface Meta {
  id: string;
  title: string;
  subtitle: string;
  sample: boolean;
  disclaimer: string;
  start: string;
  end: string;
  introduction: string[];
  bbox: [number, number, number, number];
}

export interface Place {
  id: string;
  name: string;
  position: LngLat;
  rank: number;
}

export interface StaticLines {
  parallel38: LngLat[];
  armistice: LngLat[];
  armisticeVisibleFrom: string;
}

export interface Phase {
  id: string;
  name: string;
  start: string;
  end: string;
  kicker: string;
  narration: string[];
  marker: boolean;
}

export interface FrontLine {
  id: string;
  coordinates: LngLat[];
}

export interface Unit {
  id: string;
  name: string;
  side: Side;
  position: LngLat;
  echelon?: Echelon | null;
  parentId?: string | null;
  schematic?: boolean | null;
  remainder?: boolean | null;
  role?: string | null;
  sector?: string | null;
  force?: Force | null;
}

export interface OrderPosition {
  date: string;
  position: LngLat;
}

/** A formation that appears only inside a date window, at whatever echelon is recorded. */
export interface Order {
  id: string;
  name: string;
  side: Side;
  echelon: Echelon;
  parentId?: string | null;
  remainder?: boolean | null;
  force?: Force | null;
  role: string;
  sector: string;
  presentFrom: string;
  presentTo: string;
  positions: OrderPosition[];
}

export interface Arrow {
  id: string;
  side: Side;
  path: LngLat[];
  label?: string | null;
  activeFrom?: string | null;
  activeTo?: string | null;
}

export interface Keyframe {
  id: string;
  date: string;
  phaseId: string;
  note?: string | null;
  frontLines: FrontLine[];
  units: Unit[];
  arrows: Arrow[];
}

export interface Battle {
  id: string;
  name: string;
  start: string;
  end: string;
  phaseId: string;
  center: LngLat;
  zoom: number;
  area: LngLat[];
  summary: string;
  narration: string[];
}

export interface Campaign {
  meta: Meta;
  places: Place[];
  lines: StaticLines;
  phases: Phase[];
  keyframes: Keyframe[];
  battles: Battle[];
  orders?: Order[];
}

export interface RenderFront {
  id: string;
  coordinates: LngLat[];
  opacity: number;
}

export interface RenderUnit {
  id: string;
  name: string;
  side: Side;
  position: LngLat;
  opacity: number;
  echelon?: Echelon | null;
  parentId?: string | null;
  schematic?: boolean | null;
  remainder?: boolean | null;
  role?: string | null;
  sector?: string | null;
  force?: Force | null;
}

export interface RenderArrow {
  id: string;
  side: Side;
  path: LngLat[];
  label?: string | null;
  reveal: number;
}

export interface RenderModel {
  date: string;
  front: RenderFront[];
  units: RenderUnit[];
  arrows: RenderArrow[];
  armisticeOpacity: number;
  phase: Phase;
}
