/* Headroom: Google sign-in for the public site.
 *
 * Outside Claude there is no BigQuery connection, so the viewer signs in to
 * Google in a popup and the page asks BigQuery itself. This uses Google
 * Identity Services' token model: the browser gets a short-lived access
 * token for the one read-only scope in config.js. The token is kept in
 * memory only, never written to storage, and there is no client secret.
 *
 * Google's library is added to the page only when sign-in is used, so the
 * copy that runs inside Claude never loads it.
 */
(function (root) {
  "use strict";

  var SRC = "https://accounts.google.com/gsi/client";
  var loading = null;
  var client = null;
  var clientKey = "";
  var token = "";
  var expiresAt = 0;
  var pending = null;

  function fail(kind, detail) {
    var e = new Error(detail || kind);
    e.kind = kind;
    e.auth = true;
    return e;
  }

  function ready() {
    var g = root.google;
    return !!(g && g.accounts && g.accounts.oauth2 && typeof g.accounts.oauth2.initTokenClient === "function");
  }

  /* Fetch Google's library ahead of the button press, so the press itself can open the popup. */
  function prepare() {
    if (ready()) return Promise.resolve();
    if (loading) return loading;
    loading = new Promise(function (ok, no) {
      var s = root.document.createElement("script");
      s.src = SRC;
      s.async = true;
      s.onload = function () { if (ready()) ok(); else { loading = null; no(fail("library")); } };
      s.onerror = function () { loading = null; no(fail("library")); };
      root.document.head.appendChild(s);
    });
    return loading;
  }

  function settle(err, value) {
    var p = pending;
    pending = null;
    if (!p) return;
    if (err) p.no(err); else p.ok(value);
  }

  function granted(response, scope) {
    var have = String(response.scope || "").split(/\s+/);
    return scope.split(/\s+/).every(function (s) { return have.indexOf(s) !== -1; });
  }

  function request(clientId, scope) {
    return new Promise(function (ok, no) {
      /* A new request replaces one whose window was left open or closed without an answer. */
      settle(fail("replaced"));
      var key = clientId + " " + scope;
      try {
        if (!client || clientKey !== key) {
          client = root.google.accounts.oauth2.initTokenClient({
            client_id: clientId,
            scope: scope,
            callback: function (response) {
              if (!response || response.error || !response.access_token) {
                settle(fail(response && response.error === "access_denied" ? "refused" : "google", response && response.error));
                return;
              }
              if (!granted(response, scope)) { settle(fail("unticked")); return; }
              token = String(response.access_token);
              expiresAt = Date.now() + Math.max(0, Number(response.expires_in) || 0) * 1000;
              settle(null, token);
            },
            error_callback: function (err) {
              var type = err && err.type;
              settle(fail(type === "popup_failed_to_open" ? "popup_blocked" : type === "popup_closed" ? "popup_closed" : "google", type));
            }
          });
          clientKey = key;
        }
        pending = { ok: ok, no: no };
        client.requestAccessToken();
      } catch (e) {
        pending = null;
        no(fail("google", e && e.message));
      }
    });
  }

  /* Call from a button press. Resolves with an access token. */
  function signIn(clientId, scope) {
    if (token && Date.now() < expiresAt - 60000 && clientKey === clientId + " " + scope) return Promise.resolve(token);
    if (ready()) return request(clientId, scope);
    return prepare().then(function () { return request(clientId, scope); });
  }

  function forget() { token = ""; expiresAt = 0; }

  function signOut() {
    var old = token;
    forget();
    try {
      if (old && ready() && root.google.accounts.oauth2.revoke) root.google.accounts.oauth2.revoke(old, function () {});
    } catch (e) { /* the token is dropped either way */ }
  }

  function signedIn() { return !!token && Date.now() < expiresAt; }

  root.Headroom = root.Headroom || {};
  root.Headroom.google = { prepare: prepare, signIn: signIn, signOut: signOut, forget: forget, signedIn: signedIn };
})(typeof window !== "undefined" ? window : globalThis);
