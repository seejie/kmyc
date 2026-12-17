import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { daySpan, parseDay, playDaysPerSecond } from "./dates";
import { visibleUnitIds } from "./echelon";
import {
  bearingDeg,
  dashLine,
  frameAt,
  pathLength,
  resample,
  sliceByFraction,
} from "./interpolate";
import type { Campaign } from "../types";

const campaign = JSON.parse(
  readFileSync(
    resolve(dirname(fileURLToPath(import.meta.url)), "../../../backend/data/campaign.json"),
    "utf8",
  ),
) as Campaign;

describe("dates", () => {
  it("counts the war in days", () => {
    expect(daySpan("1950-06-25", "1953-07-27")).toBe(1128);
  });

  it("slows playback inside a long battle", () => {
    const inside = playDaysPerSecond(parseDay("1952-10-20"), [
      { start: parseDay("1952-10-14"), end: parseDay("1952-11-25") },
    ]);
    const gap = playDaysPerSecond(parseDay("1951-03-01"), [
      { start: parseDay("1952-10-14"), end: parseDay("1952-11-25") },
    ]);
    expect(inside).toBeLessThan(gap);
  });
});

describe("geometry", () => {
  it("resamples endpoints and the midpoint of a straight line", () => {
    const line: [number, number][] = [
      [0, 0],
      [10, 0],
    ];
    const points = resample(line, 5);
    expect(points[0]).toEqual([0, 0]);
    expect(points[2][0]).toBeCloseTo(5);
    expect(points[4][0]).toBeCloseTo(10);
    expect(pathLength(points)).toBeCloseTo(10);
  });

  it("slices the middle half of a line", () => {
    const slice = sliceByFraction(
      [
        [0, 0],
        [10, 0],
      ],
      0.25,
      0.75,
    );
    expect(slice[0][0]).toBeCloseTo(2.5);
    expect(slice[slice.length - 1][0]).toBeCloseTo(7.5);
  });

  it("points a northbound segment at bearing 0 and an eastbound one at 90", () => {
    expect(bearingDeg([126, 38], [126, 39])).toBeCloseTo(0);
    expect(bearingDeg([126, 38], [127, 38])).toBeCloseTo(90);
  });

  it("breaks a line into dashes", () => {
    const dashes = dashLine(
      [
        [0, 0],
        [1, 0],
      ],
      0.2,
      0.1,
    );
    expect(dashes.length).toBeGreaterThan(2);
    expect(dashes[0].length).toBeGreaterThanOrEqual(2);
  });
});

describe("campaign frames", () => {
  it("holds the opening front on the first day and reveals entry arrows later", () => {
    const opening = frameAt(campaign, "1950-06-25");
    expect(opening.phase.id).toBe("background");
    expect(opening.arrows).toHaveLength(0);
    expect(opening.armisticeOpacity).toBe(0);
    const entry = frameAt(campaign, "1950-10-21");
    expect(entry.phase.id).toBe("entry");
    expect(entry.arrows.length).toBeGreaterThan(0);
    expect(entry.arrows.every((arrow) => arrow.reveal > 0)).toBe(true);
  });

  it("places a midpoint front between the two keyframe latitudes", () => {
    const before = frameAt(campaign, "1950-10-19").front.find((line) => line.id === "front");
    const after = frameAt(campaign, "1950-11-05").front.find((line) => line.id === "front");
    const mid = frameAt(campaign, "1950-10-27").front.find((line) => line.id === "front");
    expect(before && after && mid).toBeTruthy();
    const avg = (line: { coordinates: [number, number][] }) =>
      line.coordinates.reduce((sum, point) => sum + point[1], 0) / line.coordinates.length;
    const low = Math.min(avg(before!), avg(after!));
    const high = Math.max(avg(before!), avg(after!));
    expect(avg(mid!)).toBeGreaterThan(low);
    expect(avg(mid!)).toBeLessThan(high);
  });

  it("mixes company, battalion and division markers on 25 October 1950", () => {
    const frame = frameAt(campaign, "1950-10-25");
    const camps = visibleUnitIds(frame.units, 6.2);
    expect(camps.has("camp-cpv")).toBe(true);
    expect(camps.has("camp-un")).toBe(true);
    expect(camps.has("cpv-40")).toBe(false);
    const close = visibleUnitIds(frame.units, 9.8);
    expect(close.has("cpv-40-118-recon")).toBe(true);
    expect(close.has("cpv-40-118-354-2")).toBe(true);
    expect(close.has("cpv-40-119")).toBe(true);
    expect(close.has("cpv-40-118")).toBe(false);
    expect(close.has("cpv-40")).toBe(false);
    const regiments = visibleUnitIds(frame.units, 8.35);
    expect(regiments.has("cpv-40-118-354")).toBe(true);
    expect(regiments.has("cpv-40-118-354-2")).toBe(false);
    expect(regiments.has("cpv-40-118-recon")).toBe(false);
    expect(frameAt(campaign, "1950-10-19").units.some((unit) => unit.id === "cpv-40-118-recon")).toBe(
      false,
    );
  });

  it("shows the armistice line only near the end", () => {
    expect(frameAt(campaign, "1952-10-20").armisticeOpacity).toBe(0);
    expect(frameAt(campaign, "1953-07-27").armisticeOpacity).toBeGreaterThan(0.95);
  });
});
