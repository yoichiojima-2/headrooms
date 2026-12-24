import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";
import { config } from "./config";
import { resetSignIn } from "./live/google";
import {
  CLIENT,
  PROJECT,
  connectorError,
  costAnswer,
  emptyCostAnswer,
  fakeBigQuery,
  fakeClaude,
  fakeGoogle,
  googleArrivesLater,
  isTableQuery,
  ok,
  oneMoreRow,
  refusal,
  remember,
  remembered,
  tableAnswer,
  workingExport,
} from "./test/fakes";

afterEach(() => {
  cleanup();
  resetSignIn();
  localStorage.clear();
  Reflect.deleteProperty(window, "google");
  Reflect.deleteProperty(window, "claude");
  vi.unstubAllGlobals();
});

/* What the page shows, by the ids the stylesheet also uses. */
const text = (id: string) => document.getElementById(id)!.textContent!.replace(/\s+/g, " ").trim();
const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const liveButton = () => element<HTMLButtonElement>("live-btn");
const message = () => text("live-msg");
const budget = () => Number(element<HTMLInputElement>("budget-num").value);
const type = (id: string, value: string) => fireEvent.change(element(id), { target: { value } });
const press = () => fireEvent.click(liveButton());
const live = () => waitFor(() => expect(text("source-tag")).toBe("Live"));

describe("the sample month", () => {
  it("opens on made-up numbers, with a budget and a breakdown", async () => {
    render(<App />);
    expect(text("source-tag")).toBe("Sample data");
    expect(text("budget-btn")).toBe("¥12,000");
    await waitFor(() => expect(text("figure")).toMatch(/^¥[\d,]+$/));
    expect(screen.getByRole("img", { name: /spent of a ¥12,000 budget/ })).toBeTruthy();
    expect(document.querySelectorAll("#rows .row")).toHaveLength(6);
    expect(text("readout")).toMatch(/^Today · ¥/);
  });

  it("breaks down by project as well as by service", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Projects" }));
    expect([...document.querySelectorAll("#rows .name")].map((name) => name.textContent)).toEqual(["agent-lab", "personal-site", "sandbox"]);
    expect(screen.getByRole("button", { name: "Projects" }).getAttribute("aria-pressed")).toBe("true");
    expect(remembered().groupBy).toBe("project");
  });

  it("takes a new budget from the slider or the typed field, and remembers it", () => {
    render(<App />);
    expect(element("budget-panel").hidden).toBe(true);
    fireEvent.click(element("budget-btn"));
    expect(element("budget-panel").hidden).toBe(false);

    fireEvent.change(element("budget"), { target: { value: "8000" } });
    expect(text("budget-btn")).toBe("¥8,000");
    expect(budget()).toBe(8000);

    type("budget-num", "100");
    fireEvent.blur(element("budget-num"));
    expect(text("budget-btn")).toBe("¥100");
    expect(text("state")).toBe("Over budget");
    expect(remembered().budgets.JPY).toBe(100);

    type("budget-num", "-5");
    fireEvent.blur(element("budget-num"));
    expect(budget()).toBe(100);
  });

  it("reads one day when the bars are pressed", () => {
    render(<App />);
    fireEvent.pointerDown(element("days-svg"), { clientX: 1 });
    expect(text("readout")).toMatch(/^[A-Z][a-z]{2} 1 · ¥/);
    expect(document.querySelector(".dx-bar.on")!.id).toBe("dx-1");
  });
});

describe("the public site: Google sign-in", () => {
  it("asks for the two IDs once, signs in, and shows real spend", async () => {
    const google = fakeGoogle();
    const calls = fakeBigQuery(workingExport("USD"));
    render(<App />);

    expect(liveButton().textContent).toBe("Sign in to Google Cloud");
    expect(element("project-row").hidden).toBe(true);
    expect(element("client-row").hidden).toBe(true);
    expect(text("foot-source")).toMatch(/^These numbers are made up\. Sign in to see your own spend/);

    press();
    expect(element("project-row").hidden).toBe(false);
    expect(element("client-row").hidden).toBe(false);
    expect(message()).toMatch(/^Enter the project that holds your billing export and the client ID/);
    expect(element<HTMLAnchorElement>("setup-link").href).toBe(config.setupUrl);

    type("project-id", "My Project");
    press();
    expect(message()).toMatch(/doesn't look like a project ID/);

    type("project-id", PROJECT);
    type("client-id", "not a client");
    press();
    expect(message()).toMatch(/doesn't look like an OAuth client ID/);
    expect(google.attempts).toBe(0);

    type("client-id", CLIENT);
    press();
    /* Google's window has to open inside the press itself, or browsers block it. */
    expect(google.attempts).toBe(1);
    expect(message()).toBe("Finish signing in in the Google window.");

    await live();
    expect(text("figure")).toBe("$13.75");
    expect(liveButton().textContent).toBe("Refresh");
    expect(element("signout-btn").hidden).toBe(false);
    expect(element("project-row").hidden).toBe(true);
    expect(message()).toBe("");
    expect(text("foot-source")).toMatch(/^Read from your billing export at /);

    expect(google.clients).toEqual([{ client_id: CLIENT, scope: config.scope }]);
    expect(calls.map((call) => `${call.method} ${call.path} ${call.token}`)).toEqual([
      `POST /projects/${PROJECT}/queries Bearer token-1`,
      `POST /projects/${PROJECT}/queries Bearer token-1`,
    ]);
    expect(calls[0].body!.useLegacySql).toBe(false);

    /* The IDs are remembered on the device. The token never is. */
    expect(remembered()).toMatchObject({ project: PROJECT, client: CLIENT, live: true, liveCurrency: "USD" });
    expect(localStorage.getItem("headroom:v1")).not.toContain("token-");
  });

  it("refreshes with the same token, signs out, and signs in again", async () => {
    const google = fakeGoogle();
    const calls = fakeBigQuery(workingExport("USD"));
    remember({ project: PROJECT, client: CLIENT });
    render(<App />);

    press();
    await live();
    const dollarBudget = budget();
    expect(dollarBudget).not.toBe(12000);

    press();
    await waitFor(() => expect(calls).toHaveLength(4));
    expect(google.attempts).toBe(1);

    fireEvent.click(element("signout-btn"));
    expect(text("source-tag")).toBe("Sample data");
    expect(message()).toBe("Signed out. Back on sample data.");
    expect(google.revoked).toEqual(["token-1"]);
    expect(budget()).toBe(12000);
    expect(liveButton().textContent).toBe("Sign in to Google Cloud");

    press();
    await live();
    expect(google.attempts).toBe(2);
    expect(budget()).toBe(dollarBudget);
  });

  it.each([
    ["the window is closed", { windowError: "popup_closed" }, /^The Google window closed before sign-in finished/],
    ["the browser blocks the window", { windowError: "popup_failed_to_open" }, /^The browser blocked Google's sign-in window/],
    ["something else goes wrong", { windowError: "unknown" }, /^Google didn't complete the sign-in/],
    ["the viewer says no", { error: "access_denied" }, /^Sign-in was cancelled/],
    ["the permission is left unticked", { scope: "openid email" }, /wasn't ticked/],
  ])("says so when %s", async (_name, answer, expected) => {
    fakeGoogle(() => answer);
    const calls = fakeBigQuery(workingExport("JPY"));
    remember({ project: PROJECT, client: CLIENT });
    render(<App />);

    press();
    await waitFor(() => expect(message()).toMatch(expected));
    expect(text("source-tag")).toBe("Sample data");
    expect(calls).toHaveLength(0);
    expect(liveButton().disabled).toBe(false);
  });

  it("can be pressed again when Google's window was left without an answer", async () => {
    fakeGoogle((attempt) => (attempt === 1 ? { silent: true } : {}));
    fakeBigQuery(workingExport("JPY"));
    remember({ project: PROJECT, client: CLIENT });
    render(<App />);

    press();
    expect(liveButton().disabled).toBe(false);
    press();
    await live();
    expect(text("figure")).toBe("¥14");
  });

  it("loads Google's library on the first press if it is not there yet", async () => {
    const scripts = googleArrivesLater();
    fakeBigQuery(workingExport("JPY"));
    remember({ project: PROJECT, client: CLIENT });
    render(<App />);

    press();
    await live();
    expect(scripts).toEqual(["https://accounts.google.com/gsi/client"]);
  });

  it("says so when Google's library cannot load", async () => {
    googleArrivesLater({ blocked: true });
    remember({ project: PROJECT, client: CLIENT });
    render(<App />);

    press();
    await waitFor(() => expect(message()).toMatch(/^Google's sign-in couldn't load/));
  });

  it("on a return visit, offers to sign in again and keeps each currency's budget", async () => {
    const scripts = googleArrivesLater();
    fakeBigQuery(workingExport("USD"));
    remember({ budgets: { JPY: 9000, USD: 40 }, live: true, liveCurrency: "USD", project: PROJECT, client: CLIENT, groupBy: "project" });
    render(<App />);

    await waitFor(() => expect(message()).toBe("Showing sample data. Sign in to load your spend again."), { timeout: 3000 });
    expect(budget()).toBe(9000);
    expect(element<HTMLInputElement>("project-id").value).toBe(PROJECT);
    expect(element<HTMLInputElement>("client-id").value).toBe(CLIENT);
    expect(scripts).toHaveLength(1); // fetched ahead of the press

    press();
    await live();
    expect(budget()).toBe(40);
    expect(remembered().budgets).toEqual({ JPY: 9000, USD: 40 });
  });
});

describe("the public site: what BigQuery can answer", () => {
  it.each([
    ["the token is refused", () => refusal(401, "Request had invalid authentication credentials.", "authError"), /^Google has signed this page out/],
    ["the permission is missing", () => refusal(403, "Request had insufficient authentication scopes.", "insufficientPermissions"), /didn't give this page permission/],
    ["the account may not read it", () => refusal(403, "Access Denied: User does not have bigquery.jobs.create permission", "accessDenied"), /isn't allowed to read the billing export/],
    ["the API is off", () => refusal(403, "BigQuery API has not been used in project 123 before or it is disabled.", "accessNotConfigured"), /^The BigQuery API is switched off/],
    ["the data set is missing", () => refusal(404, "Not found: Dataset demo:billing_export", "notFound"), /couldn't find the billing export data set/],
    ["BigQuery is down", () => refusal(503, "backend error", "backendError"), /^BigQuery is busy/],
    ["the request is malformed", () => refusal(400, "Syntax error", "invalidQuery"), /^BigQuery didn't accept the request/],
    ["the network is down", () => "network down" as const, /^Google couldn't be reached/],
    ["the export has no table yet", () => ok({ jobComplete: true, schema: { fields: [{ name: "table_name" }] } }), /hasn't written its table yet/],
    ["the query is still running", () => ok({ jobComplete: false }), /^BigQuery is still working on it/],
  ])("says so when %s", async (_name, reply, expected) => {
    fakeGoogle();
    fakeBigQuery(reply);
    remember({ project: PROJECT, client: CLIENT });
    render(<App />);

    press();
    await waitFor(() => expect(message()).toMatch(expected));
    expect(text("source-tag")).toBe("Sample data");
    expect(liveButton().disabled).toBe(false);
  });

  it("asks Google again after a token is refused", async () => {
    const google = fakeGoogle();
    const calls = fakeBigQuery((call, n) => (n === 1 ? refusal(401, "expired", "authError") : workingExport("JPY")(call)));
    remember({ project: PROJECT, client: CLIENT });
    render(<App />);

    press();
    await waitFor(() => expect(message()).toMatch(/signed this page out/));
    press();
    await live();
    expect(google.attempts).toBe(2);
    expect(new Set(calls.map((call) => call.token))).toEqual(new Set(["Bearer token-1", "Bearer token-2"]));
  });

  it("gathers further pages of rows", async () => {
    fakeGoogle();
    const calls = fakeBigQuery((call) => {
      if (call.method === "GET") return ok(oneMoreRow("JPY"));
      return ok(isTableQuery(call.body!.query) ? tableAnswer() : costAnswer("JPY", { totalRows: "4", pageToken: "next+page/1" }));
    });
    remember({ project: PROJECT, client: CLIENT });
    render(<App />);

    press();
    await live();
    expect(text("figure")).toBe("¥314");
    expect(calls[2].path).toBe(`/projects/${PROJECT}/queries/job-2?maxResults=5000&pageToken=next%2Bpage%2F1&location=US`);
  });

  /* From a review note on the repository: part of a month must never be shown as the whole. */
  it("refuses an answer it could not read to the end", async () => {
    fakeGoogle();
    const calls = fakeBigQuery((call) => {
      if (call.method === "GET") return ok({ ...oneMoreRow("JPY"), pageToken: "and-more" });
      return ok(isTableQuery(call.body!.query) ? tableAnswer() : costAnswer("JPY", { pageToken: "more" }));
    });
    remember({ project: PROJECT, client: CLIENT });
    render(<App />);

    press();
    await waitFor(() => expect(message()).toMatch(/more rows than this page could read/));
    expect(text("source-tag")).toBe("Sample data");
    expect(calls).toHaveLength(2 + 20); // it stops asking after twenty further pages
  });

  /* From a review note on the repository: an answer still on its way at sign-out must not come back. */
  it("stays signed out when an answer arrives after Sign out", async () => {
    fakeGoogle();
    let answerLate: () => void = () => {};
    const calls = fakeBigQuery((call, n) => {
      if (n <= 2) return workingExport("USD")(call);
      return new Promise((resolve) => (answerLate = () => resolve(workingExport("USD")(call))));
    });
    remember({ project: PROJECT, client: CLIENT });
    render(<App />);

    press();
    await live();
    press(); // Refresh: its first query stays unanswered
    await waitFor(() => expect(calls).toHaveLength(3));
    fireEvent.click(element("signout-btn"));
    expect(text("source-tag")).toBe("Sample data");

    answerLate();
    await new Promise((done) => setTimeout(done, 50));
    expect(text("source-tag")).toBe("Sample data");
    expect(message()).toBe("Signed out. Back on sample data.");
    expect(remembered().live).toBe(false);
    expect(liveButton().disabled).toBe(false);
  });

  it("shows an export that has no costs yet", async () => {
    fakeGoogle();
    fakeBigQuery((call) => ok(isTableQuery(call.body!.query) ? tableAnswer() : emptyCostAnswer()));
    remember({ project: PROJECT, client: CLIENT });
    render(<App />);

    press();
    await live();
    expect(message()).toBe("Connected. The export has no costs for this month yet.");
  });
});

describe("inside Claude: the BigQuery connector", () => {
  const working = (currency: string) => (input: { query: string }) => ({
    payload: isTableQuery(input.query) ? tableAnswer() : costAnswer(currency),
  });

  it("asks for the project once, then reads through the connector", async () => {
    const calls = fakeClaude(working("JPY"));
    vi.stubGlobal("fetch", () => {
      throw new Error("the page must not call BigQuery directly inside Claude");
    });
    const append = vi.spyOn(document.head, "appendChild");
    render(<App />);

    expect(liveButton().textContent).toBe("Load real spend");
    press();
    expect(message()).toBe("Enter the ID of the project that holds your billing export, then press the button again.");
    expect(element("project-row").hidden).toBe(false);
    expect(element("client-row").hidden).toBe(true);

    type("project-id", PROJECT);
    press();
    await live();
    expect(text("figure")).toBe("¥14");
    expect(budget()).toBe(12000);
    expect(element("signout-btn").hidden).toBe(true);
    expect(new Set(calls.map((call) => call.projectId))).toEqual(new Set([PROJECT]));
    /* Google's sign-in library is never loaded here. */
    expect(append).not.toHaveBeenCalled();
  });

  it("picks a starting budget for a currency it has not seen", async () => {
    fakeClaude(working("USD"));
    remember({ project: PROJECT });
    render(<App />);

    press();
    await live();
    expect(text("figure")).toBe("$13.75");
    expect(budget()).not.toBe(12000);
    expect(remembered().budgets).toMatchObject({ JPY: 12000, USD: budget() });
  });

  const fails = (code: string) => (): unknown => {
    throw connectorError(code);
  };
  const noTable = () => ({ payload: { jobComplete: true, schema: { fields: [{ name: "table_name" }] } } });
  const failures: [string, { connector?: boolean }, () => unknown, RegExp][] = [
    ["there is no connector", { connector: false }, () => null, /^Real spend can't load in this view/],
    ["the data set is missing", {}, fails("tool_error"), /couldn't find the billing export data set/],
    ["the export has no table yet", {}, noTable, /hasn't written its table yet/],
    ["the connection has signed out", {}, fails("needs_reauth"), /^The BigQuery connection has signed out/],
    ["BigQuery is not connected", {}, fails("server_not_connected"), /isn't connected for this account/],
  ];
  it.each(failures)("says so when %s", async (_name, options, tool, expected) => {
    fakeClaude(tool, options);
    remember({ project: PROJECT });
    render(<App />);

    press();
    await waitFor(() => expect(message()).toMatch(expected));
    expect(text("source-tag")).toBe("Sample data");
  });

  it("tries once more when the platform says an error can be retried", async () => {
    const calls = fakeClaude((input, n) => {
      if (n === 1) throw connectorError("server_unavailable", { retryable: true, retryAfterMs: 10 });
      return working("JPY")(input);
    });
    remember({ project: PROJECT });
    render(<App />);

    press();
    await live();
    expect(calls).toHaveLength(3);
  });

  it("on a return visit, loads real spend without a press", async () => {
    fakeClaude(working("JPY"));
    remember({ project: PROJECT, live: true });
    render(<App />);
    await live();
    expect(liveButton().textContent).toBe("Refresh");
  });

  it("waits for a Claude runtime that arrives after the page", async () => {
    remember({ project: PROJECT, live: true, client: CLIENT });
    const append = vi.spyOn(document.head, "appendChild");
    render(<App />);
    expect(liveButton().textContent).toBe("Sign in to Google Cloud");

    setTimeout(() => fakeClaude(working("JPY")), 300);
    await waitFor(live, { timeout: 3000 });
    expect(liveButton().textContent).toBe("Refresh");
    expect(element("client-row").hidden).toBe(true);
    expect(append).not.toHaveBeenCalled();
  });
});

describe("a saved budget", () => {
  /* From a review note on the repository: an export that answers with no rows
     names no currency, and must not replace the budget with a guess. */
  it("survives an export that answers with no rows", async () => {
    let rows: "none" | "some" = "none";
    fakeClaude((input) => ({
      payload: isTableQuery(input.query) ? tableAnswer() : rows === "none" ? emptyCostAnswer() : costAnswer("JPY"),
    }));
    remember({ budget: 25000, cur: "JPY", project: PROJECT });
    render(<App />);

    press();
    await live();
    expect(text("figure")).toBe("¥0");
    expect(text("budget-btn")).toBe("¥25,000");

    rows = "some";
    press();
    await waitFor(() => expect(text("figure")).toBe("¥14"));
    expect(text("budget-btn")).toBe("¥25,000");
    expect(remembered().budgets).toEqual({ JPY: 25000 });
  });

  it("is read from what an earlier version of the page saved", () => {
    remember({ budget: 40, cur: "USD", budgets: { JPY: 9000, USD: 35 }, liveCur: "USD", project: PROJECT });
    render(<App />);
    expect(text("budget-btn")).toBe("¥9,000");

    fireEvent.click(screen.getByRole("button", { name: "Projects" })); // any change saves in today's form
    expect(remembered()).toEqual({
      budgets: { JPY: 9000, USD: 40 },
      groupBy: "project",
      live: false,
      liveCurrency: "USD",
      project: PROJECT,
      client: "",
    });
  });
});
