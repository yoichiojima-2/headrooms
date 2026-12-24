import { useEffect, useRef, useState } from "react";
import { config } from "../config";
import { isClientId } from "../state/settings";
import type { Headroom, SetupField } from "../state/useHeadroom";

/**
 * The foot of the page: where the numbers come from, and the way to real spend.
 * Inside Claude that is one button. On the public site it is Google sign-in,
 * after the project ID and the OAuth client ID have been entered once.
 */
export function Source({ headroom }: { headroom: Headroom }) {
  const { month, settings, inClaude, setupAsked, message, busy } = headroom;
  const live = !month.sample;
  const onPublicSite = !inClaude;
  const knowsSomething = !!settings.project || (onPublicSite && !!settings.client);
  const showSetup = !live && (setupAsked || knowsSomething);

  const [project, setProject] = useState(settings.project);
  const [client, setClient] = useState(settings.client);
  const projectRef = useRef<HTMLInputElement>(null);
  const clientRef = useRef<HTMLInputElement>(null);

  /* The cursor goes to a field only after the render that reveals it. */
  const [focus, setFocus] = useState<SetupField | null>(null);
  useEffect(() => {
    if (focus) (focus === "project" ? projectRef : clientRef).current?.focus();
    setFocus(null);
  }, [focus]);

  return (
    <footer className="foot">
      <p id="foot-source">{sourceNote(live, onPublicSite, month.loadedAt)}</p>
      <p>The forecast carries the last seven days' average to the end of the month.</p>

      <div className="live" id="live-box">
        <div className="project" id="project-row" hidden={!showSetup}>
          <label htmlFor="project-id">Google Cloud project that holds the billing export</label>
          <input
            ref={projectRef}
            type="text"
            id="project-id"
            placeholder="project-id"
            value={project}
            onChange={(event) => setProject(event.target.value)}
            {...PLAIN_TEXT}
          />
        </div>

        <div className="project" id="client-row" hidden={!showSetup || !onPublicSite}>
          <label htmlFor="client-id">OAuth client ID for this site</label>
          <input
            ref={clientRef}
            type="text"
            id="client-id"
            placeholder="000000-xxxx.apps.googleusercontent.com"
            value={client}
            onChange={(event) => {
              setClient(event.target.value);
              if (isClientId(event.target.value.trim())) headroom.warmUpSignIn();
            }}
            {...PLAIN_TEXT}
          />
          <p className="hint">
            Both stay on this device only.{" "}
            <a id="setup-link" href={config.setupUrl} target="_blank" rel="noopener">
              Where to get them
            </a>
          </p>
        </div>

        <div className="live-row">
          <button
            type="button"
            className="live-btn"
            id="live-btn"
            disabled={busy}
            onClick={() => setFocus(headroom.pressLive(project, client))}
          >
            {live ? "Refresh" : onPublicSite ? "Sign in to Google Cloud" : "Load real spend"}
          </button>
          <button type="button" className="quiet-btn" id="signout-btn" hidden={!(onPublicSite && live)} onClick={headroom.signOut}>
            Sign out
          </button>
        </div>

        <p className="live-msg" id="live-msg" aria-live="polite">
          {message}
        </p>
      </div>
    </footer>
  );
}

/** IDs are typed exactly: no capitals, no corrections, no suggestions. */
const PLAIN_TEXT = {
  autoCapitalize: "none",
  autoCorrect: "off",
  autoComplete: "off",
  spellCheck: false,
} as const;

function sourceNote(live: boolean, onPublicSite: boolean, loadedAt?: number): string {
  if (live) {
    const at = new Date(loadedAt ?? Date.now()).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
    return `Read from your billing export at ${at}, net of credits. Days follow Google's billing clock (US Pacific), and the newest costs can lag by a day.`;
  }
  if (onPublicSite) {
    return "These numbers are made up. Sign in to see your own spend, read from your billing export. Your numbers go from Google to this browser and nowhere else.";
  }
  return "These numbers are made up for the preview. Real spend replaces them once a billing export is connected.";
}
