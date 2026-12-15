// Reading what the Shizue app remembers (its "brain": the people, the promises and the decisions it
// took from the user's recordings). The extension connects to the app's server as ChatGPT and Claude
// do: it opens the server's connect page, the user allows it in the Shizue app, and the extension
// takes its tokens (OAuth with PKCE) and reads with the server's `remembered` tool over MCP. The
// server keeps a sealed copy of the brain only while something is connected to read it, and opens it
// within a request that carries the token. Nothing in the app changes: it only reads.
//
// Pure, for the background (services/background/brain.ts) and the tests.

// How the extension names itself to the server, and the server's page its connect page goes back to.
// The background reads the code from that page's address and closes the tab.
export const BRAIN_CLIENT_ID = 'shizue-extension';
export const BRAIN_BACK_PATH = '/oauth/extension';
// The server lets a connect page wait this long for the app.
export const BRAIN_PENDING_MS = 10 * 60 * 1000;
// A token this close to its end is renewed first.
const RENEW_BEFORE_MS = 60 * 1000;

export interface BrainTokens {
  accessToken: string;
  refreshToken: string;
  expiresAt: number;
}

// A connect page that is open, until the app allows it or its time is up.
export interface BrainPending {
  state: string;
  verifier: string;
  startedAt: number;
}

export interface BrainConnection {
  connected: boolean;
}
export const disconnectedBrain: BrainConnection = { connected: false };

export interface BrainLine {
  // 'person', 'promise' or 'decision'.
  kind: string;
  text: string;
  // When it was said, as the server writes it.
  said: string;
}

// Why nothing was read: the connection ended, the Shizue subscription isn't running, the app hasn't
// handed its copy over yet (it does when it is opened), or the server couldn't be asked.
export type BrainFailure = 'signedOut' | 'noPlan' | 'notYet' | 'failed';
export type BrainRead = { lines: BrainLine[]; more: boolean } | { failure: BrainFailure };

export interface BrainAsk {
  // Words to look for; the lines with the most of them come first.
  query?: string;
  // The first day, YYYY-MM-DD.
  from?: string;
  limit?: number;
}

export interface BrainVault {
  get(): Promise<BrainTokens | undefined>;
  set(tokens: BrainTokens | undefined): Promise<void>;
}

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

const random = (length: number) => base64url(crypto.getRandomValues(new Uint8Array(length)));

export const challengeOf = async (verifier: string) =>
  base64url(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))
  );

export const newBrainPending = (now: number): BrainPending => ({
  state: random(16),
  verifier: random(48),
  startedAt: now,
});

export const brainBackUrl = (server: string) => `${server}${BRAIN_BACK_PATH}`;

// The server's connect page for this sign-in.
export const brainAuthorizeUrl = async (server: string, pending: BrainPending) => {
  const url = new URL(`${server}/oauth/authorize`);
  url.search = new URLSearchParams({
    response_type: 'code',
    client_id: BRAIN_CLIENT_ID,
    redirect_uri: brainBackUrl(server),
    state: pending.state,
    code_challenge: await challengeOf(pending.verifier),
    code_challenge_method: 'S256',
    resource: `${server}/mcp`,
  }).toString();
  return url.href;
};

// What a tab's address says once the connect page went back: the code, for the sign-in that is open
// and no other; null when the address is not that page's or belongs to no open sign-in.
export const brainCallbackCode = (
  address: string,
  server: string,
  pending: BrainPending | undefined,
  now: number
): string | null => {
  let url: URL;
  try {
    url = new URL(address);
  } catch {
    return null;
  }
  if (`${url.origin}${url.pathname}` !== brainBackUrl(server)) return null;
  if (!pending || now - pending.startedAt > BRAIN_PENDING_MS) return null;
  const code = url.searchParams.get('code');
  if (!code || url.searchParams.get('state') !== pending.state) return null;
  // The server says whose answer it is (RFC 9207).
  if (url.searchParams.get('iss') !== server) return null;
  return code;
};

// The day `days` before `now`, YYYY-MM-DD on the user's clock.
export const brainDayBefore = (now: number, days: number) => {
  const date = new Date(now - days * 24 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

const KIND_LABELS: Record<string, string> = {
  person: 'Person',
  promise: 'Promise',
  decision: 'Decision',
};

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// The lines as one attachment's text, with the day they were searched on: the model is told no date
// otherwise, and each line says when it was said. That none was found is said too, so that the model
// knows the brain was searched.
export const brainLinesText = (lines: BrainLine[], now: number) =>
  [
    `What the user's Shizue app remembers from their recorded conversations, searched on ${brainDayBefore(now, 0)} (${WEEKDAYS[new Date(now).getDay()]}) on the user's clock. A model wrote these lines from what was said, and they can be wrong. In a line, I, me and my (나, 내) are the user.`,
    ...(lines.length > 0
      ? lines.map(
          (line) => `- [${KIND_LABELS[line.kind] ?? line.kind}] ${line.text} (said ${line.said})`
        )
      : ['No line was found for this question.']),
  ].join('\n');

class SignedOut extends Error {}

export class BrainClient {
  private renewing: Promise<BrainTokens> | undefined;
  private server: string;
  private vault: BrainVault;
  private fetcher: typeof fetch;
  private now: () => number;

  // Fields are set by hand: the tests load this file with Node's type stripping, which has no
  // parameter properties.
  constructor(
    server: string,
    vault: BrainVault,
    fetcher: typeof fetch = (...args) => fetch(...args),
    now: () => number = Date.now
  ) {
    this.server = server;
    this.vault = vault;
    this.fetcher = fetcher;
    this.now = now;
  }

  private async token(form: Record<string, string>): Promise<BrainTokens> {
    const response = await this.fetcher(`${this.server}/oauth/token`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ ...form, client_id: BRAIN_CLIENT_ID }).toString(),
    });
    const said = await response.json().catch(() => ({}));
    if (response.status === 400 && said?.error === 'invalid_grant') throw new SignedOut();
    if (
      !response.ok ||
      typeof said?.access_token !== 'string' ||
      typeof said?.refresh_token !== 'string'
    ) {
      throw new Error(`Shizue's server answered ${response.status}`);
    }
    const tokens = {
      accessToken: said.access_token,
      refreshToken: said.refresh_token,
      expiresAt: this.now() + (Number(said.expires_in) || 3600) * 1000,
    };
    await this.vault.set(tokens);
    return tokens;
  }

  // Takes the tokens for the code the connect page went back with.
  async connect(code: string, pending: BrainPending) {
    await this.token({
      grant_type: 'authorization_code',
      code,
      redirect_uri: brainBackUrl(this.server),
      code_verifier: pending.verifier,
      resource: `${this.server}/mcp`,
    });
  }

  // The token a renewal was asked with is spent, so two requests share one renewal.
  private renew(tokens: BrainTokens) {
    this.renewing ??= this.token({
      grant_type: 'refresh_token',
      refresh_token: tokens.refreshToken,
    })
      .catch(async (error) => {
        if (error instanceof SignedOut) await this.vault.set(undefined);
        throw error;
      })
      .finally(() => {
        this.renewing = undefined;
      });
    return this.renewing;
  }

  private async call(tokens: BrainTokens, ask: BrainAsk) {
    return this.fetcher(`${this.server}/mcp`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokens.accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'remembered', arguments: ask },
      }),
    });
  }

  // The lines of the brain that were asked for.
  async remembered(ask: BrainAsk): Promise<BrainRead> {
    try {
      let tokens = await this.vault.get();
      if (!tokens) return { failure: 'signedOut' };
      if (tokens.expiresAt - this.now() < RENEW_BEFORE_MS) tokens = await this.renew(tokens);
      let response = await this.call(tokens, ask);
      if (response.status === 401) response = await this.call(await this.renew(tokens), ask);
      if (response.status === 401) {
        await this.vault.set(undefined);
        return { failure: 'signedOut' };
      }
      if (!response.ok) return { failure: 'failed' };
      const result = (await response.json())?.result;
      if (result?.isError) {
        const unread = result.structuredContent?.unread;
        return {
          failure: unread === 'no_plan' ? 'noPlan' : unread === 'not_yet' ? 'notYet' : 'failed',
        };
      }
      const read = result?.structuredContent;
      if (!Array.isArray(read?.remembered)) return { failure: 'failed' };
      return {
        lines: read.remembered.flatMap((line: Partial<BrainLine> | null) =>
          typeof line?.text === 'string'
            ? [{ kind: String(line.kind ?? ''), text: line.text, said: String(line.said ?? '') }]
            : []
        ),
        more: Boolean(read.more),
      };
    } catch (error) {
      return { failure: error instanceof SignedOut ? 'signedOut' : 'failed' };
    }
  }

  // Ends the connection on the server too, where the copy goes once nothing reads it. The tokens are
  // forgotten here whether or not the server could be told.
  async disconnect() {
    const tokens = await this.vault.get();
    await this.vault.set(undefined);
    if (!tokens) return;
    await this.fetcher(`${this.server}/oauth/revoke`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        token: tokens.refreshToken,
        client_id: BRAIN_CLIENT_ID,
      }).toString(),
    }).catch(() => {});
  }
}
