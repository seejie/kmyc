export type Echelon = "army" | "division" | "regiment" | "battalion" | "company";

export const ECHELON_RANK: Record<Echelon, number> = {
  army: 0,
  division: 1,
  regiment: 2,
  battalion: 3,
  company: 4,
};

export const ECHELON_LABEL: Record<Echelon, string> = {
  army: "军",
  division: "师",
  regiment: "团",
  battalion: "营",
  company: "连",
};

/** Zoomed-out shows armies. Zoomed-in shows companies. */
export function maxEchelonRank(zoom: number): number {
  if (zoom < 6.55) return 0;
  if (zoom < 7.25) return 1;
  if (zoom < 8.05) return 2;
  if (zoom < 8.75) return 3;
  return 4;
}

export function echelonLabelForZoom(zoom: number): string {
  const rank = maxEchelonRank(zoom);
  const found = (Object.keys(ECHELON_RANK) as Echelon[]).find((key) => ECHELON_RANK[key] === rank);
  return ECHELON_LABEL[found ?? "army"];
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

  const rankOf = (unit: T) => (unit.echelon ? ECHELON_RANK[unit.echelon] : 0);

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
  return (unit.echelon ? ECHELON_RANK[unit.echelon] : 0) < maxEchelonRank(zoom);
}
