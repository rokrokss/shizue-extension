export const CHATGPT_SETTINGS_MESSAGE = 'chatgpt_settings';
export const CHATGPT_CALLBACK_MESSAGE = 'chatgpt_callback';
export const CHATGPT_REQUEST_TIMEOUTS = {
  status: 10_000,
  signIn: 240_000,
  signOut: 120_000,
};

export interface ChatGPTConnection {
  connected: boolean;
  activeId: string | null;
  accounts: { id: string; label: string; connected: boolean }[];
  models: { id: string; label: string }[];
  errorCode?: string;
  revocationPending?: boolean;
}

export const disconnectedChatGPT: ChatGPTConnection = {
  connected: false, activeId: null, accounts: [], models: [],
};

export interface ChatGPTSettingsResult extends ChatGPTConnection {
  // Computed by the extension after explicit logout; not persisted as account state.
  requiresOnboarding?: boolean;
}

// Codes for a sign-in OpenAI ended (expired, revoked, or disconnected in ChatGPT settings), which
// only signing in again restores. The refresh errors are OpenAI's "Refresh errors" (as in recly).
const SIGN_IN_ENDED = new Set([
  'invalid_grant', 'invalid_token', 'login_required', 'missing_plan_scope', 'http_401',
  'invalid_refresh_token', 'token_expired', 'refresh_token_expired', 'refresh_token_invalidated', 'refresh_token_reused',
]);
export const chatGPTSignInEnded = (code: unknown): boolean => typeof code === 'string' && SIGN_IN_ENDED.has(code);

// A chat answer's errorCode when its ChatGPT sign-in ended; the chat shows it in the user's language.
export const CHATGPT_SIGN_IN_ENDED_ERROR = 'chatgpt_sign_in_ended';

export const chatGPTNeedsSignIn = (connection: ChatGPTConnection): boolean =>
  Boolean(connection.activeId && !connection.connected && chatGPTSignInEnded(connection.errorCode));

export type ChatGPTSettingsOperation = 'status' | 'signIn' | 'signOut';
export class ChatGPTSettingsError extends Error {
  constructor(public code: string, message: string) { super(message); }
}

export async function chatGPTSettings(operation: ChatGPTSettingsOperation, accountId?: string): Promise<ChatGPTSettingsResult> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const response = await Promise.race([
      chrome.runtime.sendMessage({ action: CHATGPT_SETTINGS_MESSAGE, operation, accountId }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new ChatGPTSettingsError('request_timeout', 'ChatGPT request timed out. Try again.')), CHATGPT_REQUEST_TIMEOUTS[operation] + 5_000);
      }),
    ]);
    if (!response?.success) throw new ChatGPTSettingsError(response?.errorCode || 'connection_failed', response?.error || 'ChatGPT connection failed.');
    return response.connection;
  } finally { clearTimeout(timer); }
}
