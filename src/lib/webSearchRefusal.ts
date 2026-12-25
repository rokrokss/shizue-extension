// Web search is on by default, so a model whose provider turns down requests with the search tool
// (an Anthropic organization with web search disabled, a model without the tool, a Gemini key on the
// free tier, which has no Google Search) is asked again without it, and from then on for a while.
// Pure, so it can be tested; the chat handler keeps the refusals in chrome.storage.session.

// How long a model is asked without the tool after a refusal. Not for good: the key may change or
// its project start paying, and a refusal costs one request that fails at once.
export const WEB_SEARCH_REFUSAL_MS = 60 * 60 * 1000;

// When each model was last refused, by `refusalKey`.
export type WebSearchRefusals = Record<string, number>;

type ErrorLike = { status?: unknown; statusCode?: unknown; response?: { status?: unknown }; message?: unknown } | null;

const statusOf = (err: unknown) => {
  const e = err as ErrorLike;
  return Number(e?.status ?? e?.statusCode ?? e?.response?.status);
};

// A request the provider turned down as it was made: a 4xx other than a bad key or a rate limit.
export const turnedDown = (err: unknown) => {
  const status = statusOf(err);
  if (Number.isInteger(status)) return status >= 400 && status < 500 && status !== 401 && status !== 429;
  return /\b(400|403|404|422)\b/.test(String((err as ErrorLike)?.message ?? ''));
};

// A 429. Gemini answers what a key's tier doesn't include as a quota that is spent, so on a Gemini
// key a search request that ends this way is asked again without the tool too. When it is the
// model's own limit, the second request ends the same way and that error is the one shown.
export const overLimit = (err: unknown) => {
  const status = statusOf(err);
  if (Number.isInteger(status)) return status === 429;
  return /\b429\b|RESOURCE_EXHAUSTED/.test(String((err as ErrorLike)?.message ?? ''));
};

// The same model may take the tool through one connection and not the other.
export const refusalKey = (model: string, connectionMode: string) => `${connectionMode}:${model}`;

export const searchRefused = (refusals: WebSearchRefusals, key: string, now: number) => {
  const at = Object.hasOwn(refusals, key) ? refusals[key] : undefined;
  return at !== undefined && now >= at && now - at < WEB_SEARCH_REFUSAL_MS;
};

// What was stored, without what has run out or isn't a refusal.
export const readRefusals = (raw: unknown, now: number): WebSearchRefusals => {
  const refusals: WebSearchRefusals = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return refusals;
  for (const [key, at] of Object.entries(raw)) {
    if (typeof at === 'number' && searchRefused({ [key]: at }, key, now)) refusals[key] = at;
  }
  return refusals;
};
