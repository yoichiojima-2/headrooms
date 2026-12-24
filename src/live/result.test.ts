import { describe, expect, it } from "vitest";
import { LiveError } from "./errors";
import { costQuery, tableQuery } from "./queries";
import { billingToday, buildMonth, readRows } from "./result";

const cell = (...values: unknown[]) => ({ f: values.map((v) => ({ v })) });
const FIELDS = ["part", "day", "service", "project", "currency", "cost"].map((name) => ({ name }));

describe("readRows", () => {
  it("names each cell after its column", () => {
    const rows = readRows({ jobComplete: true, schema: { fields: FIELDS }, rows: [cell("cur", "2026-12-03", "Cloud Run", "site", "JPY", "12.5")] });
    expect(rows).toEqual([{ part: "cur", day: "2026-12-03", service: "Cloud Run", project: "site", currency: "JPY", cost: "12.5" }]);
  });

  it("reads an answer that arrives as text", () => {
    expect(readRows(JSON.stringify({ jobComplete: true, schema: { fields: [{ name: "n" }] }, rows: [cell("1")] }))).toEqual([{ n: "1" }]);
  });

  it("refuses an answer that is not finished or not an answer", () => {
    expect(() => readRows({ jobComplete: false })).toThrowError(expect.objectContaining({ kind: "slow" }));
    expect(() => readRows("not json")).toThrowError(LiveError);
    expect(() => readRows(null)).toThrowError(expect.objectContaining({ kind: "unreadable" }));
  });
});

describe("buildMonth", () => {
  const noon = new Date("2026-12-24T20:00:00Z"); // midday on the 24th, US Pacific

  it("follows Google's billing clock", () => {
    expect(billingToday(new Date("2027-01-01T07:30:00Z"))).toEqual({ year: 2026, monthIndex: 11, day: 31 });
  });

  it("keeps this month's rows and last month's totals apart", () => {
    const month = buildMonth(
      [
        { part: "cur", day: "2026-12-20", service: "Cloud Run", project: "site", currency: "USD", cost: "9.5" },
        { part: "cur", day: "2026-12-22", service: "Vertex AI", project: "lab", currency: "USD", cost: "4.25" },
        { part: "prev", day: null, service: "Cloud Run", project: "site", currency: "USD", cost: "5" },
        { part: "cur", day: "not a date", service: "x", project: "y", currency: "USD", cost: "1" },
        { part: "cur", day: "2026-12-21", service: "x", project: "y", currency: "USD", cost: "not a number" },
      ],
      noon,
    );
    expect(month).toMatchObject({ sample: false, currency: "USD", daysInMonth: 31, today: 24, empty: false });
    expect(month.rows).toEqual([
      { day: 20, service: "Cloud Run", project: "site", cost: 9.5 },
      { day: 22, service: "Vertex AI", project: "lab", cost: 4.25 },
    ]);
    expect(month.previous).toEqual({ service: { "Cloud Run": 5 }, project: { site: 5 } });
  });

  it("names no currency when the export has no rows to say", () => {
    expect(buildMonth([], noon)).toMatchObject({ currency: null, empty: true, rows: [] });
  });
});

describe("queries", () => {
  const where = { projectId: "demo-proj-123", datasetId: "billing_export" };

  it("look in the project and data set they are given", () => {
    expect(tableQuery(where)).toContain("`demo-proj-123.billing_export.INFORMATION_SCHEMA.TABLES`");
    expect(costQuery(where, "gcp_billing_export_v1_ABC")).toContain("FROM `demo-proj-123.billing_export.gcp_billing_export_v1_ABC`");
  });
});

describe("an answer with rows missing", () => {
  it("is refused rather than added up", () => {
    const some = { jobComplete: true, schema: { fields: [{ name: "n" }] }, rows: [cell("1")] };
    expect(() => readRows({ ...some, pageToken: "more" })).toThrowError(expect.objectContaining({ kind: "incomplete" }));
    expect(() => readRows({ ...some, totalRows: "2" })).toThrowError(expect.objectContaining({ kind: "incomplete" }));
    expect(readRows({ ...some, totalRows: "1" })).toHaveLength(1);
  });
});
