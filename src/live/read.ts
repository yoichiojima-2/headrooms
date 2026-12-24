import { LiveError } from "./errors";
import { costQuery, isExportTable, isValidLocation, tableQuery, type ExportLocation } from "./queries";
import { buildMonth, readRows, type LiveMonth } from "./result";

/** Runs one query and answers with BigQuery's result. There is one per way in. */
export type Ask = (sql: string) => Promise<unknown>;

/**
 * Reads the billing export: find its table, then read the costs.
 * The same two steps whichever way the queries travel.
 */
export async function readExport(where: ExportLocation, ask: Ask): Promise<LiveMonth> {
  if (!isValidLocation(where)) throw new LiveError("not_set_up");

  let tables;
  try {
    tables = readRows(await ask(tableQuery(where)));
  } catch (error) {
    /* The first query is where a missing data set shows up. */
    if (isNotFound(error)) throw new LiveError("no_dataset", messageOf(error));
    throw error;
  }

  const table = String(tables[0]?.table_name ?? "");
  if (!table) throw new LiveError("no_table");
  if (!isExportTable(table)) throw new LiveError("unreadable");

  try {
    return buildMonth(readRows(await ask(costQuery(where, table))));
  } catch (error) {
    if (error instanceof LiveError && error.kind === "not_found") throw new LiveError("no_table", error.message);
    throw error;
  }
}

function isNotFound(error: unknown): boolean {
  if (error instanceof LiveError) return error.kind === "not_found";
  /* Claude's connector reports a failed query as a tool error. */
  return (error as { code?: unknown } | null)?.code === "tool_error";
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "";
}
