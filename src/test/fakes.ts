import { vi } from "vitest";
import { config } from "../config";

/* Stand-ins for the three things the page talks to: Google sign-in, BigQuery's
 * API, and Claude's connector. All data here is made up. */

export const PROJECT = "demo-proj-123";
export const CLIENT = "123456789012-abcdefghijklmnop0123456789abcdef.apps.googleusercontent.com";

const cell = (...values: unknown[]) => ({ f: values.map((v) => ({ v })) });
const COST_FIELDS = ["part", "day", "service", "project", "currency", "cost"].map((name) => ({ name }));

/** BigQuery's answer to "which table is the export". */
export const tableAnswer = () => ({
  jobComplete: true,
  schema: { fields: [{ name: "table_name" }] },
  rows: [cell("gcp_billing_export_v1_0AAAAA_BBBBBB_CCCCCC")],
  jobReference: { jobId: "job-1", location: "US" },
});

/** BigQuery's answer to the cost query: 13.75 spent this month, in the given currency. */
export const costAnswer = (currency: string, extra: object = {}) => ({
  jobComplete: true,
  totalRows: "3",
  schema: { fields: COST_FIELDS },
  rows: [
    cell("cur", "2026-12-20", "Cloud Run", "demo-a", currency, "9.5"),
    cell("cur", "2026-12-22", "Vertex AI", "demo-b", currency, "4.25"),
    cell("prev", null, "Cloud Run", "demo-a", currency, "5"),
  ],
  jobReference: { jobId: "job-2", location: "US" },
  ...extra,
});

export const emptyCostAnswer = () => ({ jobComplete: true, schema: { fields: COST_FIELDS }, totalRows: "0" });
export const oneMoreRow = (currency: string) => ({ jobComplete: true, totalRows: "4", rows: [cell("cur", "2026-12-23", "BigQuery", "demo-c", currency, "300")] });

export const isTableQuery = (sql: string) => sql.includes("INFORMATION_SCHEMA");

/* ---------- Google sign-in ---------- */

export interface SignInAnswer {
  /** Google's window failed: "popup_closed", "popup_failed_to_open", ... */
  windowError?: string;
  /** Google answered with an error, such as "access_denied". */
  error?: string;
  /** The scopes the viewer left ticked. Defaults to the one the page asks for. */
  scope?: string;
  /** The window is left open: no answer at all. */
  silent?: boolean;
}

/** Puts a fake Google Identity Services on the page. `answer` decides how each attempt ends. */
export function fakeGoogle(answer: (attempt: number) => SignInAnswer = () => ({})) {
  const seen = { attempts: 0, clients: [] as { client_id: string; scope: string }[], revoked: [] as string[] };
  window.google = {
    accounts: {
      oauth2: {
        initTokenClient(setup: Parameters<typeof google.accounts.oauth2.initTokenClient>[0]) {
          seen.clients.push({ client_id: setup.client_id, scope: setup.scope });
          return {
            requestAccessToken() {
              const attempt = ++seen.attempts;
              const result = answer(attempt);
              setTimeout(() => {
                if (result.silent) return;
                if (result.windowError) setup.error_callback?.({ type: result.windowError });
                else if (result.error) setup.callback({ error: result.error });
                else setup.callback({ access_token: `token-${attempt}`, expires_in: 3599, scope: result.scope ?? `openid ${config.scope}` });
              }, 5);
            },
          };
        },
        revoke(token: string, done?: () => void) {
          seen.revoked.push(token);
          done?.();
        },
      },
    },
  } as unknown as typeof google;
  return seen;
}

/**
 * Google's library is not on the page yet. When the page adds its script tag,
 * the library arrives a moment later (or fails to, with `blocked`).
 */
export function googleArrivesLater(options: { blocked?: boolean } = {}) {
  const scripts: string[] = [];
  const append = document.head.appendChild.bind(document.head);
  vi.spyOn(document.head, "appendChild").mockImplementation(<T extends Node>(node: T): T => {
    if (!(node instanceof HTMLScriptElement)) return append(node);
    scripts.push(node.src);
    setTimeout(() => {
      if (options.blocked) node.onerror?.(new Event("error"));
      else {
        fakeGoogle();
        node.onload?.(new Event("load"));
      }
    }, 20);
    return node;
  });
  return scripts;
}

/* ---------- BigQuery's API ---------- */

export interface ApiCall {
  method: string;
  path: string;
  token: string;
  body: { query: string; useLegacySql: boolean } | null;
}
type ApiReply = { status: number; body: unknown } | "network down";

export const ok = (body: unknown): ApiReply => ({ status: 200, body });
export const refusal = (status: number, message: string, reason: string): ApiReply => ({
  status,
  body: { error: { code: status, message, errors: [{ reason }] } },
});

/** Answers the two queries the way a working export would. */
export const workingExport = (currency: string) => (call: ApiCall) =>
  ok(isTableQuery(call.body?.query ?? "") ? tableAnswer() : costAnswer(currency));

/** Replaces fetch. `reply` decides what BigQuery says to each call. */
export function fakeBigQuery(reply: (call: ApiCall, n: number) => ApiReply | Promise<ApiReply>) {
  const calls: ApiCall[] = [];
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    const call: ApiCall = {
      method: init.method ?? "GET",
      path: url.replace("https://bigquery.googleapis.com/bigquery/v2", ""),
      token: (init.headers as Record<string, string>).Authorization,
      body: init.body ? JSON.parse(String(init.body)) : null,
    };
    calls.push(call);
    const answer = await reply(call, calls.length);
    if (answer === "network down") throw new TypeError("Failed to fetch");
    return { ok: answer.status >= 200 && answer.status < 300, status: answer.status, json: async () => answer.body };
  });
  return calls;
}

/* ---------- Claude ---------- */

type ToolInput = { projectId: string; query: string };

/** Makes the page believe it runs inside Claude. `tool` answers the connector's calls. */
export function fakeClaude(tool: (input: ToolInput, n: number) => unknown, options: { connector?: boolean } = {}) {
  const calls: ToolInput[] = [];
  window.claude = {
    use: async () =>
      options.connector === false
        ? null
        : {
            callTool: async (_server: string, _tool: string, input: unknown) => {
              calls.push(input as ToolInput);
              return tool(input as ToolInput, calls.length) as { payload?: unknown };
            },
          },
  };
  return calls;
}

export const connectorError = (code: string, extra: object = {}) => Object.assign(new Error(code), { code }, extra);

/* ---------- what the device remembers ---------- */

export const STORAGE_KEY = "headroom:v1";
export const remember = (settings: object) => localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
export const remembered = () => JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null");
