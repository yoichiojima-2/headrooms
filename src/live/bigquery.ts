import { LiveError } from "./errors";
import { readExport } from "./read";
import type { ExportLocation } from "./queries";
import type { LiveMonth, QueryResult } from "./result";

/* Real spend on the public site: BigQuery's own API, as the Google account that signed in. */

const API = "https://bigquery.googleapis.com/bigquery/v2/projects/";
const PAGE_SIZE = 5000;
const MAX_PAGES = 20;

export async function loadWithToken(where: ExportLocation, token: string): Promise<LiveMonth> {
  if (!token) throw new LiveError("signed_out");
  try {
    return await readExport(where, (sql) => query(where.projectId, token, sql));
  } catch (error) {
    if (error instanceof LiveError) throw error;
    throw new LiveError("rejected", error instanceof Error ? error.message : "");
  }
}

/**
 * One query, with any further pages of rows gathered into the first answer.
 * If rows are still left after MAX_PAGES, the answer keeps its pageToken, and
 * readRows refuses it as incomplete.
 */
async function query(projectId: string, token: string, sql: string): Promise<QueryResult> {
  const first = await call(projectId, token, "POST", "/queries", {
    query: sql,
    useLegacySql: false,
    timeoutMs: 30000,
    maxResults: PAGE_SIZE,
  });
  if (first.jobComplete === false) throw new LiveError("slow");

  const job = first.jobReference;
  let page = first;
  for (let n = 0; page.pageToken && job?.jobId && n < MAX_PAGES; n++) {
    const params = new URLSearchParams({ maxResults: String(PAGE_SIZE), pageToken: page.pageToken });
    if (job.location) params.set("location", job.location);
    page = await call(projectId, token, "GET", `/queries/${encodeURIComponent(job.jobId)}?${params}`);
    first.rows = [...(first.rows ?? []), ...(page.rows ?? [])];
  }
  first.pageToken = page.pageToken;
  return first;
}

async function call(
  projectId: string,
  token: string,
  method: "GET" | "POST",
  path: string,
  body?: unknown,
): Promise<QueryResult> {
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (body) headers["Content-Type"] = "application/json";

  let response: Response;
  try {
    response = await fetch(API + encodeURIComponent(projectId) + path, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new LiveError("network");
  }

  const json: unknown = await response.json().catch(() => null);
  if (response.ok && json) return json as QueryResult;
  throw apiError(response.status, json);
}

/** What BigQuery's API says when it refuses, as one of this page's kinds. */
function apiError(status: number, body: unknown): LiveError {
  const error = (body as { error?: { message?: unknown; errors?: { reason?: unknown }[] } } | null)?.error;
  const text = String(error?.message ?? "");
  const reason = String(error?.errors?.[0]?.reason ?? "");

  if (status === 401) return new LiveError("signed_out", text);
  if (status === 404 || reason === "notFound") return new LiveError("not_found", text);
  if (status === 403) {
    if (/insufficient authentication scopes/i.test(text)) return new LiveError("scope", text);
    if (reason === "accessNotConfigured" || /has not been used in project|is disabled/i.test(text)) {
      return new LiveError("api_off", text);
    }
    if (reason === "billingNotEnabled") return new LiveError("no_billing", text);
    return new LiveError("denied", text);
  }
  if (status === 429 || status >= 500) return new LiveError("busy", text);
  return new LiveError("rejected", text);
}
