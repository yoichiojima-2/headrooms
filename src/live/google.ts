import { SignInError } from "./errors";

/* Google sign-in for the public site.
 *
 * Google Identity Services' token model: the browser gets a short-lived access
 * token for one read-only scope. The token is kept in memory only, never
 * written to storage, and there is no client secret.
 *
 * Google's library is added to the page only when sign-in is used, so the copy
 * that runs inside Claude never loads it.
 */

const LIBRARY = "https://accounts.google.com/gsi/client";

let loading: Promise<void> | null = null;
let client: google.accounts.oauth2.TokenClient | null = null;
let clientFor = "";
let token = "";
let expiresAt = 0;
let waiting: { resolve: (token: string) => void; reject: (error: SignInError) => void } | null = null;

const libraryReady = () => typeof window.google?.accounts?.oauth2?.initTokenClient === "function";

/** Fetch Google's library ahead of the button press, so the press itself can open the window. */
export function prepareSignIn(): Promise<void> {
  if (libraryReady()) return Promise.resolve();
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = LIBRARY;
    script.async = true;
    const failed = () => {
      loading = null;
      reject(new SignInError("library"));
    };
    script.onload = () => (libraryReady() ? resolve() : failed());
    script.onerror = failed;
    document.head.appendChild(script);
  });
  return loading;
}

/** Call from a button press. Resolves with an access token. */
export async function signIn(clientId: string, scope: string): Promise<string> {
  const key = `${clientId} ${scope}`;
  if (token && Date.now() < expiresAt - 60_000 && clientFor === key) return token;
  if (!libraryReady()) await prepareSignIn();
  return requestToken(clientId, scope);
}

function requestToken(clientId: string, scope: string): Promise<string> {
  return new Promise((resolve, reject) => {
    /* A new request replaces one whose window was left open or closed without an answer. */
    settle(new SignInError("replaced"));
    const key = `${clientId} ${scope}`;
    try {
      if (!client || clientFor !== key) {
        client = window.google!.accounts.oauth2.initTokenClient({
          client_id: clientId,
          scope,
          callback: (response) => {
            if (!response?.access_token || response.error) {
              settle(new SignInError(response?.error === "access_denied" ? "refused" : "google", response?.error));
            } else if (!grantedAll(response.scope, scope)) {
              settle(new SignInError("unticked"));
            } else {
              token = response.access_token;
              expiresAt = Date.now() + Math.max(0, Number(response.expires_in) || 0) * 1000;
              settle(null, token);
            }
          },
          error_callback: (error) => {
            const kind =
              error?.type === "popup_failed_to_open"
                ? "popup_blocked"
                : error?.type === "popup_closed"
                  ? "popup_closed"
                  : "google";
            settle(new SignInError(kind, error?.type));
          },
        });
        clientFor = key;
      }
      waiting = { resolve, reject };
      client.requestAccessToken();
    } catch (error) {
      waiting = null;
      reject(new SignInError("google", error instanceof Error ? error.message : ""));
    }
  });
}

function settle(error: SignInError | null, value = ""): void {
  const current = waiting;
  waiting = null;
  if (!current) return;
  if (error) current.reject(error);
  else current.resolve(value);
}

/** Google lets the viewer untick a permission. Check the one this page needs was left on. */
function grantedAll(granted: string | undefined, wanted: string): boolean {
  const have = (granted ?? "").split(/\s+/);
  return wanted.split(/\s+/).every((scope) => have.includes(scope));
}

export const isSignedIn = () => !!token && Date.now() < expiresAt;

/** Drop the token without telling Google (for a token Google has already refused). */
export function forgetToken(): void {
  token = "";
  expiresAt = 0;
}

export function signOut(): void {
  const old = token;
  forgetToken();
  try {
    if (old && libraryReady()) window.google!.accounts.oauth2.revoke(old, () => {});
  } catch {
    /* the token is dropped either way */
  }
}

/** For tests: forget everything, the loaded library included. */
export function resetSignIn(): void {
  forgetToken();
  settle(new SignInError("replaced"));
  loading = null;
  client = null;
  clientFor = "";
}
