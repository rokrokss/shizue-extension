import {
  STORAGE_BRAIN_CONNECTION,
  STORAGE_BRAIN_CREDENTIALS,
  STORAGE_BRAIN_PENDING,
} from '@/config/constants';
import {
  BrainClient,
  brainAuthorizeUrl,
  brainBackUrl,
  brainCallbackCode,
  newBrainPending,
  type BrainConnection,
  type BrainPending,
  type BrainRead,
  type BrainTalkRead,
  type BrainTokens,
} from '@/lib/brain';
import { debugLog } from '@/logs';

// The Shizue app's server, which the extension reads the app's brain from (lib/brain.ts). The tokens
// stay in the background: the panel sees only whether it is connected.
const BRAIN_SERVER = (import.meta.env.WXT_BRAIN_SERVER || 'https://api.shizue.ai').replace(
  /\/+$/,
  ''
);

const published = (connection: BrainConnection) =>
  chrome.storage.local.set({ [STORAGE_BRAIN_CONNECTION]: connection });

const client = new BrainClient(BRAIN_SERVER, {
  get: async () =>
    (await chrome.storage.local.get(STORAGE_BRAIN_CREDENTIALS))[STORAGE_BRAIN_CREDENTIALS] as
      BrainTokens | undefined,
  set: async (tokens) => {
    if (tokens) {
      await chrome.storage.local.set({ [STORAGE_BRAIN_CREDENTIALS]: tokens });
    } else {
      await chrome.storage.local.remove(STORAGE_BRAIN_CREDENTIALS);
      // Forgotten because the connection ended, here or from the app.
      await published({ connected: false });
    }
  },
});

// Opens the server's connect page, where the user allows the extension in the Shizue app. The
// sign-in waits in session storage: the worker may stop before the user has allowed it.
export const connectBrain = async () => {
  const pending = newBrainPending(Date.now());
  await chrome.storage.session.set({ [STORAGE_BRAIN_PENDING]: pending });
  await chrome.tabs.create({ url: await brainAuthorizeUrl(BRAIN_SERVER, pending) });
};

export const disconnectBrain = async () => {
  await chrome.storage.session.remove(STORAGE_BRAIN_PENDING);
  await client.disconnect();
};

// What the app holds for a question's search terms, looking `days` back (0: any time).
export const readBrain = (queries: string[], days: number): Promise<BrainRead> =>
  client.found(queries, days);

// The whole conversation a note was written from, up to `most` letters.
export const readBrainConversation = (note: string, most: number): Promise<BrainTalkRead> =>
  client.conversation(note, most);

// The connect page goes back to a page of the server's once the app allowed it. Its address carries
// the code: the tokens are taken with it and the tab is closed.
const onTabUpdated = async (tabId: number, address: string) => {
  const { [STORAGE_BRAIN_PENDING]: pending } = (await chrome.storage.session.get(
    STORAGE_BRAIN_PENDING
  )) as { [STORAGE_BRAIN_PENDING]?: BrainPending };
  const code = brainCallbackCode(address, BRAIN_SERVER, pending, Date.now());
  if (!code || !pending) return;
  // One code, one try: a reload of the page finds no sign-in open.
  await chrome.storage.session.remove(STORAGE_BRAIN_PENDING);
  try {
    await client.connect(code, pending);
    await published({ connected: true });
    await chrome.tabs.remove(tabId).catch(() => {});
  } catch (error) {
    // The tab stays: its page says to connect again from the settings.
    debugLog('Brain connect failed:', error);
  }
};

export const brainListeners = () => {
  const back = brainBackUrl(BRAIN_SERVER);
  chrome.tabs.onUpdated.addListener((tabId, change) => {
    if (change.url?.startsWith(`${back}?`)) void onTabUpdated(tabId, change.url);
  });
};
