import {
  STORAGE_BRAIN_CONNECTION,
  STORAGE_BRAIN_CREDENTIALS,
} from '@/config/constants';
import {
  BrainClient,
  brainCallbackCode,
  type BrainConnection,
  type BrainPending,
  type BrainRead,
  type BrainTalkRead,
  type BrainTokens,
} from '@/lib/brain';
import { BRAIN_SERVER } from '@/lib/brainServer';
import { debugLog } from '@/logs';
import { startPhoneBrowser, stopPhoneBrowser } from '@/services/background/phoneBrowser';
import { startTabCopies, stopTabCopies } from '@/services/background/tabCopies';

// The Shizue app's server, which the extension reads the app's brain from (lib/brain.ts). The tokens
// stay in the background: the panel sees only whether it is connected.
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
      await stopTabCopies();
      await stopPhoneBrowser();
      await published({ connected: false });
    }
  },
});

// Opens the connect page (entrypoints/app-connect), or goes back to the one that is open: the user
// may be typing its code into the app.
export const connectBrain = async () => {
  const url = chrome.runtime.getURL('/app-connect.html');
  const [open] = await chrome.tabs.query({ url });
  if (open?.id === undefined) await chrome.tabs.create({ url });
  else await chrome.tabs.update(open.id, { active: true });
};

// The app allowed the connect page: the tokens are taken with the code in the address the server
// sends it to, and the copies of the open tabs start, sealed with what the page made of its code.
// One connection reads the app and is read by it.
export const brainAllowed = async (address: string, pending: BrainPending, root: string) => {
  const code = brainCallbackCode(address, BRAIN_SERVER, pending, Date.now());
  if (!code) return false;
  try {
    await client.connect(code, pending);
    await startTabCopies(root);
    await startPhoneBrowser();
    await published({ connected: true });
    return true;
  } catch (error) {
    debugLog('Brain connect failed:', error);
    return false;
  }
};

export const brainAccessToken = (anew?: boolean) => client.accessToken(anew);

export const putTabCopy = (name: string, sealed: Uint8Array | null) =>
  client.tabCopy(name, sealed);

export const disconnectBrain = () => client.disconnect();

// What the app holds for a question's search terms, looking `days` back (0: any time).
export const readBrain = (queries: string[], days: number): Promise<BrainRead> =>
  client.found(queries, days);

// The whole conversation a note was written from, up to `most` letters.
export const readBrainConversation = (note: string, most: number): Promise<BrainTalkRead> =>
  client.conversation(note, most);
