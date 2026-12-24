import type { Money, MonthNames } from "../data/format";
import type { Group, GroupBy, Summary } from "../types";
import { BAND_COLORS } from "./colors";

interface BreakdownProps {
  names: MonthNames;
  summary: Summary;
  money: Money;
  groupBy: GroupBy;
  onGroupBy(groupBy: GroupBy): void;
}

/** The list behind the bands, by service or by project. */
export function Breakdown({ names, summary, money, groupBy, onGroupBy }: BreakdownProps) {
  return (
    <section className="breakdown" aria-labelledby="breakdown-title">
      <div className="head">
        <h2 id="breakdown-title">Where it went</h2>
        <div className="seg" role="group" aria-label="Break down by">
          <button type="button" id="by-service" aria-pressed={groupBy === "service"} onClick={() => onGroupBy("service")}>
            Services
          </button>
          <button type="button" id="by-project" aria-pressed={groupBy === "project"} onClick={() => onGroupBy("project")}>
            Projects
          </button>
        </div>
      </div>

      <ol className="rows" id="rows">
        {summary.groups.map((group, i) => (
          <li className="row" key={group.name}>
            <span className="chip" aria-hidden="true" style={{ background: BAND_COLORS[i % BAND_COLORS.length] }} />
            <div>
              <p className="name">{group.name}</p>
              <p className="sub">{describe(group, names.previousShort)}</p>
            </div>
            <p className="amt">{money.format(group.total)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

/** "49% of spend · up 35% on Nov" */
function describe(group: Group, lastMonth: string): string {
  const share = `${Math.round(group.share * 100)}% of spend`;
  if (group.change === null || Math.abs(group.change) < 0.005) return share;
  const direction = group.change > 0 ? "up" : "down";
  return `${share} · ${direction} ${Math.round(Math.abs(group.change) * 100)}% on ${lastMonth}`;
}
