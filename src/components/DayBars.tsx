import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Money, MonthNames } from "../data/format";
import { useWidth } from "../hooks/useWidth";
import type { Month, Summary } from "../types";
import { COLORS } from "./colors";

const HEIGHT = 104;
const TOP = 8;
const BASE = HEIGHT - 22;
/** After a drag ends, the readout goes back to today. */
const RETURN_AFTER_MS = 1800;

interface DayBarsProps {
  month: Month;
  names: MonthNames;
  summary: Summary;
  money: Money;
}

/** One small rounded bar per day. Drag across them to read a day. */
export function DayBars({ month, names, summary, money }: DayBarsProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const width = useWidth(boxRef);
  const slot = width / month.daysInMonth;

  /** The day being read, or null for today. */
  const [picked, setPicked] = useState<number | null>(null);
  const selected = Math.min(picked ?? month.today, month.today);
  const dragging = useRef(false);
  const returnTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(returnTimer.current), []);

  const readAt = (event: PointerEvent<HTMLDivElement>) => {
    const x = event.clientX - event.currentTarget.getBoundingClientRect().left;
    window.clearTimeout(returnTimer.current);
    setPicked(Math.max(1, Math.ceil(x / slot)));
  };
  const release = () => {
    dragging.current = false;
    window.clearTimeout(returnTimer.current);
    returnTimer.current = window.setTimeout(() => setPicked(null), RETURN_AFTER_MS);
  };

  return (
    <section className="days" aria-labelledby="days-title">
      <div className="head">
        <h2 id="days-title">Day by day</h2>
        <p className="readout" id="readout" aria-live="polite">
          <b>{selected === month.today ? "Today" : `${names.short} ${selected}`}</b>
          {" · " + money.format(summary.daily[selected - 1] || 0)}
        </p>
      </div>

      <div
        className="days-svg"
        id="days-svg"
        ref={boxRef}
        onPointerDown={(event) => {
          dragging.current = true;
          readAt(event);
        }}
        onPointerMove={(event) => (event.pointerType === "mouse" || dragging.current) && readAt(event)}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
      >
        <BarsDrawing width={width} month={month} summary={summary} selected={selected} label={`Spend for each day of ${names.long} so far.`} />
      </div>

      <div className="pair">
        <div>
          <p className="k">7-day average</p>
          <p className="v" id="v-avg">
            {money.format(summary.recentDaily)}
          </p>
        </div>
        <div>
          <p className="k">Room per day</p>
          <p className="v" id="v-safe">
            {money.format(summary.safeDaily)}
          </p>
        </div>
      </div>
      <p className="note" id="pace-note">
        The dotted line is {money.format(summary.budget / month.daysInMonth)} a day, the pace that lands exactly on
        budget.
      </p>
    </section>
  );
}

interface BarsDrawingProps {
  width: number;
  month: Month;
  summary: Summary;
  selected: number;
  label: string;
}

function BarsDrawing({ width: w, month, summary, selected, label }: BarsDrawingProps) {
  const { daysInMonth, today } = month;
  const slot = w / daysInMonth;
  const barWidth = Math.max(3, Math.min(8, slot * 0.56));
  /** The daily spend that lands exactly on budget. */
  const pace = summary.budget / daysInMonth;
  const peak = Math.max(...summary.daily, pace, 1) * 1.05;
  const tall = (amount: number) => (amount / peak) * (BASE - TOP);
  const paceY = round(BASE - tall(pace));
  const days = Array.from({ length: daysInMonth }, (_, i) => i + 1);

  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${w} ${HEIGHT}`} width={w} height={HEIGHT} role="img" aria-label={label}>
      <line
        x1={0}
        x2={w}
        y1={paceY}
        y2={paceY}
        style={{ stroke: COLORS.ink, strokeOpacity: 0.3, strokeWidth: 1, strokeDasharray: "1 4", strokeLinecap: "round" }}
      />

      {days.map((day) => {
        const center = (day - 0.5) * slot;
        if (day > today) {
          /* Days still to come are small dots on the baseline. */
          return <circle key={day} cx={round(center)} cy={round(BASE - 2)} r={1.5} style={{ fill: COLORS.ink, fillOpacity: 0.22 }} />;
        }
        const barHeight = Math.max(barWidth, tall(summary.daily[day - 1]));
        return (
          <rect
            key={day}
            className={day === selected ? "dx-bar on" : "dx-bar"}
            id={`dx-${day}`}
            x={round(center - barWidth / 2)}
            y={round(BASE - barHeight)}
            width={round(barWidth)}
            height={round(barHeight)}
            rx={round(barWidth / 2)}
          />
        );
      })}

      {[1, 10, 20, daysInMonth].map((day) => {
        const anchor = day === 1 ? "start" : day === daysInMonth ? "end" : "middle";
        const x = day === 1 ? 0 : day === daysInMonth ? w : (day - 0.5) * slot;
        return (
          <text key={day} className="dx-day" textAnchor={anchor} x={round(x)} y={HEIGHT - 4} style={{ fill: COLORS.muted }}>
            {day}
          </text>
        );
      })}
    </svg>
  );
}

const round = (n: number) => Math.round(n * 10) / 10;
