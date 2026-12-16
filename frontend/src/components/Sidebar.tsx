import { formatDayCN, parseDay } from "../lib/dates";
import type { Battle, Campaign, Phase } from "../types";

interface Props {
  campaign: Campaign;
  phase: Phase;
  date: string;
  battle: Battle | null;
  onCloseBattle: () => void;
}

export function Sidebar({ campaign, phase, date, battle, onCloseBattle }: Props) {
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
          {battle ? (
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
