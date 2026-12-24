import { useEffect, useRef, useState } from "react";
import type { Money, MonthNames } from "../data/format";
import { useCountUp } from "../hooks/useCountUp";
import { useFitText } from "../hooks/useFitText";
import type { SliderRange } from "../state/budget";
import type { BudgetState, Month, Summary } from "../types";

const STATE_LABEL: Record<BudgetState, string> = {
  calm: "On pace",
  hot: "Trending over",
  over: "Over budget",
};

interface HeroProps {
  month: Month;
  names: MonthNames;
  summary: Summary;
  money: Money;
  slider: SliderRange;
  onBudget(budget: number, retune?: boolean): void;
}

/** The top of the page: what has been spent, against which budget, and how that is going. */
export function Hero({ month, names, summary, money, slider, onBudget }: HeroProps) {
  const [panelOpen, setPanelOpen] = useState(false);
  const sliderRef = useRef<HTMLInputElement>(null);

  const spent = money.number(useCountUp(summary.spent));
  const figureRef = useRef<HTMLParagraphElement>(null);
  useFitText(figureRef, money.symbol + spent);

  useEffect(() => {
    if (panelOpen) sliderRef.current?.focus();
  }, [panelOpen]);

  return (
    <section className="hero" aria-labelledby="period">
      <p className="eyebrow" id="period">
        {names.long} · day {month.today} of {month.daysInMonth}
      </p>
      <p className="figure" id="figure" ref={figureRef}>
        <span className="cur">{money.symbol}</span>
        <span>{spent}</span>
      </p>

      <div className="against">
        <p>
          spent of{" "}
          <button
            type="button"
            className="budget-btn"
            id="budget-btn"
            aria-expanded={panelOpen}
            aria-controls="budget-panel"
            onClick={() => setPanelOpen(!panelOpen)}
          >
            {money.format(summary.budget)}
          </button>
        </p>
        <p className="state" id="state" data-state={summary.state}>
          <span className="state-mark" aria-hidden="true" />
          <span>{STATE_LABEL[summary.state]}</span>
        </p>
      </div>

      <div className="budget-panel" id="budget-panel" hidden={!panelOpen}>
        <div className="budget-row">
          <label htmlFor="budget-num">Monthly budget</label>
          <BudgetNumber budget={summary.budget} onBudget={onBudget} />
        </div>
        <input
          ref={sliderRef}
          type="range"
          id="budget"
          aria-label="Monthly budget, slider"
          min={slider.min}
          max={slider.max}
          step={slider.step}
          value={summary.budget}
          onChange={(event) => onBudget(Number(event.target.value))}
        />
        <p className="hint">Slide or type to change it. It is remembered on this device.</p>
      </div>
    </section>
  );
}

/** The typed budget. It takes effect when the field is left or Enter is pressed. */
function BudgetNumber({ budget, onBudget }: { budget: number; onBudget(budget: number, retune: boolean): void }) {
  /** What is being typed, or null when the field simply shows the budget. */
  const [draft, setDraft] = useState<string | null>(null);

  const commit = () => {
    const value = Number(draft);
    if (draft !== null && value > 0 && value < 1e9) onBudget(value, true);
    setDraft(null);
  };

  return (
    <input
      type="number"
      id="budget-num"
      inputMode="decimal"
      min={0}
      step="any"
      value={draft ?? String(budget)}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => event.key === "Enter" && commit()}
    />
  );
}
