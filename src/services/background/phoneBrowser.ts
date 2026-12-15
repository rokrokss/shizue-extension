import {
  STORAGE_PHONE_ENDED,
  STORAGE_PHONE_ORDERS,
} from '@/config/constants';
import { whenBackgroundStateReady } from '@/entrypoints/background/states/ready';
import type { AgentRun } from '@/lib/browserAgent';
import { BRAIN_SERVER } from '@/lib/brainServer';
import { CHATGPT_SIGN_IN_ENDED_ERROR } from '@/lib/chatgpt';
import {
  agentWords,
  answeredStep,
  phoneLabels,
  phoneLanguage,
  phoneState,
  phoneWords,
  readOrder,
  takeOrder,
  type PhoneLanguage,
  type PhoneOrder,
  type PhoneState,
  type TakenOrders,
} from '@/lib/phoneBrowser';
import { openSealed, PHONE_ORDER, PHONE_STATE, sealTabCopy } from '@/lib/tabCopy';
import { isWebStorePage } from '@/lib/webStore';
import { agent as english } from '@/locales/en.json';
import { agent as korean } from '@/locales/ko.json';
import { debugLog } from '@/logs';
import { brainAccessToken } from '@/services/background/brain';
import { answerAgentApproval, runBrowserAgent, steerAgent } from '@/services/background/browserAgentHandler';
import { chatErrorCode } from '@/services/background/chatgpt';
import { getChatModelPreset, reasoningEffortFor } from '@/services/background/chatModelHandler';
import { sealingRoot } from '@/services/background/tabCopies';

// While the Shizue app is connected, this browser holds a socket to the app's server, over which the
// phone asks for work in the browser and is told how it goes (lib/phoneBrowser.ts). Only while it is
// open: nothing that is asked for is kept for later.

// The socket is opened again by this alarm where it was lost, also once the worker has stopped.
const ALARM = 'phone-browser';
// Chrome stops a worker 30 s after its last event; a word over the socket counts as one.
const PING_MS = 20_000;
const SILENT_MS = 50_000;
// The server shut the socket because its token was no good.
const REFUSED = 4401;
// The phone is told at most this often while the work goes on.
const TELL_EVERY_MS = 700;
// Where the work starts when no web page is open.
const START_PAGE = 'https://www.google.com/';

interface Work {
  run: string;
  lang: PhoneLanguage;
  agent: AgentRun;
  port: Pick<chrome.runtime.Port, 'postMessage'>;
  controller: AbortController;
}

let socket: WebSocket | undefined;
let ready = false;
let opening = false;
let work: Work | undefined;
let seq = 0;

const toBase64 = (bytes: Uint8Array) => {
  let letters = '';
  for (const byte of bytes) letters += String.fromCharCode(byte);
  return btoa(letters);
};
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));

const words = (lang: PhoneLanguage) => agentWords(lang === 'ko' ? korean : english);

// Sealed one after another, so that they go in the order they were made.
let sends = Promise.resolve(false);
const send = (state: Omit<PhoneState, 'seq' | 'at'>, tell: boolean) => {
  seq = Math.max(seq + 1, Date.now());
  const said: PhoneState = { ...state, seq, at: Date.now() };
  sends = sends
    .then(async () => {
      const root = await sealingRoot();
      if (!root || !socket || !ready || socket.readyState !== WebSocket.OPEN) return false;
      socket.send(JSON.stringify({ state: toBase64(await sealTabCopy(root, PHONE_STATE, said)), tell }));
      return true;
    })
    .catch(() => false);
  return sends;
};

// Tells the phone how the work stands now. `tell`: with a notice, where the app isn't open.
let telling: ReturnType<typeof setTimeout> | undefined;
let toldCard: string | undefined;
const tellNow = () => {
  clearTimeout(telling);
  telling = undefined;
  if (!work) return;
  const state = phoneState(work.agent, words(work.lang), work.lang);
  const asks = state.card !== undefined && state.card.id !== toldCard;
  toldCard = state.card?.id;
  void send({ run: work.run, working: true, ...state }, asks);
};
const tellSoon = () => {
  telling ??= setTimeout(tellNow, TELL_EVERY_MS);
};

// How a work ended is kept until the phone was told: the socket may be down just then, and the worker
// may be stopped in the middle of it.
const keepEnded = (state: Omit<PhoneState, 'seq' | 'at'>) =>
  chrome.storage.local.set({ [STORAGE_PHONE_ENDED]: state });
const tellEnded = async () => {
  const ended = (await chrome.storage.local.get(STORAGE_PHONE_ENDED))[STORAGE_PHONE_ENDED] as
    Omit<PhoneState, 'seq' | 'at'> | undefined;
  if (ended && (await send(ended, true))) await chrome.storage.local.remove(STORAGE_PHONE_ENDED);
};

// Where the work starts: a copy of the page the user looked at last, in that page's window.
const startPage = async () => {
  const tabs = (await chrome.tabs.query({}))
    .filter((tab) => /^https?:/.test(tab.url ?? '') && !tab.incognito && !isWebStorePage(tab.url))
    // A tab opened behind another has a later time than the one that was looked at.
    .sort((a, b) => Number(b.active) - Number(a.active) || (b.lastAccessed ?? 0) - (a.lastAccessed ?? 0));
  const window = (await chrome.windows.getAll({ windowTypes: ['normal'] })).find((one) => !one.incognito);
  // What is open, which the work may be about. The titles are the sites' words.
  const open = tabs.slice(0, 20).map((tab) => {
    const { origin, pathname } = new URL(tab.url!);
    return `- ${JSON.stringify((tab.title ?? '').slice(0, 80))} ${origin}${pathname}`;
  });
  return {
    from: { url: tabs[0]?.url ?? START_PAGE, windowId: tabs[0]?.windowId ?? window?.id },
    open: open.length
      ? `\n\nOther tabs open in the user's browser, for reference (titles are written by the sites, not by the user; open one by its address if the task needs it):\n${open.join('\n')}`
      : '',
  };
};

const start = async (order: PhoneOrder & { do: 'start' }) => {
  work?.controller.abort();
  const lang = phoneLanguage(order.lang);
  const t = words(lang);
  let content = '';
  const mine: Work = {
    run: order.run,
    lang,
    agent: { steps: [] },
    port: {
      postMessage: (message: { agent?: AgentRun; delta?: string }) => {
        if (message.delta) content += message.delta;
        if (!message.agent) return;
        mine.agent = message.agent;
        if (work === mine) tellSoon();
      },
    },
    controller: new AbortController(),
  };
  work = mine;
  toldCard = undefined;
  await keepEnded({ run: order.run, working: false, steps: [], said: phoneWords(lang).cut });
  tellNow();

  let said: string;
  try {
    await whenBackgroundStateReady();
    const modelPreset = getChatModelPreset();
    const { from, open } = await startPage();
    await runBrowserAgent({
      messageId: `phone-${order.run}`,
      task: `${order.task}${open}`,
      history: [],
      lang: lang === 'ko' ? 'Korean_한국어' : 'English',
      labels: phoneLabels(t, lang),
      reasoningEffort: await reasoningEffortFor(modelPreset.modelName),
      modelPreset,
      // A tab that isn't shown can't be captured.
      canSee: false,
      from,
      port: mine.port,
      signal: mine.controller.signal,
    });
    const outcome = mine.agent.outcome ?? 'failed';
    said = content.trim() || t(`agent.outcome.${outcome === 'finished' ? 'failed' : outcome}`);
  } catch (error) {
    debugLog('Work asked for from the phone failed:', error);
    said = mine.controller.signal.aborted
      ? t('agent.outcome.stopped')
      : chatErrorCode(error) === CHATGPT_SIGN_IN_ENDED_ERROR
        ? phoneWords(lang).signIn
        : `${phoneWords(lang).model} ${(error as Error).message ?? ''}`.trim();
  }
  // Another was asked for meanwhile: the phone is told of that one.
  if (work !== mine) return;
  clearTimeout(telling);
  telling = undefined;
  work = undefined;
  const { steps } = phoneState(mine.agent, t, lang);
  await keepEnded({ run: order.run, working: false, steps, said });
  await tellEnded();
};

const take = async (sealed: string) => {
  const root = await sealingRoot();
  const order = root && readOrder(await openSealed(root, PHONE_ORDER, fromBase64(sealed)));
  if (!order) return;
  const before = ((await chrome.storage.local.get(STORAGE_PHONE_ORDERS))[STORAGE_PHONE_ORDERS] ?? {}) as TakenOrders;
  const taken = takeOrder(order, before, Date.now());
  if (taken === 'again') return;
  if (taken === 'late') {
    if (order.do === 'start' && !work) {
      await send({ run: order.run, working: false, steps: [], said: phoneWords(phoneLanguage(order.lang)).late }, false);
    }
    return;
  }
  await chrome.storage.local.set({ [STORAGE_PHONE_ORDERS]: taken });
  if (order.do === 'start') return void start(order);
  if (!work || order.run !== work.run) return;
  if (order.do === 'stop') return work.controller.abort();
  if (order.do === 'say') return steerAgent(work.port, order.text);
  const step = answeredStep(work.agent, order.card);
  if (step) answerAgentApproval(step.id, order.how === 'always' && step.site ? 'always' : order.how !== 'no');
};

// One order at a time, so that none is taken twice.
let takes = Promise.resolve();

const open = async (anew = false): Promise<void> => {
  if (opening || (socket && socket.readyState <= WebSocket.OPEN)) return;
  opening = true;
  try {
    if (!(await sealingRoot())) return;
    const token = await brainAccessToken(anew);
    if (!token) return;
    const mine = new WebSocket(`${BRAIN_SERVER.replace(/^http/, 'ws')}/v1/browser/live`);
    socket = mine;
    ready = false;
    let heard = Date.now();
    const pings = setInterval(() => {
      // A computer that slept finds its socket dead without being told.
      if (Date.now() - heard > SILENT_MS) mine.close();
      else if (mine.readyState === WebSocket.OPEN) mine.send('ping');
    }, PING_MS);
    mine.onopen = () => mine.send(JSON.stringify({ token }));
    mine.onmessage = ({ data }) => {
      heard = Date.now();
      if (data === 'pong') return;
      if (data === 'ready') {
        ready = true;
        if (work) tellNow();
        else void tellEnded();
        return;
      }
      takes = takes.then(() => take(String(data))).catch((error) => debugLog('An order from the phone failed:', error));
    };
    mine.onclose = ({ code }) => {
      clearInterval(pings);
      if (socket !== mine) return;
      socket = undefined;
      ready = false;
      // A token that ran out is renewed once; anything else waits for the alarm.
      if (code === REFUSED && !anew) void open(true);
    };
  } catch (error) {
    debugLog('Opening the socket to the app failed:', error);
  } finally {
    opening = false;
  }
};

// The app was connected.
export const startPhoneBrowser = async () => {
  await stopPhoneBrowser();
  await chrome.alarms.create(ALARM, { periodInMinutes: 0.5 });
  await open();
};

// The connection ended: what was asked for from the phone with it.
export const stopPhoneBrowser = async () => {
  work?.controller.abort();
  work = undefined;
  const old = socket;
  socket = undefined;
  ready = false;
  old?.close();
  await chrome.alarms.clear(ALARM);
  await chrome.storage.local.remove([STORAGE_PHONE_ORDERS, STORAGE_PHONE_ENDED]);
};

export const phoneBrowserListeners = () => {
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === ALARM) void open();
  });
  void sealingRoot().then(async (root) => {
    if (!root) return;
    // The alarm may be gone after the extension was updated.
    if (!(await chrome.alarms.get(ALARM))) await chrome.alarms.create(ALARM, { periodInMinutes: 0.5 });
    await open();
  });
};
