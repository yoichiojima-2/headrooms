import type { Month } from "../types";
import { SAMPLE_BUDGET } from "../config";
import { summarize } from "../data/summarize";
import { moneyFor } from "../data/format";

/** A round figure at or above `amount`: 1, 1.5, 2, 2.5 ... times a power of ten. */
function roundUp(amount: number, smallCurrency: boolean): number {
  if (!(amount > 0)) return smallCurrency ? 20 : 2000;
  const magnitude = 10 ** Math.floor(Math.log10(amount) + 1e-9);
  return Math.ceil(amount / (magnitude / 2) - 1e-9) * (magnitude / 2);
}

/**
 * The budget to start from when none has been set for the month's currency:
 * the usual one for the sample month, otherwise a quarter above the forecast.
 */
export function startingBudget(month: Month): number {
  if (month.sample) return SAMPLE_BUDGET;
  const forecast = summarize(month, "service", 1).forecast;
  return roundUp(forecast * 1.25, moneyFor(month.currency).decimals > 0);
}

export interface SliderRange {
  min: number;
  max: number;
  step: number;
}

/** A slider range that suits the size of the account: forty steps up to a round maximum. */
export function sliderRange(month: Month, budget: number): SliderRange {
  const spent = month.rows.reduce((sum, row) => sum + row.cost, 0);
  const floor = moneyFor(month.currency).decimals > 0 ? 20 : 2000;
  const top = Math.max(budget * 1.5, spent * 2.5, floor);
  const magnitude = 10 ** Math.floor(Math.log10(top) + 1e-9);
  const max = Math.ceil(top / magnitude - 1e-9) * magnitude;
  const step = max / 40;
  return { min: step, max, step };
}
