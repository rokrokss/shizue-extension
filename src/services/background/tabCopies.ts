import { STORAGE_TAB_COPIES, STORAGE_TABS_SINCE, SUMMARY_PAGE_TEXT_MAX_CHARS } from '@/config/constants';
import { MAIN_TEXT_EXCLUDE, readPageContent } from '@/lib/mainText';
import { PDF_PAGE_BREAK } from '@/lib/pageLines';
import {
  copiedAddress,
  fromBase64url,
  sealTabCopy,
  TAB_LIST,
  tabCopyName,
  tabsToCopy,
  toBase64url,
  toRead,
  type CopiedTab,
  type KeptCopy,
} from '@/lib/tabCopy';
import { transcriptText, youtubeVideoId } from '@/lib/videoTranscript';
import { debugLog } from '@/logs';
import { putTabCopy } from '@/services/background/brain';
import { readVideoTranscript } from '@/services/background/nativeBridge';
import { readPdf } from '@/services/background/pdfTab';

// While the Shizue app is connected, keeps sealed copies of the open tabs' text on its server for the
// chat on the user's phone (lib/tabCopy.ts): those looked at last, again when they change or are
// looked at again, and off the server once closed.

// A pass soon after something changed, and one every few minutes for the pages that change while they
// show. An alarm starts the worker again where it has stopped; it takes no less than half a minute.
const SOON = 'tab-copies-soon';
const REGULAR = 'tab-copies';
const SOON_MINUTES = 0.5;
const REGULAR_MINUTES = 5;
// A browser that was just opened may still be opening the tabs of last time: what is not open yet is
// not taken for closed.
const SETTLE_MS = 30 * 1000;

interface TabCopies {
  // What the copies are sealed with (lib/tabCopy.ts tabRoot), in base64url.
  root: string;
  kept: Record<string, KeptCopy>;
}

const stored = async () =>
  (await chrome.storage.local.get(STORAGE_TAB_COPIES))[STORAGE_TAB_COPIES] as TabCopies | undefined;

// What everything between the app and this browser is sealed with; undefined while not connected.
export const sealingRoot = async () => {
  const copies = await stored();
  return copies && fromBase64url(copies.root);
};

// The connection may end, or another begin, while a pass runs: what it kept is then of no use.
const save = async (copies: TabCopies) => {
  if ((await stored())?.root !== copies.root) return false;
  await chrome.storage.local.set({ [STORAGE_TAB_COPIES]: copies });
  return true;
};

const digestOf = async (text: string) =>
  toBase64url(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))
  );

// What a tab says: a video's captions, a PDF's text, or the page's main text.
const textOf = async (tabId: number, url: string): Promise<{ text: string; whole?: boolean } | null> => {
  // Not Netflix's: reading them may switch the subtitles of what is being watched.
  if (youtubeVideoId(url) !== null) {
    const transcript = await readVideoTranscript(tabId);
    if (transcript?.captions) return { text: transcriptText(transcript), whole: true };
  }
  const [injection] = await chrome.scripting
    .executeScript({ target: { tabId }, func: readPageContent, args: [MAIN_TEXT_EXCLUDE] })
    .catch(() => []);
  const page = injection?.result;
  if (!page) return null;
  if (page.pdf) {
    // Without an offscreen page (Firefox, Safari) a PDF is not read.
    if (!chrome.offscreen) return null;
    const pdf = await readPdf(page.url, page.title);
    return 'page' in pdf ? { text: pdf.page.text.replaceAll(PDF_PAGE_BREAK, '\n'), whole: true } : null;
  }
  return { text: page.text };
};

const pass = async () => {
  const copies = await stored();
  if (!copies) return;
  const { [STORAGE_TABS_SINCE]: since } = await chrome.storage.session.get(STORAGE_TABS_SINCE);
  if (typeof since !== 'number' || Date.now() - since < SETTLE_MS) {
    if (typeof since !== 'number') await chrome.storage.session.set({ [STORAGE_TABS_SINCE]: Date.now() });
    return soon();
  }
  const root = fromBase64url(copies.root);
  const tabs = await Promise.all(
    tabsToCopy(await chrome.tabs.query({})).map(async (tab) => ({
      tab,
      name: await tabCopyName(root, copiedAddress(tab.url)),
    }))
  );
  for (const { tab, name } of tabs) {
    if (!toRead(tab, copies.kept[name], Date.now())) continue;
    const at = Date.now();
    const read = await textOf(tab.id, tab.url);
    // The tab may have gone on to another page while it was read.
    const now = await chrome.tabs.get(tab.id).catch(() => null);
    if (!read?.text.trim() || !now?.url || copiedAddress(now.url) !== copiedAddress(tab.url)) continue;
    const text = read.text.slice(0, SUMMARY_PAGE_TEXT_MAX_CHARS);
    const digest = await digestOf(text);
    const before = copies.kept[name];
    let none = before?.none;
    if (before?.digest !== digest) {
      const put = await putTabCopy(name, await sealTabCopy(root, name, { text }));
      if (put === 'noPlan') {
        // The server let go of what it kept. The next pass asks again.
        copies.kept = {};
        await save(copies);
        return;
      }
      if (put === 'signedOut') return;
      if (put === 'failed') continue;
      none = put === 'full';
    }
    copies.kept[name] = { digest, at, ...(read.whole ? { whole: true } : {}), ...(none ? { none } : {}) };
    if (!(await save(copies))) return;
  }

  const list: CopiedTab[] = tabs.map(({ tab, name }) => ({
    name,
    title: tab.title ?? '',
    url: tab.url,
    seen: Math.round(tab.lastAccessed ?? 0),
    text: Boolean(copies.kept[name]) && !copies.kept[name].none,
  }));
  const listed = await putTabCopy(
    TAB_LIST,
    await sealTabCopy(root, TAB_LIST, { at: Date.now(), tabs: list })
  );
  if (listed !== 'done') return;
  const open = new Set(tabs.map(({ name }) => name));
  for (const name of Object.keys(copies.kept)) {
    if (open.has(name) || (await putTabCopy(name, null)) !== 'done') continue;
    delete copies.kept[name];
    if (!(await save(copies))) return;
  }
};

// One pass at a time.
let passing: Promise<void> | undefined;
const copyTabs = () => {
  passing ??= pass()
    .catch((error) => debugLog('Copying the tabs failed:', error))
    .finally(() => {
      passing = undefined;
    });
  return passing;
};

const soon = async () => {
  if (!(await stored()) || (await chrome.alarms.get(SOON))) return;
  await chrome.alarms.create(SOON, { delayInMinutes: SOON_MINUTES });
};

const regularly = async () => {
  if (!(await stored()) || (await chrome.alarms.get(REGULAR))) return;
  await chrome.alarms.create(REGULAR, { periodInMinutes: REGULAR_MINUTES });
};

// The app was connected: the tabs open now are copied at once, for a question asked right after.
export const startTabCopies = async (root: string) => {
  const copies: TabCopies = { root, kept: {} };
  await chrome.storage.local.set({ [STORAGE_TAB_COPIES]: copies });
  await chrome.storage.session.set({ [STORAGE_TABS_SINCE]: 0 });
  await regularly();
  void copyTabs();
};

// The connection ended, and the copies on the server with it.
export const stopTabCopies = async () => {
  await chrome.storage.local.remove(STORAGE_TAB_COPIES);
  await chrome.alarms.clear(SOON);
  await chrome.alarms.clear(REGULAR);
};

export const tabCopyListeners = () => {
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === SOON || alarm.name === REGULAR) void copyTabs();
  });
  chrome.tabs.onUpdated.addListener((_tabId, change) => {
    if (change.status === 'complete' || change.url || change.title) void soon();
  });
  chrome.tabs.onActivated.addListener(() => void soon());
  chrome.tabs.onRemoved.addListener(() => void soon());
  // The alarms may be gone after the extension was updated.
  void regularly();
};
