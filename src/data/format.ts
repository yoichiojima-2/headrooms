import type { Month } from "../types";

/** How to write amounts in one currency. */
export interface Money {
  symbol: string;
  /** How many decimal places the currency has (0 for yen, 2 for dollars). */
  decimals: number;
  /** A bare number: "1,234", or "12.50" for small amounts in a currency with cents. */
  number(amount: number): string;
  /** A number with its symbol: "¥1,234". */
  format(amount: number): string;
}

export function moneyFor(currency: string): Money {
  let symbol = "\u00a5";
  let decimals = 0;
  try {
    const formatter = new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol" });
    for (const part of formatter.formatToParts(0)) {
      if (part.type === "currency") symbol = part.value;
    }
    decimals = formatter.resolvedOptions().maximumFractionDigits || 0;
  } catch {
    /* an unknown currency code: keep the defaults */
  }

  /* Currencies with cents show them while the amount is small. */
  const number = (amount: number) => {
    const places = decimals > 0 && Math.abs(amount) < 1000 ? 2 : 0;
    return Number(amount).toLocaleString("en-US", { minimumFractionDigits: places, maximumFractionDigits: places });
  };
  return { symbol, decimals, number, format: (amount) => symbol + number(amount) };
}

/** The month's names as the page writes them. */
export interface MonthNames {
  /** "December" */
  long: string;
  /** "Dec" */
  short: string;
  /** Last month: "Nov" */
  previousShort: string;
}

export function monthNames(month: Month): MonthNames {
  const name = (offset: number, style: "long" | "short") =>
    new Date(month.year, month.monthIndex + offset, 1).toLocaleDateString("en-US", { month: style });
  return { long: name(0, "long"), short: name(0, "short"), previousShort: name(-1, "short") };
}
