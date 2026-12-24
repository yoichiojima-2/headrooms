import { LiveError } from "./errors";
import { readExport } from "./read";
import type { ExportLocation } from "./queries";
import type { LiveMonth } from "./result";

/* Real spend inside Claude: through the viewer's own BigQuery connector. */

const TOOL = "execute_sql_readonly";

/** True when the page runs as a Claude artifact, where connectors are available. */
export function insideClaude(): boolean {
  return typeof window.claude?.use === "function";
}

export async function loadThroughClaude(where: ExportLocation, connector: string): Promise<LiveMonth> {
  if (!insideClaude()) throw new LiveError("no_connector");
  try {
    const mcp = await window.claude!.use!("mcp");
    if (!mcp) throw new LiveError("no_connector");

    return await readExport(where, async (sql) => {
      const input = { projectId: where.projectId, query: sql };
      const result = await callWithOneRetry(() => mcp.callTool(connector, TOOL, input));
      return result?.payload;
    });
  } catch (error) {
    if (error instanceof LiveError) throw error;
    const failure = error as { code?: unknown; message?: unknown } | null;
    throw new LiveError(
      "connector",
      failure?.message ? String(failure.message) : "",
      failure?.code ? String(failure.code) : "upstream_error",
    );
  }
}

/** The platform allows a single retry for errors it marks as retryable. */
async function callWithOneRetry<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    const failure = error as { retryable?: unknown; retryAfterMs?: unknown } | null;
    if (failure?.retryable !== true) throw error;
    const pause = Math.min(8000, Number(failure.retryAfterMs) || 1200 + Math.random() * 1200);
    await new Promise((done) => setTimeout(done, pause));
    return call();
  }
}
