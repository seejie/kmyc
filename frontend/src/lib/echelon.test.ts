import { describe, expect, it } from "vitest";
import { floorForZoom, isUpwardFallback, maxEchelonRank, visibleUnitIds, type TreeUnit } from "./echelon";

const tree: TreeUnit[] = [
  { id: "camp", echelon: "camp" },
  { id: "army", echelon: "army", parentId: "camp" },
  { id: "div-118", echelon: "division", parentId: "army" },
  { id: "reg-354", echelon: "regiment", parentId: "div-118" },
  { id: "bn-2", echelon: "battalion", parentId: "reg-354" },
  { id: "coy", echelon: "company", parentId: "div-118" },
  { id: "div-119", echelon: "division", parentId: "army" },
  { id: "reg-352", echelon: "regiment", parentId: "div-118", remainder: true },
  { id: "bn-352-3", echelon: "battalion", parentId: "reg-352" },
  { id: "brigade", echelon: "brigade", parentId: "camp" },
  { id: "blob", echelon: "army", parentId: "camp", schematic: true },
];

function shown(zoom: number): string[] {
  return [...visibleUnitIds(tree, zoom)].sort();
}

describe("echelon zoom", () => {
  it("shows only the two camps when zoomed all the way out", () => {
    expect(maxEchelonRank(6.2)).toBe(0);
    expect(floorForZoom(6.2).id).toBe("camp");
    expect(shown(6.2)).toEqual(["camp"]);
  });

  it("shows armies, not divisions or the camp, on the army floor", () => {
    expect(floorForZoom(7).label).toBe("军");
    const ids = shown(7);
    expect(ids).toContain("army");
    expect(ids).toContain("blob");
    expect(ids).not.toContain("camp");
    expect(ids).not.toContain("div-118");
    expect(ids).not.toContain("brigade");
  });

  it("shows a brigade beside divisions, and hides armies that have children", () => {
    expect(floorForZoom(7.7).label).toBe("师/旅");
    const ids = shown(7.7);
    expect(ids).toContain("div-118");
    expect(ids).toContain("div-119");
    expect(ids).toContain("brigade");
    expect(ids).not.toContain("army");
    expect(ids).not.toContain("reg-354");
  });

  it("mixes company, battalion and division when zoomed to company", () => {
    const ids = shown(9.8);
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
    const ids = shown(8.35);
    expect(ids).toContain("reg-354");
    expect(ids).not.toContain("bn-2");
    expect(ids).not.toContain("coy");
    expect(ids).toContain("div-119");
  });

  it("marks a division still on screen at company zoom as an upward fallback", () => {
    const division = tree.find((unit) => unit.id === "div-119")!;
    expect(isUpwardFallback(division, 9.8)).toBe(true);
    expect(isUpwardFallback(division, 7.7)).toBe(false);
  });
});
