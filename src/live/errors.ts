/* Every way reading real spend can fail, as a short name the page has words for. */

export type LiveErrorKind =
  /* setup */
  | "not_set_up"
  | "no_dataset"
  | "no_table"
  /* the answer */
  | "slow"
  | "unreadable"
  | "incomplete"
  /* inside Claude */
  | "no_connector"
  | "connector"
  /* the public site, asking BigQuery directly */
  | "signed_out"
  | "scope"
  | "api_off"
  | "no_billing"
  | "denied"
  | "busy"
  | "rejected"
  | "network"
  | "not_found";

export class LiveError extends Error {
  readonly kind: LiveErrorKind;
  /** The connector's own error code, when the failure came from Claude's connector. */
  readonly code: string | null;

  constructor(kind: LiveErrorKind, detail = "", code: string | null = null) {
    super(detail || kind);
    this.name = "LiveError";
    this.kind = kind;
    this.code = code;
  }
}

export type SignInErrorKind =
  | "library"
  | "popup_blocked"
  | "popup_closed"
  | "refused"
  | "unticked"
  | "google"
  /** A newer sign-in attempt took this one's place. Not shown to the viewer. */
  | "replaced";

export class SignInError extends Error {
  readonly kind: SignInErrorKind;

  constructor(kind: SignInErrorKind, detail = "") {
    super(detail || kind);
    this.name = "SignInError";
    this.kind = kind;
  }
}
