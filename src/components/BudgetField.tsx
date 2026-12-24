import { useRef, type ReactNode } from "react";
import type { Money, MonthNames } from "../data/format";
import { useWidth } from "../hooks/useWidth";
import type { Summary } from "../types";
import { BAND_COLORS, COLORS } from "./colors";

/* The month as a soft colour field. The whole shape is the budget. Each service
 * (or project) is a band of colour rising from the bottom, as tall as its share
 * of the budget. The pale space above is what is left. */

const RADIUS = 34;
const PAD = 22;

interface BudgetFieldProps {
  names: MonthNames;
  summary: Summary;
  money: Money;
  /** Plays the bands rising into place, on first appearance. */
  rising: boolean;
}

export function BudgetField({ names, summary, money, rising }: BudgetFieldProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const width = useWidth(boxRef);
  const height = Math.round(Math.min(330, Math.max(260, width * 0.83)));

  return (
    <figure className={rising ? "field first" : "field"} id="field">
      <div className="field-svg" id="field-svg" ref={boxRef} style={{ minHeight: height }}>
        <FieldDrawing width={width} height={height} summary={summary} money={money} />
      </div>
      <figcaption className="caption" id="caption">
        <Caption names={names} summary={summary} money={money} />
      </figcaption>
    </figure>
  );
}

interface DrawingProps {
  width: number;
  height: number;
  summary: Summary;
  money: Money;
}

function FieldDrawing({ width: w, height: h, summary, money }: DrawingProps) {
  const { groups, spent, budget, forecast, headroom, daysLeft } = summary;
  const full = Math.max(budget, spent, 1);
  /** Height in the picture for an amount of money: the top edge is `full`. */
  const y = (amount: number) => h - (amount / full) * h;

  /* Band edges, bottom up: edges[i] is the bottom of band i, edges[i + 1] its top. */
  const edges = [h];
  let running = 0;
  for (const group of groups) {
    running += group.total;
    edges.push(y(running));
  }
  const surface = edges[edges.length - 1];

  const over = spent > budget;
  const budgetY = y(budget);
  const forecastY = y(forecast);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${w} ${h}`}
      width={w}
      height={h}
      role="img"
      aria-label={
        `${money.format(spent)} spent of a ${money.format(budget)} budget. ` +
        groups.map((group) => `${group.name} ${money.format(group.total)}`).join(", ") +
        "."
      }
    >
      <defs>
        <clipPath id="fx-shape">
          <rect width={w} height={h} rx={RADIUS} />
        </clipPath>
        <linearGradient id="fx-fill" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={h}>
          {gradientStops(edges, h)}
        </linearGradient>
        <filter id="fx-grain" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="4" result="n" />
          <feColorMatrix in="n" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 -0.2" />
        </filter>
      </defs>

      <g clipPath="url(#fx-shape)">
        <rect width={w} height={h} style={{ fill: COLORS.well }} />
        <g className="fx-rise">
          <rect width={w} height={h} fill="url(#fx-fill)" />
        </g>
        <rect width={w} height={h} filter="url(#fx-grain)" style={{ fill: "#fff", opacity: 0.5 }} />
      </g>

      <g className="fx-later">
        {/* Names inside the bands that are tall enough to hold one. */}
        {groups.map((group, i) => {
          const top = edges[i + 1];
          const bottom = edges[i];
          if (bottom - top < 30) return null;
          let baseline = (top + bottom) / 2 + 4.5;
          /* Keep clear of the budget line when it crosses this band. */
          if (over && Math.abs(baseline - 4.5 - budgetY) < 15) {
            baseline = budgetY + 22;
            if (baseline > bottom - 8) return null;
          }
          return (
            <g key={group.name}>
              <text className="fx-name" x={PAD} y={round(baseline)} style={{ fill: COLORS.ink }}>
                {group.name}
              </text>
              <text className="fx-name fx-num" textAnchor="end" x={w - PAD} y={round(baseline)} style={{ fill: COLORS.ink }}>
                {money.format(group.total)}
              </text>
            </g>
          );
        })}

        {/* What is left, written in the space that is left. */}
        {headroom > 0 && surface > 86 && (
          <>
            <text className="fx-cap" x={PAD} y={36} style={{ fill: COLORS.muted }}>
              Left of {money.format(budget)}
            </text>
            <text className="fx-big" x={PAD - 1} y={72} style={{ fill: COLORS.ink }}>
              {money.format(Math.max(0, headroom))}
            </text>
          </>
        )}

        {/* Over budget: mark where the budget sits inside the field. */}
        {over && (
          <>
            <line
              x1={PAD}
              x2={w - PAD}
              y1={round(budgetY)}
              y2={round(budgetY)}
              style={{ stroke: COLORS.ink, strokeWidth: 1.25, strokeDasharray: "1 5", strokeLinecap: "round" }}
            />
            <text className="fx-cap" textAnchor="end" x={w - PAD} y={round(budgetY - 9)} style={{ fill: COLORS.ink }}>
              Budget {money.format(budget)}
            </text>
          </>
        )}

        {/* The forecast for month end: a notch on the right edge, like the mark on a measuring glass. */}
        {daysLeft > 0 && !over && forecast <= full && (
          <>
            <line
              x1={w - 18}
              x2={w}
              y1={round(forecastY)}
              y2={round(forecastY)}
              style={{ stroke: COLORS.ink, strokeWidth: 1.25, strokeLinecap: "round" }}
            />
            <text
              className="fx-cap"
              textAnchor="end"
              x={w - 26}
              y={round(Math.max(24, forecastY + 4))}
              style={{ fill: COLORS.ink }}
            >
              Month end {money.format(forecast)}
            </text>
          </>
        )}
        {/* A forecast above the budget has no place on the edge, so it is written at the top. */}
        {daysLeft > 0 && !over && forecast > full && (
          <text className="fx-cap" textAnchor="end" x={w - 26} y={36} style={{ fill: COLORS.warm }}>
            Month end {money.format(forecast)}
          </text>
        )}
      </g>
    </svg>
  );
}

/** One vertical gradient for all the bands, with soft joins between neighbours. */
function gradientStops(edges: number[], h: number): ReactNode[] {
  const bandCount = edges.length - 1;
  const surface = edges[bandCount];
  const stops: ReactNode[] = [];
  const stop = (at: number, color: string, opacity?: number) => {
    const offset = Math.max(0, Math.min(1, at / h)).toFixed(4);
    stops.push(<stop key={stops.length} offset={offset} style={{ stopColor: color, stopOpacity: opacity }} />);
  };

  /* The top band fades into the empty space above it. */
  const topColor = bandCount ? bandColor(bandCount - 1) : COLORS.well;
  const haze = Math.min(14, Math.max(2, (h - surface) / 3));
  stop(surface - haze, topColor, 0);
  stop(surface + haze * 0.6, topColor, 1);

  for (let i = bandCount - 1; i >= 1; i--) {
    const upper = edges[i] - edges[i + 1];
    const lower = edges[i - 1] - edges[i];
    const soft = Math.min(9, upper / 2.4, lower / 2.4);
    stop(edges[i] - soft, bandColor(i));
    stop(edges[i] + soft, bandColor(i - 1));
  }
  stop(h, bandCount ? COLORS.deep : COLORS.well);
  return stops;
}

const bandColor = (i: number) => BAND_COLORS[i % BAND_COLORS.length];
const round = (n: number) => Math.round(n * 10) / 10;

/** The sentence under the field: where the month is heading. */
function Caption({ names, summary, money }: { names: MonthNames; summary: Summary; money: Money }) {
  const { spent, budget, headroom, forecast, daysLeft, state, crossing } = summary;

  if (daysLeft === 0) {
    return (
      <>
        {names.long} closed at <b>{money.format(spent)}</b>
        {headroom >= 0 ? `, ${money.format(headroom)} under budget.` : `, ${money.format(-headroom)} over budget.`}
      </>
    );
  }

  const days = `${daysLeft} ${daysLeft === 1 ? "day" : "days"}`;
  const gap = budget - forecast;
  return (
    <>
      At this pace {names.long} closes at <b>{money.format(forecast)}</b>
      {state === "over" ? (
        `. The budget is already used, with ${days} to go.`
      ) : gap >= 0 ? (
        `, ${money.format(gap)} under budget.`
      ) : (
        <>
          , <b className="warmword">{money.format(-gap)} over</b>. The budget runs out around {names.short} {crossing}.
        </>
      )}
    </>
  );
}
