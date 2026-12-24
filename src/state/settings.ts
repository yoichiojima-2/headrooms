import type { GroupBy } from "../types";
import { isProjectId } from "../live/queries";

/* What the page remembers on this device. Nothing here leaves the browser. */

export interface Settings {
  /** The monthly budget, one per currency (the sample month is in yen, a real account may not be). */
  budgets: Record<string, number>;
  groupBy: GroupBy;
  /** Real spend was on screen last time. */
  live: boolean;
  /** The currency the billing export last reported. */
  liveCurrency: string;
  /** The Google Cloud project that holds the billing export. */
  project: string;
  /** The OAuth client ID the public site signs in with. */
  client: string;
}

const KEY = "headroom:v1";
const CURRENCY = /^[A-Z]{3}$/;
const CLIENT_ID = /^[0-9]{6,}-[0-9a-z]{8,}\.apps\.googleusercontent\.com$/;

export const isClientId = (text: string) => CLIENT_ID.test(text);
export const isBudget = (value: unknown): value is number => typeof value === "number" && value > 0 && value < 1e9;

export const defaultSettings = (): Settings => ({
  budgets: {},
  groupBy: "service",
  live: false,
  liveCurrency: "",
  project: "",
  client: "",
});

/**
 * Settings from storage, then from `later` (state Claude hands back after a
 * reload), each checked field by field so a damaged entry cannot break the page.
 */
export function loadSettings(later?: unknown): Settings {
  const settings = defaultSettings();
  let stored: unknown = null;
  try {
    stored = JSON.parse(localStorage.getItem(KEY) ?? "null");
  } catch {
    /* no storage, or not JSON: start fresh */
  }
  for (const source of [stored, later]) merge(settings, source);
  return settings;
}

export function saveSettings(settings: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(settings));
  } catch {
    /* private mode: fine */
  }
}

function merge(into: Settings, source: unknown): void {
  if (!source || typeof source !== "object") return;
  const from = source as Record<string, unknown>;

  if (from.budgets && typeof from.budgets === "object") {
    for (const [currency, budget] of Object.entries(from.budgets)) {
      if (CURRENCY.test(currency) && isBudget(budget)) into.budgets[currency] = budget;
    }
  }
  /* An earlier version kept the budget in use as `budget`, with its currency in `cur`. */
  if (isBudget(from.budget)) {
    const currency = typeof from.cur === "string" && CURRENCY.test(from.cur) ? from.cur : "JPY";
    into.budgets[currency] = from.budget;
  }

  if (from.groupBy === "service" || from.groupBy === "project") into.groupBy = from.groupBy;
  if (from.live === true) into.live = true;
  const liveCurrency = from.liveCurrency ?? from.liveCur;
  if (typeof liveCurrency === "string" && CURRENCY.test(liveCurrency)) into.liveCurrency = liveCurrency;
  if (typeof from.project === "string" && isProjectId(from.project)) into.project = from.project;
  if (typeof from.client === "string" && isClientId(from.client)) into.client = from.client;
}
