import { formatDayCN, parseDay } from "../lib/dates";
import { ECHELON_LABEL, FORCE_META, isUpwardFallback } from "../lib/echelon";
import type { Battle, Campaign, Phase, RenderUnit } from "../types";

interface Props {
  campaign: Campaign;
  phase: Phase;
  date: string;
  battle: Battle | null;
  onCloseBattle: () => void;
  unit: RenderUnit | null;
  units: RenderUnit[];
  zoom: number;
  onCloseUnit: () => void;
}

function ancestry(unit: RenderUnit, units: RenderUnit[]): string[] {
  const names: string[] = [];
  const seen = new Set<string>();
  let current: RenderUnit | undefined = unit;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    names.push(current.name);
    current = current.parentId ? units.find((item) => item.id === current?.parentId) : undefined;
  }
  return names.reverse();
}

export function Sidebar({
  campaign,
  phase,
  date,
  battle,
  onCloseBattle,
  unit,
  units,
  zoom,
  onCloseUnit,
}: Props) {
  const { meta } = campaign;
  return (
    <aside className="sidebar">
      <div className="spine">抗美援朝战争史</div>
      <div className="sidebar-scroll">
        <header className="mast">
          <div>
            <div className="mast-kicker">战史沙盘</div>
            <h1 className="mast-title">{meta.title}</h1>
            <p className="mast-sub">{meta.subtitle}</p>
          </div>
          {meta.sample ? (
            <div className="seal" aria-label="示例数据待审核">
              <span>示</span>
              <span>例</span>
              <span>待</span>
              <span>审</span>
            </div>
          ) : null}
        </header>
        {meta.sample ? <p className="disclaimer">{meta.disclaimer}</p> : null}
        <section className="intro">
          {meta.introduction.map((paragraph) => (
            <p key={paragraph}>{paragraph}</p>
          ))}
        </section>
        <section className="phase">
          <div className="phase-date">{formatDayCN(parseDay(date))}</div>
          {unit ? (
            <>
              <button type="button" className="text-btn" onClick={onCloseUnit}>
                {battle ? "返回战役" : "返回阶段叙述"}
              </button>
              <div className="phase-kicker">
                {ECHELON_LABEL[unit.echelon ?? "army"]}
                {unit.remainder ? " · 其余部队" : ""}
                {isUpwardFallback(unit, zoom) ? " · 向上兼容" : ""}
              </div>
              <h2 className="phase-name">{unit.name}</h2>
              {unit.force ? <p className="phase-range">力量 · {FORCE_META[unit.force].label}</p> : null}
              <p className="summary">{ancestry(unit, units).join(" / ")}</p>
              {unit.sector ? <p className="phase-range">{unit.sector}</p> : null}
              {unit.role ? <p>{unit.role}</p> : null}
              {isUpwardFallback(unit, zoom) ? (
                <p>这一级以下没有记载。地图放大后仍停在这里，和已经记到连、营的单位混在一起画。</p>
              ) : null}
            </>
          ) : battle ? (
            <>
              <button type="button" className="text-btn" onClick={onCloseBattle}>
                返回阶段叙述
              </button>
              <div className="phase-kicker">战役</div>
              <h2 className="phase-name">{battle.name}</h2>
              <p className="phase-range">
                {battle.start} — {battle.end}
              </p>
              <p className="summary">{battle.summary}</p>
              {battle.narration.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </>
          ) : (
            <>
              <div className="phase-kicker">{phase.kicker}</div>
              <h2 className="phase-name">{phase.name}</h2>
              <p className="phase-range">
                {phase.start} — {phase.end}
              </p>
              {phase.narration.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </>
          )}
        </section>
      </div>
    </aside>
  );
}
