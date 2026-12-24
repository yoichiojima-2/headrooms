import type { CostRow, Month, PreviousTotals } from "../types";
import { LiveError } from "./errors";
import { BILLING_ZONE } from "./queries";

/* From BigQuery's answer to the same Month the sample generator makes. */

/** BigQuery's query answer, as far as this page reads it. */
export interface QueryResult {
  jobComplete?: boolean;
  schema?: { fields?: { name: string }[] };
  rows?: { f?: ({ v: unknown } | null)[] }[];
  totalRows?: string | number;
  /** Set when there are more rows than this answer holds. */
  pageToken?: string;
  jobReference?: { jobId?: string; location?: string };
}

/** One row of an answer, by column name. */
export type ResultRow = Record<string, unknown>;

/** BigQuery answers rows as { f: [ { v }, ... ] }, in the order of schema.fields. */
export function readRows(payload: unknown): ResultRow[] {
  let result = payload;
  if (typeof result === "string") {
    try {
      result = JSON.parse(result);
    } catch {
      result = null;
    }
  }
  if (!result || typeof result !== "object") throw new LiveError("unreadable");

  const { jobComplete, schema, rows, totalRows, pageToken } = result as QueryResult;
  if (jobComplete === false) throw new LiveError("slow");
  /* Part of a month would add up to a wrong total that looks right. Refuse it instead. */
  if (pageToken || Number(totalRows) > (rows?.length ?? 0)) throw new LiveError("incomplete");

  const names = schema?.fields?.map((field) => field.name) ?? [];
  return (rows ?? []).map((row) => {
    const record: ResultRow = {};
    (row.f ?? []).forEach((cell, i) => {
      record[names[i] ?? String(i)] = cell ? cell.v : null;
    });
    return record;
  });
}

/** Today on the billing clock. */
export function billingToday(now: Date = new Date()): { year: number; monthIndex: number; day: number } {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: BILLING_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const value = (type: string) => Number(parts.find((part) => part.type === type)?.value);
  return { year: value("year"), monthIndex: value("month") - 1, day: value("day") };
}

/**
 * A month read from the export. `currency` is null when the export has no rows
 * to say which it is; the page then keeps the currency it already knows.
 */
export type LiveMonth = Omit<Month, "currency"> & { currency: string | null };

export function buildMonth(records: ResultRow[], now: Date = new Date()): LiveMonth {
  const today = billingToday(now);
  const daysInMonth = new Date(today.year, today.monthIndex + 1, 0).getDate();
  const rows: CostRow[] = [];
  const previous: PreviousTotals = { service: {}, project: {} };
  let currency: string | null = null;
  let lastDay = 0;

  for (const record of records) {
    const cost = Number(record.cost);
    if (!Number.isFinite(cost)) continue;
    const service = String(record.service ?? "Unnamed service");
    const project = String(record.project ?? "No project");
    if (record.currency && !currency) currency = String(record.currency);

    if (record.part === "cur") {
      const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(record.day ?? ""));
      if (!date) continue;
      const day = Number(date[3]);
      if (day < 1 || day > daysInMonth) continue;
      lastDay = Math.max(lastDay, day);
      rows.push({ day, service, project, cost });
    } else if (record.part === "prev") {
      previous.service[service] = (previous.service[service] ?? 0) + cost;
      previous.project[project] = (previous.project[project] ?? 0) + cost;
    }
  }

  return {
    sample: false,
    currency: currency && /^[A-Z]{3}$/.test(currency) ? currency : null,
    year: today.year,
    monthIndex: today.monthIndex,
    daysInMonth,
    today: Math.max(today.day, lastDay),
    rows,
    previous,
    empty: rows.length === 0,
    loadedAt: Date.now(),
  };
}
