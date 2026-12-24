/* Things the page finds on `window` rather than imports. */

/** The runtime Claude gives a page that runs as an artifact. */
interface ClaudeRuntime {
  use?(capability: "mcp"): Promise<ClaudeMcp | null>;
  hot?: {
    /** State handed back after the page is reloaded with a new version. */
    data?: unknown;
    ready?(start: (data: unknown) => void): void;
    snapshot?(take: () => unknown): void;
  };
}

interface ClaudeMcp {
  callTool(server: string, tool: string, input: unknown): Promise<{ payload?: unknown } | null>;
}

/** Google Identity Services, as far as this page uses it. */
declare namespace google.accounts.oauth2 {
  interface TokenResponse {
    access_token?: string;
    expires_in?: number | string;
    scope?: string;
    error?: string;
  }
  interface TokenClient {
    requestAccessToken(): void;
  }
  function initTokenClient(config: {
    client_id: string;
    scope: string;
    callback: (response: TokenResponse) => void;
    error_callback?: (error: { type?: string }) => void;
  }): TokenClient;
  function revoke(token: string, done?: () => void): void;
}

interface Window {
  claude?: ClaudeRuntime;
  google?: typeof google;
}
