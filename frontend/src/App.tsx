import { useEffect, useRef, useState } from "react";
import { fetchCampaign } from "./api";
import { MapStage, type MapMode } from "./components/MapStage";
import { Sidebar } from "./components/Sidebar";
import { Timeline } from "./components/Timeline";
import { MS_DAY, formatDay, parseDay, playDaysPerSecond } from "./lib/dates";
import { frameAt } from "./lib/interpolate";
import type { Campaign, Phase } from "./types";

export function App() {
  const [campaign, setCampaign] = useState<Campaign | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [date, setDate] = useState("1950-10-19");
  const [playing, setPlaying] = useState(false);
  const [mode, setMode] = useState<MapMode>("2d");
  const [battleId, setBattleId] = useState<string | null>(null);
  const [unitId, setUnitId] = useState<string | null>(null);
  const [zoom, setZoom] = useState(6);
  const dateRef = useRef(date);
  const campaignRef = useRef(campaign);
  dateRef.current = date;
  campaignRef.current = campaign;

  useEffect(() => {
    let cancelled = false;
    fetchCampaign()
      .then((data) => {
        if (cancelled) return;
        setCampaign(data);
        setDate("1950-10-19");
      })
      .catch((reason: unknown) => {
        if (cancelled) return;
        setError(reason instanceof Error ? reason.message : "无法读取战史数据");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let carry = 0;
    const tick = (now: number) => {
      const data = campaignRef.current;
      if (!data) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const current = parseDay(dateRef.current);
      const end = parseDay(data.meta.end);
      const windows = data.phases
        .filter((phase) => phase.marker)
        .map((phase) => ({ start: parseDay(phase.start), end: parseDay(phase.end) }));
      carry += dt * playDaysPerSecond(current, windows);
      const steps = Math.floor(carry);
      if (steps > 0) {
        carry -= steps;
        const next = current + steps * MS_DAY;
        if (next >= end) {
          setDate(data.meta.end);
          setPlaying(false);
          return;
        }
        setDate(formatDay(next));
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target && (target.tagName === "BUTTON" || target.tagName === "INPUT")) return;
      const data = campaignRef.current;
      if (!data) return;
      if (event.key === " ") {
        event.preventDefault();
        setPlaying((value) => !value);
      } else if (event.key === "ArrowRight" || event.key === "ArrowLeft") {
        event.preventDefault();
        const delta = event.key === "ArrowRight" ? 1 : -1;
        const next = parseDay(dateRef.current) + delta * MS_DAY;
        const start = parseDay(data.meta.start);
        const end = parseDay(data.meta.end);
        if (next < start || next > end) return;
        setDate(formatDay(next));
      } else if (event.key === "2") {
        setMode("2d");
      } else if (event.key === "3") {
        setMode("3d");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  if (error) {
    return (
      <div className="gate">
        <div className="seal" aria-hidden="true">
          <span>示</span><span>例</span><span>待</span><span>审</span>
        </div>
        <h1>史料服务未连接</h1>
        <p>{error}</p>
        <p className="gate-hint">先在 backend 目录启动 uvicorn，再刷新此页。</p>
      </div>
    );
  }

  if (!campaign) {
    return (
      <div className="gate">
        <div className="seal" aria-hidden="true">
          <span>示</span><span>例</span><span>待</span><span>审</span>
        </div>
        <h1>抗美援朝</h1>
        <p>正在铺开沙盘</p>
      </div>
    );
  }

  const model = frameAt(campaign, date);
  const battle = campaign.battles.find((item) => item.id === battleId) ?? null;

  const onMarker = (phase: Phase) => {
    setDate(phase.start);
    const match = campaign.battles.find((item) => item.phaseId === phase.id);
    setBattleId(match ? match.id : null);
    setUnitId(null);
  };
  const unit = unitId ? (model.units.find((item) => item.id === unitId) ?? null) : null;

  return (
    <div className="app">
      <div className="stage">
        <MapStage
          campaign={campaign}
          date={date}
          mode={mode}
          onMode={setMode}
          selectedBattleId={battleId}
          onSelectBattle={setBattleId}
          selectedUnitId={unitId}
          onSelectUnit={setUnitId}
          onZoom={setZoom}
        />
        <Sidebar
          campaign={campaign}
          phase={model.phase}
          date={date}
          battle={battle}
          onCloseBattle={() => setBattleId(null)}
          unit={unit}
          units={model.units}
          zoom={zoom}
          onCloseUnit={() => setUnitId(null)}
        />
      </div>
      <Timeline
        campaign={campaign}
        date={date}
        playing={playing}
        onDate={setDate}
        onTogglePlay={() => setPlaying((value) => !value)}
        onMarker={onMarker}
      />
    </div>
  );
}
