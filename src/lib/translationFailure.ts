// Why a translation request failed, when the reader can do something about it: the provider turned
// the key down or there is none, a usage limit or the credit ran out, or the model's server couldn't
// be reached. Any other failure is shown only as failed.
export type TranslationFailure = 'key' | 'limit' | 'connection';

type ErrorLike = {
  status?: unknown;
  statusCode?: unknown;
  response?: { status?: unknown };
  code?: unknown;
  error?: { code?: unknown; type?: unknown };
  name?: unknown;
  message?: unknown;
};

export const translationFailure = (error: unknown): TranslationFailure | undefined => {
  if (!error || typeof error !== 'object') return undefined;
  const e = error as ErrorLike;
  const status = Number(e.status ?? e.statusCode ?? e.response?.status);
  const code = [e.code, e.error?.code, e.error?.type].map(String).join(' ');
  const message = String(e.message ?? '');
  if (
    status === 401 ||
    /invalid_api_key|authentication_error/i.test(code) ||
    // models.ts when no key is set; Gemini answers a bad key with 400 and this message.
    /API key is not set|API key not valid|invalid API key|incorrect API key/i.test(message)
  ) {
    return 'key';
  }
  if (
    status === 429 ||
    // OpenRouter out of credit.
    status === 402 ||
    /insufficient_quota|rate_limit|RESOURCE_EXHAUSTED/i.test(code) ||
    /quota|rate limit|insufficient credits/i.test(message)
  ) {
    return 'limit';
  }
  if (
    e.name === 'APIConnectionError' ||
    /connection error|failed to fetch|fetch failed|network error|ECONNREFUSED|ENOTFOUND|not on the connected server/i.test(
      message
    )
  ) {
    return 'connection';
  }
  return undefined;
};
