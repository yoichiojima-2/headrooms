import type { LiveErrorKind, SignInErrorKind } from "../live/errors";
import { LiveError, SignInError } from "../live/errors";

/* What the page says when real spend cannot be read. */

const LIVE: Partial<Record<LiveErrorKind, string>> = {
  not_set_up: "Real spend isn't set up for this page yet.",
  no_connector: "Real spend can't load in this view of the page.",
  no_dataset:
    "BigQuery couldn't find the billing export data set in that project. Check the project ID, and that the export is switched on in Google Cloud.",
  no_table:
    "The data set is there, but the export hasn't written its table yet. Google says the first data can take a few hours.",
  slow: "BigQuery is still working on it. Try again in a moment.",
  unreadable: "BigQuery answered in a form this page couldn't read.",
  incomplete: "The billing export has more rows than this page could read in one go, so the numbers on screen were left as they were.",
  signed_out: "Google has signed this page out. Press the button to sign in again.",
  scope: "Google didn't give this page permission to read BigQuery. Sign in again and allow it.",
  api_off: "The BigQuery API is switched off in that project. Enable it in Google Cloud, then try again.",
  no_billing: "That project has no billing account linked, so BigQuery won't run queries in it.",
  denied:
    "That Google account isn't allowed to read the billing export in this project. Check that you picked the right account, and that it can run BigQuery queries there.",
  busy: "BigQuery is busy just now. Try again in a moment.",
  rejected: "BigQuery didn't accept the request.",
  network: "Google couldn't be reached. Check the connection and try again.",
};

/** Keyed by the error codes Claude's connector platform reports. */
const CONNECTOR: Record<string, string> = {
  needs_reauth:
    "The BigQuery connection has signed out. Reconnect Google Cloud BigQuery in Claude's settings, then try again.",
  server_not_connected:
    "Google Cloud BigQuery isn't connected for this account. Connect it in Claude's settings, then try again.",
  selection_required: "More than one BigQuery connection is available. Choose one when Claude asks, then try again.",
  not_in_manifest: "This page isn't allowed to use BigQuery in this view. Allow it when Claude asks, then try again.",
  approval_required: "Reading your spend needs your approval. Tap again and allow it when Claude asks.",
  consent_required: "Reading your spend needs your approval. Tap again and allow it when Claude asks.",
  blocked_by_policy: "BigQuery isn't available to this page for your account.",
  not_granted: "Real spend can't load in this view. Open the page inside Claude, signed in as yourself.",
  capability_disabled: "Real spend can't load in this view. Open the page inside Claude, signed in as yourself.",
  held_export: "Real spend can't load in this view.",
  server_unavailable: "BigQuery didn't answer just now. Try again in a moment.",
  response_too_large: "The answer from BigQuery was too large for this page.",
};

const SIGN_IN: Partial<Record<SignInErrorKind, string>> = {
  library: "Google's sign-in couldn't load. Check the connection or any content blocker, then try again.",
  popup_blocked:
    "The browser blocked Google's sign-in window. Press the button again, or allow pop-ups for this site.",
  popup_closed:
    "The Google window closed before sign-in finished. If it showed an error, check the client ID and that this site's address is listed as an authorised origin for it.",
  refused: "Sign-in was cancelled, so nothing was read.",
  unticked:
    "You're signed in, but the box that lets this page read BigQuery wasn't ticked. Sign in again and tick it.",
  google: "Google didn't complete the sign-in. Try again.",
};

export function liveErrorText(error: unknown): string {
  if (error instanceof LiveError) {
    const text = LIVE[error.kind] ?? (error.code ? CONNECTOR[error.code] : undefined);
    if (text) return text;
  }
  return "BigQuery couldn't be read just now. Try again in a moment.";
}

export function signInErrorText(error: unknown): string {
  const kind = error instanceof SignInError ? error.kind : "google";
  return SIGN_IN[kind] ?? SIGN_IN.google!;
}

export const TEXT = {
  reading: "Reading your billing export\u2026",
  emptyExport: "Connected. The export has no costs for this month yet.",
  sampleInstead: "Showing sample data. ",
  badProject:
    "That doesn't look like a project ID. It is the lowercase ID with hyphens, not the project's display name.",
  badClient: "That doesn't look like an OAuth client ID. It ends in .apps.googleusercontent.com.",
  askProject: "Enter the ID of the project that holds your billing export, then press the button again.",
  askProjectAndClient:
    "Enter the project that holds your billing export and the client ID made for this site, then press the button again.",
  finishInWindow: "Finish signing in in the Google window.",
  signedOut: "Signed out. Back on sample data.",
  signInAgain: "Showing sample data. Sign in to load your spend again.",
} as const;
