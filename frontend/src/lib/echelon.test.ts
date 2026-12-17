import { describe, expect, it } from "vitest";
import { isUpwardFallback, maxEchelonRank, visibleUnitIds, type TreeUnit } from "./echelon";

const tree: TreeUnit[] = [
  { id: "army", echelon: "army" },
  { id: "div-118", echelon: "division", parentId: "army" },
  { id: "reg-354", echelon: "regiment", parentId: "div-118" },
  { id: "bn-2", echelon: "battalion", parentId: "reg-354" },
  { id: "coy", echelon: "company", parentId: "div-118" },
  { id: "div-119", echelon: "division", parentId: "army" },
  { id: "reg-352", echelon: "regiment", parentId: "div-118", remainder: true },
  { id: "bn-352-3", echelon: "battalion", parentId: "reg-352" },
  { id: "blob", echelon: "army", schematic: true },
];

function shown(zoom: number): string[] {
  return [...visibleUnitIds(tree, zoom)].sort();
}

describe("echelon zoom", () => {
  it("shows only armies when zoomed out", () => {
    expect(maxEchelonRank(6)).toBe(0);
    expect(shown(6)).toEqual(["army", "blob"]);
  });

  it("mixes company, regiment and division when zoomed to company", () => {
    const ids = shown(9);
    expect(ids).toContain("coy");
    expect(ids).toContain("bn-2");
    expect(ids).toContain("div-119");
    expect(ids).not.toContain("div-118");
    expect(ids).not.toContain("army");
    expect(ids).not.toContain("blob");
    expect(ids).toContain("reg-352");
    expect(ids).toContain("bn-352-3");
  });

  it("hides battalions until the map is close enough, and keeps the regiment", () => {
    const ids = shown(7.6);
    expect(ids).toContain("reg-354");
    expect(ids).not.toContain("bn-2");
    expect(ids).not.toContain("coy");
    expect(ids).toContain("div-119");
  });

  it("marks a division still on screen at company zoom as an upward fallback", () => {
    const division = tree.find((unit) => unit.id === "div-119")!;
    expect(isUpwardFallback(division, 9)).toBe(true);
    expect(isUpwardFallback(division, 6.8)).toBe(false);
  });
});
