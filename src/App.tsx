import { useEffect, useState } from "react";
import { Breakdown } from "./components/Breakdown";
import { BudgetField } from "./components/BudgetField";
import { DayBars } from "./components/DayBars";
import { Hero } from "./components/Hero";
import { Source } from "./components/Source";
import { useHeadroom } from "./state/useHeadroom";

/** How long the opening animation of the field runs. */
const OPENING_MS = 1900;

/**
 * The page, top to bottom. All state and actions come from useHeadroom;
 * the sections below only draw what they are given.
 */
export function App({ restored }: { restored?: unknown }) {
  const headroom = useHeadroom(restored);
  const { month, names, summary, money, settings } = headroom;
  const live = !month.sample;

  const [opening, setOpening] = useState(true);
  useEffect(() => {
    const timer = window.setTimeout(() => setOpening(false), OPENING_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <main className="app">
      <header className="top">
        <span className="mark">Headroom</span>
        <span className="tag" id="source-tag" data-live={live}>
          {live ? "Live" : "Sample data"}
        </span>
      </header>

      <Hero month={month} names={names} summary={summary} money={money} slider={headroom.slider} onBudget={headroom.setBudget} />
      <BudgetField names={names} summary={summary} money={money} rising={opening} />
      <DayBars month={month} names={names} summary={summary} money={money} />
      <Breakdown names={names} summary={summary} money={money} groupBy={settings.groupBy} onGroupBy={headroom.setGroupBy} />
      <Source headroom={headroom} />
    </main>
  );
}
