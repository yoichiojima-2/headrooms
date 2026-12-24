import type { BudgetState, Group, GroupBy, Month, Summary } from "../types";

/** The picture stays readable with five named bands and the rest folded into one. */
const MAX_BANDS = 6;

/** Turn a month's rows into what the screen shows, grouped by service or project. */
export function summarize(month: Month, groupBy: GroupBy, budget: number): Summary {
  const days = month.today;
  const daily = new Array<number>(days).fill(0);
  const byName = new Map<string, { name: string; total: number; daily: number[] }>();

  for (const row of month.rows) {
    const name = row[groupBy];
    let group = byName.get(name);
    if (!group) {
      group = { name, total: 0, daily: new Array<number>(days).fill(0) };
      byName.set(name, group);
    }
    group.total += row.cost;
    group.daily[row.day - 1] += row.cost;
    daily[row.day - 1] += row.cost;
  }

  let totals = [...byName.values()].sort((a, b) => b.total - a.total);
  if (totals.length > MAX_BANDS) {
    const rest = totals.slice(MAX_BANDS - 1);
    const folded = { name: "Everything else", total: 0, daily: new Array<number>(days).fill(0) };
    for (const group of rest) {
      folded.total += group.total;
      group.daily.forEach((cost, i) => (folded.daily[i] += cost));
    }
    totals = [...totals.slice(0, MAX_BANDS - 1), folded];
  }

  const spent = daily.reduce((sum, cost) => sum + cost, 0);
  const groups: Group[] = totals.map((group) => {
    const before = month.previous[groupBy][group.name];
    return {
      ...group,
      share: spent > 0 ? group.total / spent : 0,
      change: before > 0 ? (group.total - before) / before : null,
    };
  });

  /* Forecast: the last seven days' average, carried to the end of the month. */
  const lastWeek = daily.slice(Math.max(0, days - 7));
  const recentDaily = lastWeek.reduce((sum, cost) => sum + cost, 0) / (lastWeek.length || 1);
  const daysLeft = month.daysInMonth - days;
  const forecast = spent + recentDaily * daysLeft;

  let crossing: number | null = null;
  if (spent < budget && forecast > budget && recentDaily > 0) {
    crossing = Math.min(month.daysInMonth, days + Math.ceil((budget - spent) / recentDaily));
  }

  const state: BudgetState = spent >= budget ? "over" : forecast > budget ? "hot" : "calm";

  return {
    groups,
    daily,
    spent,
    budget,
    headroom: budget - spent,
    recentDaily,
    forecast,
    crossing,
    daysLeft,
    safeDaily: daysLeft > 0 ? Math.max(0, (budget - spent) / daysLeft) : 0,
    state,
  };
}
