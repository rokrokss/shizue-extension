import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { access, mkdtemp, writeFile, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

// No browser package is required. Set CHROME_BIN on hosts with a custom install.
const candidates = [process.env.CHROME_BIN, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
let chrome;
for (const path of candidates) {
  try { await access(path); chrome = path; break; } catch { /* Try the next install. */ }
}

const prelude = `
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
globalThis.fixture = {
  state: { actionType: 'askForSummary', threadId: 'saved', summaryTitle: 'Page', summaryText: 'Body' },
  holdReads: true, reads: [], listeners: new Set(), messageListeners: new Set(),
  summaryReady: false, gates: [], holdAdds: true, adds: [], loads: [], frames: [], streams: [], created: 0,
};
globalThis.chrome = {
  storage: {
    local: {
      get: async key => {
        const value = { [key]: structuredClone(fixture.state) };
        if (fixture.holdReads) await new Promise(resolve => fixture.reads.push(resolve));
        return value;
      },
      set: async values => {
        const oldValue = fixture.state;
        fixture.state = values.GLOBAL_STATE;
        for (const fn of fixture.listeners) fn({ GLOBAL_STATE: { oldValue, newValue: fixture.state } }, 'local');
      },
    },
    onChanged: { addListener: fn => fixture.listeners.add(fn), removeListener: fn => fixture.listeners.delete(fn) },
  },
  runtime: {
    onMessage: { addListener: fn => fixture.messageListeners.add(fn), removeListener: fn => fixture.messageListeners.delete(fn) },
    sendMessage: async message => {
      if (message.action === 'wait_panel_summary') {
        if (!fixture.summaryReady) await new Promise(resolve => fixture.gates.push(resolve));
        return { status: 'success' };
      }
      if (message.action === 'action_load_thread') {
        const snapshot = structuredClone(fixture.rows.get(message.threadId) ?? []);
        return new Promise(resolve => fixture.loads.push({ id: message.threadId, resolve: () => resolve(snapshot) }));
      }
      throw new Error('Unexpected message ' + message.action);
    },
  },
};
`;

const stubs = {
  '@/components/Chat/ChatContainer': `import React, { useLayoutEffect } from 'react';
    export default function Messages(props) {
      const { messages } = props;
      fixture.container = props;
      const text = messages.map(m => m.content).join('|');
      useLayoutEffect(() => { fixture.frames.push(text); }, [text]);
      return React.createElement('div', { 'data-messages': true }, text);
    }`,
  '@/components/Chat/ChatInput': 'export default props => { fixture.input = props; return null; };',
  '@/components/Chat/ChatHead': 'export default props => { fixture.head = props; return null; };',
  '@/components/Chat/ChatGreeting': `import React from 'react'; export default () => React.createElement('div', null, 'GREETING');`,
  '@/components/Parts/Beat': `import React from 'react'; export default () => null; export const Waiting = () => React.createElement('span', null, 'LOADING THREAD');`,
  '@/components/Parts/PanelPage': 'export default () => null;',
  '@/hooks/layout': `export const useThemeValue = () => 'light';`,
  '@/hooks/language': `export const useTranslateTargetLanguageValue = () => 'en';`,
  'react-i18next': `const t = key => key; export const useTranslation = () => ({ t });`,
  'react-router-dom': `const navigate = path => { fixture.navigation = path; }; export const useNavigate = () => navigate;`,
  '@/hooks/chat': `import { atom } from 'jotai';
    import { threadIdAtom } from '@/hooks/global';
    export const chatStatusAtom = atom('idle');
    export const isChatIdle = status => status === 'idle';
    export const isChatWaiting = status => status === 'waiting';
    export const createThreadMessageCountAtom = id => fixture.countAtom(id);
    export const switchThreadAtom = atom(null, (get, set, id) => {
      if (id === get(threadIdAtom)) return;
      set(chatStatusAtom, 'idle');
      set(threadIdAtom, id);
    });`,
  '@/hooks/portStream': 'export const useChromePortStream = () => fixture.stream;',
  '@/lib/indexDB': `export const createThread = async () => { fixture.created++; return 'created'; };
    export const addMessage = async message => {
      if (fixture.holdAdds) await new Promise(resolve => fixture.adds.push(resolve));
      const rows = [...(fixture.rows.get(message.threadId) ?? []), message];
      fixture.rows.set(message.threadId, rows);
      fixture.store.set(fixture.countAtom(message.threadId), rows.length);
    };
    export const loadThread = async id => fixture.rows.get(id) ?? [];
    export const deleteMessagesFrom = async (threadId, id) => {
      const rows = fixture.rows.get(threadId) ?? [];
      const from = rows.findIndex(m => m.id === id);
      if (from >= 0) fixture.rows.set(threadId, rows.slice(0, from));
      fixture.store.set(fixture.countAtom(threadId), fixture.rows.get(threadId).length);
    };
    export const deleteThread = async id => { fixture.rows.delete(id); };
    export const addMessages = async messages => { for (const message of messages) await addMessage(message); };
    export const updateMessage = async (id, changes) => { (fixture.updates ??= []).push([id, changes]); };
    export const touchThread = async () => {};`,
  '@/lib/imageUtils': 'export const convertFilesToBase64Array = async () => [];',
  '@/lib/prompts': `export const getSummarizePageTextPrompt = title => 'SUMMARY ' + title;
    export const getSelectionActionPrompt = () => 'SELECTION';
    export const getDetailedAnalysisPrompt = () => 'DETAILED';`,
  '@/services/chatService': 'export const chatService = { cancelNotStartedMessage: async () => {} };',
};
for (const path of ['@/components/Chat/ThreadListModalContent', '@/components/Chat/TokenUsageModalContent',
  '@/components/Setting/SettingsModal']) {
  stubs[path] = 'export default () => null;';
}

const browserTest = `
import React, { act, StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider, atom, createStore } from 'jotai';
import SidePanelProvider from './src/providers/SidePanelProvider';
import Chat from './src/components/Chat';
import { continueSelectionAtom, threadIdAtom } from './src/hooks/global';
import { chatStatusAtom, switchThreadAtom } from '@/hooks/chat';

const check = (condition, message) => { if (!condition) throw new Error(message); };
const flush = async fn => { await act(async () => { await fn?.(); await new Promise(resolve => setTimeout(resolve, 0)); }); };
const ai = content => ({ role: 'ai', actionType: 'chat', content, done: true });
const human = (id, content) => ({ id, role: 'human', actionType: 'chat', content, done: true });
const humanSummary = { role: 'human', actionType: 'askForSummary', content: 'STALE SUMMARY', done: true };
const host = document.getElementById('root');
const counts = new Map();
fixture.rows = new Map([['saved', [ai('SAVED CHAT')]]]);
fixture.countAtom = id => {
  if (!counts.has(id)) counts.set(id, atom(fixture.rows.get(id)?.length ?? 0));
  return counts.get(id);
};
fixture.stream = {
  startStream: (payload, options) => { fixture.streams.push(payload); fixture.streamOptions = options; },
  startRetryStream: payload => fixture.streams.push(payload),
  cancelStream() {},
};
const resolveLoads = id => {
  const ready = fixture.loads.filter(request => request.id === id);
  fixture.loads = fixture.loads.filter(request => request.id !== id);
  for (const request of ready) request.resolve();
};

async function run() {
  let root = createRoot(host);
  fixture.store = createStore();
  await flush(() => root.render(React.createElement(StrictMode, null,
    React.createElement(Provider, { store: fixture.store },
      React.createElement(SidePanelProvider, { loadingComponent: 'INITIALIZING' }, React.createElement(Chat))))));
  check(host.textContent === 'INITIALIZING', 'Chat appeared before storage hydration');
  check(fixture.loads.length === 0, 'A thread loaded before hydration');
  await flush(() => { fixture.holdReads = false; fixture.reads.splice(0).forEach(resolve => resolve()); });
  check(host.textContent === 'INITIALIZING', 'Chat appeared before summary delivery');
  check(fixture.gates.length > 0, 'Panel never waited for summary delivery');
  await flush(() => { fixture.summaryReady = true; fixture.gates.splice(0).forEach(resolve => resolve()); });
  check(fixture.adds.length === 1, 'Summary was duplicated or was not processed');
  check(host.textContent === 'INITIALIZING', 'Chat appeared before summary message was saved');
  await flush(() => { fixture.holdAdds = false; fixture.adds.splice(0).forEach(resolve => resolve()); });
  check(fixture.created === 1, 'A summary opening a fresh panel must create one new thread');
  check(fixture.loads.length > 0 && fixture.loads.every(load => load.id === 'created'), 'Previous panel thread loaded');
  await flush(() => resolveLoads('created'));
  check(fixture.frames.length > 0 && fixture.frames.every(frame => frame.includes('SUMMARY Page') && !frame.includes('SAVED CHAT')), 'Previous chat flashed before the summary');
  check(fixture.streams.length === 1 && fixture.streams[0].threadId === 'created', 'Summary stream duplicated or used the wrong thread');
  check(fixture.rows.get('saved')[0].content === 'SAVED CHAT', 'Starting a new chat changed saved history');
  await flush(() => root.unmount());

  // Reopen into a new store with a legacy saved selection. It must start blank,
  // while explicitly selecting a history entry in the open panel still works.
  await chrome.storage.local.set({ GLOBAL_STATE: { actionType: 'chat', threadId: 'A' } });
  fixture.rows = new Map([['A', [ai('A CONTENT')]], ['B', [ai('B CONTENT')]]]);
  fixture.frames = []; fixture.loads = []; fixture.streams = []; counts.clear();
  fixture.store = createStore();
  root = createRoot(host);
  await flush(() => root.render(React.createElement(StrictMode, null,
    React.createElement(Provider, { store: fixture.store },
      React.createElement(SidePanelProvider, { loadingComponent: 'INITIALIZING' }, React.createElement(Chat))))));
  check(host.textContent.includes('GREETING'), 'Reopened panel did not start a new chat');
  check(fixture.loads.length === 0 && fixture.frames.length === 0, 'Previous panel conversation flashed on reopening');
  check(fixture.store.get(threadIdAtom) === undefined, 'Reopened panel restored the stored thread');
  await flush(() => fixture.store.set(threadIdAtom, 'A'));
  await flush(() => resolveLoads('A'));
  check(host.textContent.includes('A CONTENT'), 'Initial chat did not load');
  fixture.rows.set('A', [humanSummary]);
  await flush(() => fixture.store.set(fixture.countAtom('A'), 2));
  await flush(() => fixture.store.set(fixture.countAtom('A'), 3));
  const stale = fixture.loads.splice(0);
  check(stale.length === 2, 'New refresh was dropped behind an old read');
  await flush(() => fixture.store.set(threadIdAtom, 'B'));
  check(!host.textContent.includes('A CONTENT'), 'Old chat remained visible under the new selection');
  await flush(() => stale[0].resolve());
  check(!host.textContent.includes('STALE SUMMARY'), 'Old response flashed before new response');
  await flush(() => resolveLoads('B'));
  check(host.textContent.includes('B CONTENT'), 'New chat was not loaded');
  await flush(() => stale[1].resolve());
  check(host.textContent.includes('B CONTENT') && !host.textContent.includes('STALE SUMMARY'), 'Late old response replaced the new chat');
  check(fixture.streams.length === 0, 'An obsolete summary started a stream');

  // Summary in an already-open panel belongs to its current selection, even if
  // the action payload carries a legacy thread from a different panel.
  await flush(() => chrome.storage.local.set({ GLOBAL_STATE: {
    actionType: 'askForSummary', threadId: 'A', summaryTitle: 'Warm panel', summaryText: 'Body',
  } }));
  await flush(() => resolveLoads('B'));
  check(fixture.created === 1, 'Summary in the open panel created an unnecessary thread');
  check(fixture.streams.length === 1 && fixture.streams[0].threadId === 'B', 'Summary ignored the active panel selection');
  check(host.textContent.includes('B CONTENT') && host.textContent.includes('SUMMARY Warm panel'), 'Summary was not appended to the selected conversation');
  await flush(() => fixture.streamOptions.onDone());

  // A detailed analysis asked for under the answer is stored as a summary request of its own, which
  // starts its answer like the first, web sources included.
  check(typeof fixture.streamOptions.onSources === 'function', 'A summary answer drops its web sources');
  await flush(() => fixture.container.onDetailedAnalysis(fixture.container.messages.length - 1, true));
  const detailed = fixture.rows.get('B').at(-1);
  check(detailed.actionType === 'askForSummary' && detailed.summaryMode === 'detailed' && detailed.webSearch &&
    detailed.summaryTitle === 'Warm panel' && detailed.content === 'DETAILED', 'Detailed analysis request was not stored');
  await flush(() => resolveLoads('B'));
  check(fixture.streams.length === 2 && fixture.streams[1].threadId === 'B' &&
    fixture.streams[1].actionType === 'askForSummary', 'Detailed analysis did not start its answer');
  await flush(() => fixture.streamOptions.onDone());
  fixture.rows.get('B').push(ai('DETAILED ANSWER'));

  await flush(() => fixture.store.set(fixture.countAtom('B'), 4));
  await flush(() => fixture.head.onNewChat());
  await flush(() => resolveLoads('B'));
  check(host.textContent.includes('GREETING') && !host.textContent.includes('B CONTENT'), 'A cleared chat reappeared');

  // Leaving a thread mid-answer stops that answer: the input is free again and the new choice shows.
  await flush(() => fixture.store.set(threadIdAtom, 'B'));
  await flush(() => resolveLoads('B'));
  await flush(() => fixture.input.onSubmit('ASKED IN B'));
  check(fixture.input.chatStatus === 'waiting', 'Sending did not start an answer');
  await flush(() => fixture.head.onNewChat());
  check(fixture.input.chatStatus === 'idle', 'A new chat mid-answer kept the input blocked');
  check(host.textContent.includes('GREETING') && !host.textContent.includes('ASKED IN B'), 'A new chat mid-answer kept the old thread');
  await flush(() => fixture.store.set(threadIdAtom, 'B'));
  await flush(() => resolveLoads('B'));
  await flush(() => fixture.input.onSubmit('ASKED AGAIN'));
  check(fixture.input.chatStatus === 'waiting', 'Sending did not start an answer');
  fixture.rows.set('C', [ai('C CONTENT')]);
  await flush(() => fixture.store.set(switchThreadAtom, 'C'));
  check(fixture.input.chatStatus === 'idle', 'Picking a thread mid-answer kept the input blocked');
  await flush(() => resolveLoads('C'));
  check(host.textContent.includes('C CONTENT') && !host.textContent.includes('ASKED AGAIN'), 'The picked thread did not replace the answering one');
  await flush(() => fixture.head.onNewChat());

  // Deleting a sent message deletes it and everything after it, but not while an answer streams.
  // Deleting the first one deletes the chat.
  fixture.rows.set('D', [human('d1', 'FIRST Q'), ai('FIRST A'), human('d2', 'SECOND Q'), ai('SECOND A')]);
  await flush(() => fixture.store.set(threadIdAtom, 'D'));
  await flush(() => resolveLoads('D'));
  await flush(() => fixture.input.onSubmit('ASKED IN D'));
  await flush(() => fixture.container.onDelete(2));
  check(fixture.rows.get('D').length === 5, 'A message was deleted while an answer streamed');
  await flush(() => fixture.streamOptions.onDone());
  await flush(() => fixture.container.onDelete(2));
  check(fixture.rows.get('D').map(m => m.content).join('|') === 'FIRST Q|FIRST A', 'Later messages were not deleted');
  check(host.textContent.includes('FIRST A') && !host.textContent.includes('SECOND Q') &&
    !host.textContent.includes('ASKED IN D'), 'Deleted messages stayed on screen');
  check(fixture.loads.length === 0, 'Deleting reloaded the chat');
  await flush(() => fixture.container.onDelete(0));
  check(!fixture.rows.has('D') && fixture.store.get(threadIdAtom) === undefined &&
    host.textContent.includes('GREETING'), 'Deleting the first message kept the chat');

  // The summary button's request shows at once with its answer's loading dots, in a new chat before
  // the chat is made, and the stored request replaces it without leaving or flashing.
  const summaryStreams = fixture.streams.length;
  fixture.frames = [];
  await flush(() => fixture.input.onSummaryStart({ title: 'Pending page', url: 'https://example.com/p' }));
  check(!host.textContent.includes('GREETING') && host.textContent.includes('SUMMARY Pending page'), 'The summary request did not show at once');
  check(fixture.input.summaryPending && fixture.container.messages.at(-1).role === 'ai' &&
    !fixture.container.messages.at(-1).done, 'The summary request showed without its loading answer');
  check(fixture.streams.length === summaryStreams, 'A summary request started its answer before it was stored');
  await flush(() => chrome.storage.local.set({ GLOBAL_STATE: {
    actionType: 'askForSummary', summaryTitle: 'Pending page', summaryText: 'Body', summaryPageLink: 'https://example.com/p',
  } }));
  check(!host.textContent.includes('LOADING THREAD'), 'The new chat flashed its loading dots under the summary request');
  await flush(() => resolveLoads('created'));
  check(!fixture.input.summaryPending && fixture.container.messages.every(m => !m.pending), 'The stored summary request did not replace the shown one');
  check(fixture.streams.length === summaryStreams + 1, 'The stored summary request did not start its answer');
  check(fixture.frames.length > 0 && fixture.frames.every(frame => frame.includes('SUMMARY Pending page')), 'The summary request left before its stored one came');
  await flush(() => fixture.streamOptions.onDone());

  // A page that can't be read takes its request off again.
  await flush(() => fixture.input.onSummaryStart({ title: 'Unreadable', url: 'https://example.com/u' }));
  await flush(() => fixture.input.onSummaryFailed());
  check(!fixture.input.summaryPending && !host.textContent.includes('SUMMARY Unreadable'), 'A failed summary request stayed on screen');
  await flush(() => fixture.head.onNewChat());

  // A selection toolbar card continued in chat comes in as its question and answer together, in a
  // new chat, and the answer the card already has is not asked for again.
  const cardStreams = fixture.streams.length;
  const threadsBefore = fixture.created;
  await flush(() => chrome.storage.local.set({ GLOBAL_STATE: {
    actionType: 'selectionCard', selectionText: 'REM sleep', summaryTitle: 'Card page', summaryPageLink: 'https://example.com/c',
    selectionCard: { task: 'explain', answer: 'CARD ANSWER' },
  } }));
  await flush(() => resolveLoads('created'));
  const [cardQuestion, cardAnswer] = fixture.rows.get('created').slice(-2);
  check(fixture.created === threadsBefore + 1 && cardQuestion.role === 'human' && cardQuestion.actionType === 'explainSelection' &&
    cardQuestion.selectionText === 'REM sleep' && cardAnswer.role === 'ai' && cardAnswer.content === 'CARD ANSWER' &&
    cardAnswer.createdAt > cardQuestion.createdAt, 'A selection card did not come in as its question and answer');
  check(host.textContent.includes('SELECTION|CARD ANSWER'), 'The selection card did not show in the chat');
  check(fixture.streams.length === cardStreams, 'A selection card asked for its answer again');
  // Opening a selection in the side panel hands it to the chat box as pasted text.
  await flush(() => chrome.storage.local.set({ GLOBAL_STATE: { actionType: 'attachSelection', selectionText: 'PASTED PART' } }));
  check(fixture.store.get(continueSelectionAtom) === 'PASTED PART', 'The selection did not reach the chat box');
  check(fixture.streams.length === cardStreams, 'Attaching a selection started an answer');
  // Search my Shizue brain runs once the question shows in the chat, as a web search does: the
  // answer's place says so, and the model is asked with what was found.
  await flush(() => fixture.head.onNewChat());
  const brainStreams = fixture.streams.length;
  const brainLines = { title: 'BRAIN LINES', url: '', text: 'LINE', brain: true };
  let foundInBrain;
  const searchBrain = () => new Promise(resolve => { foundInBrain = resolve; });
  const askBrain = text => flush(() => { void fixture.input.onSubmit(text, undefined, undefined, false, undefined, false, false, searchBrain); });
  await askBrain('ASKED MY BRAIN');
  check(host.textContent.includes('ASKED MY BRAIN'), 'The question waited for the brain search before it showed');
  check(fixture.container.messages.at(-1).role === 'ai' && fixture.container.messages.at(-1).searchingBrain === true,
    'The answer does not say the brain is being searched');
  check(fixture.streams.length === brainStreams, 'The model was asked before the brain was searched');
  await flush(() => foundInBrain(brainLines));
  const [askedBrain, brainAnswer] = fixture.container.messages.slice(-2);
  check(askedBrain.attachments?.length === 1 && askedBrain.attachments[0].brain, 'The brain lines were not added to the question');
  check(fixture.updates?.some(([id, changes]) => id === askedBrain.id && changes.attachments?.[0]?.brain),
    'The brain lines were not stored with the question, where the model reads it');
  check(!brainAnswer.searchingBrain && fixture.streams.length === brainStreams + 1, 'The answer did not start once the brain was searched');
  await flush(() => fixture.streamOptions.onDone());
  // Stopped while the brain is searched, the question is not sent.
  await askBrain('STOPPED SEARCH');
  await flush(() => fixture.input.onCancel());
  await flush(() => foundInBrain(brainLines));
  check(fixture.streams.length === brainStreams + 1 && fixture.input.chatStatus === 'idle' &&
    !fixture.container.messages.at(-1).searchingBrain, 'A stopped brain search still asked the model');
  // And so is one whose chat was left for a new one.
  await askBrain('LEFT SEARCH');
  await flush(() => fixture.head.onNewChat());
  await flush(() => foundInBrain(brainLines));
  check(fixture.streams.length === brainStreams + 1 && host.textContent.includes('GREETING'), 'A brain search of a chat that was left still asked the model');

  await flush(() => fixture.head.onNewChat());
  const streams = fixture.streams.length;

  await flush(() => fixture.store.set(threadIdAtom, 'A'));
  await flush(() => root.unmount());
  await flush(() => resolveLoads('A'));
  check(fixture.streams.length === streams, 'An unmounted chat started a summary stream');
  check(fixture.store.get(chatStatusAtom) === 'idle', 'Stale response changed chat status');
  document.body.dataset.result = 'passed';
  document.getElementById('result').textContent = 'PASS: fresh panel selection, hydration, summary preparation, current-panel summary, detailed analysis, deleting from a message, summary request shown at once, selection card handoff, StrictMode, stale replies, clearing, leaving mid-answer, unmount';
}
run().catch(error => {
  document.body.dataset.result = 'failed';
  document.getElementById('result').textContent = error.stack;
});
`;

test('React panel renders only the selected chat through delayed hydration and out-of-order replies',
  { skip: !chrome && 'Chrome unavailable; set CHROME_BIN', timeout: 60000 }, async () => {
    const directory = await mkdtemp(join(tmpdir(), 'shizue-panel-ui-'));
    try {
      const result = await build({ stdin: { contents: browserTest, resolveDir: fileURLToPath(new URL('..', import.meta.url)), loader: 'tsx' },
        bundle: true, platform: 'browser', format: 'iife', write: false, logLevel: 'silent',
        banner: { js: prelude }, define: { 'process.env.NODE_ENV': '"development"' },
        plugins: [{ name: 'fixture', setup(builder) {
          builder.onResolve({ filter: /.*/ }, ({ path }) => path in stubs ? { path, namespace: 'fixture' } : undefined);
          builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: stubs[path], loader: 'tsx',
            resolveDir: fileURLToPath(new URL('..', import.meta.url)) }));
          // The logo among the symbols (Parts/Icon), drawn as nothing.
          builder.onLoad({ filter: /\.svg$/ }, () => ({ contents: 'export default () => null;' }));
        } }],
      });
      await writeFile(join(directory, 'test.js'), result.outputFiles[0].text);
      const html = join(directory, 'test.html');
      await writeFile(html, '<!doctype html><html><body><div id="root"></div><pre id="result">RUNNING</pre><script src="test.js"></script></body></html>');
      const { stdout } = await promisify(execFile)(chrome, ['--headless=new', '--disable-gpu', '--no-first-run',
        '--no-default-browser-check', '--disable-background-networking', '--user-data-dir=' + join(directory, 'profile'),
        '--dump-dom', '--virtual-time-budget=10000', pathToFileURL(html).href], { timeout: 45000, maxBuffer: 1024 * 1024 });
      assert.match(stdout, /data-result="passed"/, stdout);
    } finally {
      await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });
