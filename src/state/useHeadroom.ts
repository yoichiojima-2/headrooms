import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { config, SAMPLE_BUDGET } from "../config";
import { sampleMonth } from "../data/sample";
import { summarize } from "../data/summarize";
import { moneyFor, monthNames, type Money, type MonthNames } from "../data/format";
import { useLatest } from "../hooks/useLatest";
import { loadWithToken } from "../live/bigquery";
import { insideClaude, loadThroughClaude } from "../live/claude";
import { LiveError, SignInError } from "../live/errors";
import { forgetToken, isSignedIn, prepareSignIn, signIn, signOut as googleSignOut } from "../live/google";
import { isProjectId } from "../live/queries";
import type { GroupBy, Month, Summary } from "../types";
import { sliderRange, startingBudget, type SliderRange } from "./budget";
import { liveErrorText, signInErrorText, TEXT } from "./messages";
import { isBudget, isClientId, loadSettings, saveSettings, type Settings } from "./settings";

/** The two IDs the page asks for before it can read real spend. */
export type SetupField = "project" | "client";

/** Everything the page shows and everything it can do. */
export interface Headroom {
  month: Month;
  summary: Summary;
  money: Money;
  names: MonthNames;
  settings: Settings;
  budget: number;
  slider: SliderRange;
  /** True as a Claude artifact; false on the public site, where the viewer signs in to Google. */
  inClaude: boolean;
  /** The setup fields are showing because the viewer asked for real spend. */
  setupAsked: boolean;
  /** The line under the button. */
  message: string;
  busy: boolean;

  /** `retune` also refits the slider's range, for a budget that was typed rather than slid. */
  setBudget(budget: number, retune?: boolean): void;
  setGroupBy(groupBy: GroupBy): void;
  /**
   * The button under the page: load, refresh, or sign in first.
   * Answers with the field to put the cursor in, when one still needs filling.
   */
  pressLive(typedProject: string, typedClient: string): SetupField | null;
  signOut(): void;
  /** Loads Google's sign-in ahead of the press. Safe to call often. */
  warmUpSignIn(): void;
}

/**
 * @param restored state Claude hands back when it reloads the page with a new version
 */
export function useHeadroom(restored?: unknown): Headroom {
  const [month, setMonth, latestMonth] = useLatest<Month>(() => sampleMonth());
  const [settings, setSettings, latestSettings] = useLatest<Settings>(() => {
    const loaded = loadSettings(restored);
    /* There is always a budget for the currency on screen. The sample month is in yen. */
    loaded.budgets.JPY ??= SAMPLE_BUDGET;
    return loaded;
  });
  const budget = settings.budgets[month.currency] ?? startingBudget(month);
  const [slider, setSlider] = useState(() => sliderRange(month, budget));
  const [inClaude, setInClaude] = useState(insideClaude);
  const [setupAsked, setSetupAsked] = useState(false);
  const [message, setMessage, latestMessage] = useLatest("");
  const [busy, setBusy] = useState(false);
  /** Goes up with every load and every sign-out. An answer to an older request is dropped. */
  const request = useRef(0);

  const update = useCallback(
    (change: Partial<Settings>) => {
      const next = { ...latestSettings(), ...change };
      setSettings(next);
      saveSettings(next);
    },
    [latestSettings, setSettings],
  );

  /** Put a month on screen, with the budget and slider that go with its currency. */
  const show = useCallback(
    (next: Month, change: Partial<Settings> = {}) => {
      const budgets = { ...latestSettings().budgets };
      budgets[next.currency] ??= startingBudget(next);
      setMonth(next);
      update({ ...change, budgets });
      setSlider(sliderRange(next, budgets[next.currency]));
    },
    [latestSettings, setMonth, update],
  );

  /** With a token: BigQuery's own API (the public site). Without: the connector in Claude. */
  const load = useCallback(
    async (quiet: boolean, token?: string) => {
      const mine = ++request.current;
      const outdated = () => mine !== request.current;
      setBusy(true);
      setMessage(quiet ? "" : TEXT.reading);
      const where = { projectId: latestSettings().project, datasetId: config.datasetId };
      try {
        const answer = token ? await loadWithToken(where, token) : await loadThroughClaude(where, config.connector);
        if (outdated()) return;
        /* An export with no rows yet names no currency. Keep the one last seen (or the
           one on screen), so a saved budget is never replaced by a guess. */
        const currency = answer.currency ?? (latestSettings().liveCurrency || latestMonth().currency);
        show({ ...answer, currency }, { live: true, liveCurrency: answer.currency ?? latestSettings().liveCurrency });
        setMessage(answer.empty ? TEXT.emptyExport : "");
      } catch (error) {
        if (outdated()) return;
        if (error instanceof LiveError && error.kind === "signed_out") forgetToken();
        const text = liveErrorText(error);
        setMessage(quiet && latestMonth().sample ? TEXT.sampleInstead + text : text);
      } finally {
        if (!outdated()) setBusy(false);
      }
    },
    [latestMonth, latestSettings, setMessage, show],
  );

  const warmUpSignIn = useCallback(() => {
    if (!insideClaude()) prepareSignIn().catch(() => {});
  }, []);

  /* On opening: pick real spend back up where that is possible without a press.
     The Claude runtime can arrive a moment after this script, so when it is not
     there yet the page waits a beat before deciding which way in applies. */
  useEffect(() => {
    const resume = () => {
      const inside = insideClaude();
      setInClaude(inside);
      const wasLive = latestSettings().live && latestMonth().sample;
      if (inside) {
        if (wasLive) void load(true);
        return;
      }
      if (latestSettings().client) warmUpSignIn();
      if (wasLive && !latestMessage()) setMessage(TEXT.signInAgain);
    };
    const first = window.setTimeout(resume, insideClaude() ? 0 : 1500);
    const second = window.setTimeout(() => setInClaude(insideClaude()), 6000);
    return () => {
      window.clearTimeout(first);
      window.clearTimeout(second);
    };
  }, [latestMessage, latestMonth, latestSettings, load, setMessage, warmUpSignIn]);

  /* Inside Claude, a new version of the page reloads it. This is what it hands back. */
  useEffect(() => {
    window.claude?.hot?.snapshot?.(() => latestSettings());
  }, [latestSettings]);

  const setBudget = useCallback(
    (next: number, retune = false) => {
      if (!isBudget(next)) return;
      const current = latestMonth();
      update({ budgets: { ...latestSettings().budgets, [current.currency]: next } });
      if (retune) setSlider(sliderRange(current, next));
    },
    [latestMonth, latestSettings, update],
  );

  const setGroupBy = useCallback((groupBy: GroupBy) => update({ groupBy }), [update]);

  const pressLive = useCallback(
    (typedProject: string, typedClient: string): SetupField | null => {
      const onPublicSite = !insideClaude();
      setInClaude(!onPublicSite);

      const project = typedProject.trim();
      if (project) {
        if (!isProjectId(project)) {
          setMessage(TEXT.badProject);
          return null;
        }
        update({ project });
      }
      const client = onPublicSite ? typedClient.trim() : "";
      if (client) {
        if (!isClientId(client)) {
          setMessage(TEXT.badClient);
          return null;
        }
        update({ client });
      }

      const known = latestSettings();
      if (!known.project || (onPublicSite && !known.client)) {
        setSetupAsked(true);
        setMessage(onPublicSite ? TEXT.askProjectAndClient : TEXT.askProject);
        warmUpSignIn();
        return known.project ? "client" : "project";
      }

      if (!onPublicSite) {
        void load(false);
        return null;
      }

      /* signIn must be called here, inside the press, or the browser blocks Google's window. */
      if (!isSignedIn()) setMessage(TEXT.finishInWindow);
      const asked = request.current;
      signIn(known.client, config.scope).then(
        (token) => {
          if (asked === request.current) void load(false, token);
        },
        (error: unknown) => {
          if (error instanceof SignInError && error.kind === "replaced") return;
          setMessage(signInErrorText(error));
        },
      );
      return null;
    },
    [latestSettings, load, setMessage, update, warmUpSignIn],
  );

  const signOut = useCallback(() => {
    request.current++; // whatever is still on its way no longer counts
    setBusy(false);
    googleSignOut();
    show(sampleMonth(), { live: false });
    setMessage(TEXT.signedOut);
  }, [setMessage, show]);

  const summary = useMemo(() => summarize(month, settings.groupBy, budget), [month, settings.groupBy, budget]);
  const money = useMemo(() => moneyFor(month.currency), [month.currency]);
  const names = useMemo(() => monthNames(month), [month]);

  return {
    month,
    summary,
    money,
    names,
    settings,
    budget,
    slider,
    inClaude,
    setupAsked,
    message,
    busy,
    setBudget,
    setGroupBy,
    pressLive,
    signOut,
    warmUpSignIn,
  };
}
