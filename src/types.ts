/* The shapes everything else is built from. */

export type GroupBy = "service" | "project";

/** One line of cost: a day of the month, and what it was spent on. */
export interface CostRow {
  day: number;
  service: string;
  project: string;
  cost: number;
}

/** Cost up to the same day last month, by name. Used for the "up 12% on Nov" notes. */
export type PreviousTotals = Record<GroupBy, Record<string, number>>;

/**
 * A month of spend. The sample generator and the real billing export both
 * produce this, so nothing that draws needs to know which one it is showing.
 */
export interface Month {
  sample: boolean;
  currency: string;
  year: number;
  /** 0 to 11 */
  monthIndex: number;
  daysInMonth: number;
  /** The last day that can have cost, 1-based. */
  today: number;
  rows: CostRow[];
  previous: PreviousTotals;
  /** Real spend only: the export answered, but has no rows for this month yet. */
  empty?: boolean;
  /** Real spend only: when it was read. */
  loadedAt?: number;
}

/** One band of the picture: a service or a project. */
export interface Group {
  name: string;
  total: number;
  daily: number[];
  /** Share of this month's spend, 0 to 1. */
  share: number;
  /** Change against the same days last month (0.12 = up 12%), or null when unknown. */
  change: number | null;
}

export type BudgetState = "calm" | "hot" | "over";

/** Everything the screen shows, worked out from a Month and a budget. */
export interface Summary {
  groups: Group[];
  daily: number[];
  spent: number;
  budget: number;
  /** Budget minus spend. Negative when over. */
  headroom: number;
  /** Average of the last seven days. */
  recentDaily: number;
  /** Month-end spend if the last seven days' average carries on. */
  forecast: number;
  /** The day the budget runs out at this pace, or null if it does not. */
  crossing: number | null;
  daysLeft: number;
  /** What can be spent per remaining day and still land on budget. */
  safeDaily: number;
  state: BudgetState;
}
