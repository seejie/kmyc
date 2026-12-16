export type Side = "cpv" | "kpa" | "un";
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
