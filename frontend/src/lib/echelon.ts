export type Echelon = "camp" | "army" | "division" | "brigade" | "regiment" | "battalion" | "company";

export type Force = "cpv" | "kpa" | "us" | "uk" | "rok" | "un";

export const ECHELON_RANK: Record<Echelon, number> = {
  camp: 0,
  army: 1,
  division: 2,
  brigade: 2,
  regiment: 3,
  battalion: 4,
  company: 5,
};

export const ECHELON_LABEL: Record<Echelon, string> = {
  camp: "阵营",
  army: "军",
  division: "师",
  brigade: "旅",
  regiment: "团",
  battalion: "营",
  company: "连",
};

export const FORCE_META: Record<Force, { mark: string; label: string; color: [number, number, number] }> = {
  cpv: { mark: "志", label: "志愿军", color: [198, 68, 54] },
  kpa: { mark: "朝", label: "朝鲜人民军", color: [214, 126, 64] },
  us: { mark: "美", label: "美军", color: [72, 142, 210] },
  uk: { mark: "英", label: "英联邦", color: [132, 178, 198] },
  rok: { mark: "韩", label: "韩军", color: [96, 158, 214] },
  un: { mark: "联", label: "联合国军", color: [66, 132, 198] },
};

/** One row of the floor control. Brigade shares the division floor. */
export const FLOORS = [
  { id: "camp", label: "阵营", zoom: 6.2, rank: 0 },
  { id: "army", label: "军", zoom: 7.0, rank: 1 },
  { id: "division", label: "师/旅", zoom: 7.7, rank: 2 },
  { id: "regiment", label: "团", zoom: 8.35, rank: 3 },
  { id: "battalion", label: "营", zoom: 8.95, rank: 4 },
  { id: "company", label: "连", zoom: 9.7, rank: 5 },
] as const;

export type FloorId = (typeof FLOORS)[number]["id"];

/** Zoomed-out shows the two camps. Zoomed-in shows companies. */
export function maxEchelonRank(zoom: number): number {
  if (zoom < 6.7) return 0;
  if (zoom < 7.35) return 1;
  if (zoom < 8.05) return 2;
  if (zoom < 8.65) return 3;
  if (zoom < 9.25) return 4;
  return 5;
}

export function floorForZoom(zoom: number): (typeof FLOORS)[number] {
  const rank = maxEchelonRank(zoom);
  return FLOORS.find((floor) => floor.rank === rank) ?? FLOORS[0];
}

export interface TreeUnit {
  id: string;
  echelon?: Echelon | null;
  parentId?: string | null;
  /** Coarse placeholder. Hidden once the map is zoomed finer than this unit. */
  schematic?: boolean | null;
  /** Keep this marker beside recorded children. It stands for the rest of the formation. */
  remainder?: boolean | null;
}

export function visibleUnitIds<T extends TreeUnit>(units: T[], zoom: number): Set<string> {
  const maxRank = maxEchelonRank(zoom);
  const byId = new Map(units.map((unit) => [unit.id, unit]));
  const children = new Map<string, string[]>();
  for (const unit of units) {
    if (!unit.parentId || !byId.has(unit.parentId)) continue;
    const list = children.get(unit.parentId) ?? [];
    list.push(unit.id);
    children.set(unit.parentId, list);
  }

  const rankOf = (unit: T) => (unit.echelon ? ECHELON_RANK[unit.echelon] : 1);

  const hasAllowedDescendant = (id: string): boolean => {
    for (const childId of children.get(id) ?? []) {
      const child = byId.get(childId);
      if (!child) continue;
      if (rankOf(child) <= maxRank) return true;
      if (hasAllowedDescendant(childId)) return true;
    }
    return false;
  };

  const visible = new Set<string>();
  for (const unit of units) {
    const rank = rankOf(unit);
    if (rank > maxRank) continue;
    if (unit.schematic && rank < maxRank) continue;
    if (hasAllowedDescendant(unit.id) && !unit.remainder) continue;
    visible.add(unit.id);
  }
  return visible;
}

export function isUpwardFallback<T extends TreeUnit>(unit: T, zoom: number): boolean {
  const rank = unit.echelon ? ECHELON_RANK[unit.echelon] : 1;
  return rank < maxEchelonRank(zoom);
}
