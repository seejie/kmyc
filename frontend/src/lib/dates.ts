export const MS_DAY = 86_400_000;

export function parseDay(iso: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new Error(`无法解析日期 ${iso}`);
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function formatDay(ms: number): string {
  const date = new Date(ms);
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${date.getUTCFullYear()}-${month}-${day}`;
}

export function formatDayCN(ms: number): string {
  const date = new Date(ms);
  return `${date.getUTCFullYear()}年${date.getUTCMonth() + 1}月${date.getUTCDate()}日`;
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(t: number): number {
  const x = clamp(t, 0, 1);
  return x * x * (3 - 2 * x);
}

export function daySpan(startIso: string, endIso: string): number {
  return Math.round((parseDay(endIso) - parseDay(startIso)) / MS_DAY);
}

/** Days advanced per second. Slows inside the four narrative windows. */
export function playDaysPerSecond(
  dateMs: number,
  windows: { start: number; end: number }[],
): number {
  let insideSpan = 0;
  let nearest = Infinity;
  for (const window of windows) {
    const span = Math.max(1, Math.round((window.end - window.start) / MS_DAY));
    if (dateMs >= window.start && dateMs <= window.end) insideSpan = span;
    nearest = Math.min(
      nearest,
      Math.abs(dateMs - window.start) / MS_DAY,
      Math.abs(dateMs - window.end) / MS_DAY,
    );
  }
  if (insideSpan > 0) return insideSpan > 20 ? 7 : 2.5;
  if (nearest < 18) return 9;
  return 42;
}
