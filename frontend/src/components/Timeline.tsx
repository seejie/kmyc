import { useRef } from "react";
import { clamp, formatDay, formatDayCN, parseDay } from "../lib/dates";
import type { Campaign, Phase } from "../types";

interface Props {
  campaign: Campaign;
  date: string;
  playing: boolean;
  onDate: (iso: string) => void;
  onTogglePlay: () => void;
  onMarker: (phase: Phase) => void;
}

export function Timeline({ campaign, date, playing, onDate, onTogglePlay, onMarker }: Props) {
  const trackRef = useRef<HTMLDivElement>(null);
  const start = parseDay(campaign.meta.start);
  const end = parseDay(campaign.meta.end);
  const span = Math.max(1, end - start);
  const current = parseDay(date);
  const ratio = clamp((current - start) / span, 0, 1);

  const scrub = (clientX: number) => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return;
    const t = clamp((clientX - rect.left) / rect.width, 0, 1);
    const day = Math.round((t * span) / 86_400_000);
    onDate(formatDay(start + day * 86_400_000));
  };

  const markers = campaign.phases.filter((phase) => phase.marker);
  const markerRows: number[] = [];
  for (let index = 0; index < markers.length; index += 1) {
    const pct = (parseDay(markers[index].start) - start) / span;
    let row = 0;
    let settled = false;
    while (!settled) {
      const collision = markers.slice(0, index).some((phase, earlier) => {
        const other = (parseDay(phase.start) - start) / span;
        return Math.abs(other - pct) < 0.055 && markerRows[earlier] === row;
      });
      if (collision) row += 1;
      else settled = true;
    }
    markerRows.push(row);
  }

  const years = [1950, 1951, 1952, 1953];
  const ticks: { pct: number; major: boolean }[] = [];
  for (let year = 1950; year <= 1953; year += 1) {
    for (let month = 1; month <= 12; month += 1) {
      const ms = Date.UTC(year, month - 1, 1);
      if (ms < start || ms > end) continue;
      ticks.push({ pct: (ms - start) / span, major: month === 1 });
    }
  }

  const anchors = campaign.keyframes.filter(
    (frame) => !markers.some((phase) => phase.start === frame.date),
  );

  return (
    <section className="timeline" aria-label="战史时间轴">
      <div className="tl-date">
        <div className="tl-kicker">战史时间</div>
        <div className="tl-day">{formatDayCN(current)}</div>
        <div className="tl-phase">{campaign.phases.find((phase) => date >= phase.start && date <= phase.end)?.name}</div>
      </div>
      <div
        className="tl-track"
        ref={trackRef}
        role="slider"
        tabIndex={0}
        aria-label="战史日期"
        aria-valuemin={0}
        aria-valuemax={Math.round(span / 86_400_000)}
        aria-valuenow={Math.round((current - start) / 86_400_000)}
        aria-valuetext={formatDayCN(current)}
        onPointerDown={(event) => {
          (event.currentTarget as HTMLDivElement).setPointerCapture(event.pointerId);
          scrub(event.clientX);
        }}
        onPointerMove={(event) => {
          if (event.buttons !== 1) return;
          scrub(event.clientX);
        }}
      >
        <div className="tl-line" />
        <div className="tl-progress" style={{ width: `${ratio * 100}%` }} />
        {ticks.map((tick) => (
          <i
            key={tick.pct}
            className={tick.major ? "tick major" : "tick"}
            style={{ left: `${tick.pct * 100}%` }}
          />
        ))}
        {years.map((year) => {
          const ms = Date.UTC(year, 0, 1);
          if (ms < start || ms > end) return null;
          return (
            <span key={year} className="year" style={{ left: `${((ms - start) / span) * 100}%` }}>
              {year}
            </span>
          );
        })}
        {anchors.map((frame) => (
          <i
            key={frame.id}
            className="anchor"
            title={frame.note ?? frame.date}
            style={{ left: `${((parseDay(frame.date) - start) / span) * 100}%` }}
          />
        ))}
        {markers.map((phase, index) => {
          const active = date >= phase.start && date <= phase.end;
          return (
            <button
              key={phase.id}
              type="button"
              className={active ? "marker on" : "marker"}
              style={{ left: `${((parseDay(phase.start) - start) / span) * 100}%` }}
              onPointerDown={(event) => event.stopPropagation()}
              onClick={(event) => {
                event.stopPropagation();
                onMarker(phase);
              }}
            >
              <span style={{ transform: `translate(${markerRows[index] * 36}px, ${-markerRows[index] * 28}px)` }}>
                {phase.name}
              </span>
              <i />
            </button>
          );
        })}
        <div className="playhead" style={{ left: `${ratio * 100}%` }} />
      </div>
      <button type="button" className={playing ? "play on" : "play"} onClick={onTogglePlay} aria-label={playing ? "暂停" : "播放"}>
        {playing ? (
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <rect x="6" y="5" width="4" height="14" fill="currentColor" />
            <rect x="14" y="5" width="4" height="14" fill="currentColor" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path d="M8 5 L19 12 L8 19 Z" fill="currentColor" />
          </svg>
        )}
      </button>
    </section>
  );
}
