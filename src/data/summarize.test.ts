import { describe, expect, it } from "vitest";
import type { Month } from "../types";
import { sampleMonth } from "./sample";
import { summarize } from "./summarize";

/** Ten days into a thirty-day month, 100 a day on one service and 50 on another. */
function steadyMonth(): Month {
  const rows = [];
  for (let day = 1; day <= 10; day++) {
    rows.push({ day, service: "Cloud Run", project: "site", cost: 100 });
    rows.push({ day, service: "BigQuery", project: "lab", cost: 50 });
  }
  return {
    sample: true,
    currency: "JPY",
    year: 2026,
    monthIndex: 10,
    daysInMonth: 30,
    today: 10,
    rows,
    previous: { service: { "Cloud Run": 800 }, project: {} },
  };
}

describe("summarize", () => {
  it("adds up spend, largest group first", () => {
    const summary = summarize(steadyMonth(), "service", 6000);
    expect(summary.spent).toBe(1500);
    expect(summary.groups.map((group) => [group.name, group.total])).toEqual([
      ["Cloud Run", 1000],
      ["BigQuery", 500],
    ]);
    expect(summary.groups[0].share).toBeCloseTo(2 / 3);
    expect(summary.daily).toHaveLength(10);
  });

  it("carries the last seven days' average to month end", () => {
    const summary = summarize(steadyMonth(), "service", 6000);
    expect(summary.recentDaily).toBe(150);
    expect(summary.forecast).toBe(1500 + 150 * 20);
    expect(summary.safeDaily).toBe((6000 - 1500) / 20);
  });

  it("says how the month is going against the budget", () => {
    expect(summarize(steadyMonth(), "service", 6000).state).toBe("calm");

    const hot = summarize(steadyMonth(), "service", 3000);
    expect(hot.state).toBe("hot");
    expect(hot.crossing).toBe(20);

    const over = summarize(steadyMonth(), "service", 1000);
    expect(over.state).toBe("over");
    expect(over.headroom).toBe(-500);
    expect(over.crossing).toBeNull();
  });

  it("compares with last month only where last month is known", () => {
    const [cloudRun, bigQuery] = summarize(steadyMonth(), "service", 6000).groups;
    expect(cloudRun.change).toBeCloseTo(0.25);
    expect(bigQuery.change).toBeNull();
  });

  it("folds everything past five groups into one", () => {
    const month = steadyMonth();
    month.rows = Array.from({ length: 8 }, (_, i) => ({ day: 1, service: `service-${i}`, project: "p", cost: 10 * (i + 1) }));
    const { groups } = summarize(month, "service", 6000);
    expect(groups).toHaveLength(6);
    expect(groups[5]).toMatchObject({ name: "Everything else", total: 10 + 20 + 30 });
  });
});

describe("sampleMonth", () => {
  it("is the same on every visit in a month", () => {
    const day = new Date(2026, 11, 24);
    expect(sampleMonth(day)).toEqual(sampleMonth(day));
  });

  it("has rows up to today and no further", () => {
    const month = sampleMonth(new Date(2026, 11, 24));
    expect(month).toMatchObject({ currency: "JPY", daysInMonth: 31, today: 24 });
    expect(Math.max(...month.rows.map((row) => row.day))).toBe(24);
    expect(summarize(month, "project", 12000).groups.map((group) => group.name)).toEqual(["agent-lab", "personal-site", "sandbox"]);
  });
});
