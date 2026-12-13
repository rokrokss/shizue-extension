import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { access, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const candidates = [process.env.CHROME_BIN, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
let chrome;
for (const path of candidates) {
  try { await access(path); chrome = path; break; } catch { /* Try the next install. */ }
}

// The chat is drawn with the side panel's own stylesheet, so its folds, cards and scroll box have
// their real sizes. It comes from the last `pnpm build`.
const assets = fileURLToPath(new URL('../dist/chrome-mv3/assets/', import.meta.url));
const stylesheet = await readdir(assets).then(
  (names) => names.find((name) => /^sidepanel-.*\.css$/.test(name)),
  () => undefined
);

const prelude = `
globalThis.fixture = { rows: [] };
const listeners = { addListener() {}, removeListener() {} };
const area = { get: async () => ({}), set: async () => {}, remove: async () => {} };
globalThis.chrome = {
  storage: { local: area, session: area, onChanged: listeners },
  runtime: {
    onMessage: listeners,
    sendMessage: async (message) =>
      message.action === 'action_load_thread' ? structuredClone(fixture.rows) : undefined,
    getURL: (path) => path,
  },
  tabs: { query: async () => [], update: async () => null },
  windows: { update: async () => {} },
};
`;

const stubs = {
  '@/hooks/portStream': 'export const useChromePortStream = () => fixture.stream;',
  '@/components/Chat/ChatInput': `import React from 'react';
    export default (props) => { fixture.input = props; return React.createElement('div', { style: { height: '96px' } }); };`,
  '@/components/Chat/ChatHead': `import React from 'react';
    export default () => React.createElement('div', { style: { height: '44px' } });`,
  '@/components/Chat/ChatGreeting': `import React from 'react';
    export default () => React.createElement('div', { className: 'sz:min-h-full', 'data-greeting': true }, 'GREETING');`,
  '@/components/Character/CharacterPickChat': `import React from 'react';
    export const characterCount = 6;
    export default () => React.createElement('div', { style: { width: '28px', height: '28px', flex: 'none' } });`,
  '@/components/Parts/Icon': `import React from 'react';
    export default ({ size = 16 }) => React.createElement('span', { style: { display: 'inline-block', width: size + 'px', height: size + 'px' } });`,
  'react-i18next': `const t = (key) => key; export const useTranslation = () => ({ t, i18n: { language: 'en' } });`,
  '@/hooks/chat': `import { atom } from 'jotai';
    import { threadIdAtom } from '@/hooks/global';
    export const chatStatusAtom = atom('idle');
    export const isChatIdle = (status) => status === 'idle';
    export const isChatWaiting = (status) => status === 'waiting';
    const count = atom(0);
    export const createThreadMessageCountAtom = () => count;
    export const switchThreadAtom = atom(null, (get, set, id) => { set(threadIdAtom, id); });`,
  '@/hooks/models': `export const useChatGPTConnectionValue = () => ({ connected: false });
    export const useChatModel = () => ['gpt', () => {}];`,
  '@/hooks/autoMemory': 'export const useAutoMemoryValue = () => ({ enabled: false });',
  '@/lib/indexDB': `export const createThread = async () => 'T';
    export const addMessage = async () => {};
    export const touchThread = async () => {};
    export const deleteThread = async () => {};
    export const deleteMessagesFrom = async () => {};
    export const updateMessage = async () => {};
    export const db = { messages: { update: async () => {} } };`,
  '@/services/chatService': `export const chatService = { cancelNotStartedMessage: async () => {}, suggestQuestions: async () => [] };`,
};
for (const path of ['@/components/Parts/PanelPage', '@/components/Setting/SettingsModal',
  '@/components/Chat/ThreadListModalContent', '@/components/FormFill/FormFillCard']) {
  stubs[path] = 'export default () => null;';
}

// Each check looks at what the reader sees after the chat has drawn and gone quiet, with no update
// coming after it to make up for a scroll that went to where the end used to be.
const browserTest = `
import React, { Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { Provider, createStore } from 'jotai';
import Chat from './src/components/Chat';
import { threadIdAtom } from './src/hooks/global';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const failures = [];
const check = (ok, message) => { if (!ok) failures.push(message); };
const words = (i) => 'Part ' + i + ': ' + 'the rabbit kept walking along the narrow path by the river '.repeat(3);
const answer = (n) => Array.from({ length: n }, (_, i) => words(i)).join('\\n\\n');
fixture.rows = [
  { id: 'q1', role: 'human', actionType: 'chat', content: 'First question', done: true },
  { role: 'ai', actionType: 'chat', content: answer(8), done: true },
  { id: 'q2', role: 'human', actionType: 'chat', content: 'Second question', done: true },
  { role: 'ai', actionType: 'chat', content: answer(8), done: true },
];
fixture.stream = {
  startStream: (payload, options) => { fixture.options = options; },
  startRetryStream: (payload, options) => { fixture.options = options; },
  cancelStream() {},
  answerAgentApproval() {},
  steerAgent() {},
};

async function run() {
  // The chat follows its end with a ResizeObserver: make sure this browser answers it here.
  const probe = document.createElement('div');
  document.body.append(probe);
  let resized = 0;
  const observer = new ResizeObserver(() => resized++);
  observer.observe(probe);
  await wait(50);
  probe.style.height = '40px';
  await wait(50);
  observer.disconnect();
  probe.remove();
  if (resized < 2) throw new Error('ResizeObserver did not answer in this browser');

  const store = createStore();
  createRoot(document.getElementById('root')).render(React.createElement(Provider, { store },
    React.createElement(Suspense, { fallback: null }, React.createElement(Chat))));
  await wait(200);
  // The greeting of an empty chat fills the chat's height, to stand in its middle.
  const greeting = document.querySelector('[data-greeting]');
  const empty = document.querySelector('.sz-chat-main');
  check(greeting && Math.abs(greeting.getBoundingClientRect().height - empty.clientHeight) < 2,
    'The greeting does not fill the chat: ' + (greeting && Math.round(greeting.getBoundingClientRect().height)) + ' of ' + empty?.clientHeight);
  store.set(threadIdAtom, 'T');
  await wait(2500);
  const box = document.querySelector('.sz-chat-main');
  if (!box || box.scrollHeight < box.clientHeight + 300) {
    throw new Error('The chat does not overflow its box: ' + (box ? box.scrollHeight + ' in ' + box.clientHeight : 'no box'));
  }
  const below = () => Math.round(box.scrollHeight - box.scrollTop - box.clientHeight);
  // While words show, the chat grows in a task and is kept at its end when the frame is drawn, so a
  // check between the two would see a line the reader never does. This observer, made after the
  // chat's own, reads what is drawn right after the chat has answered each growth.
  let drawnBelow = 0;
  new ResizeObserver(() => { drawnBelow = below(); }).observe(box.firstElementChild);
  const ask = async (text, agent) => {
    await fixture.input.onSubmit(text, undefined, undefined, false, undefined, agent);
    await wait(100);
  };
  const stream = async (from, to) => {
    for (let i = from; i < to; i++) {
      fixture.options.onDelta(words(i) + '\\n\\n');
      await wait(120);
    }
  };
  check(below() < 2, 'An opened chat did not show its end: ' + below() + 'px below');

  // The browser agent's approval card comes alone, after a pause.
  await ask('Buy the book', true);
  const search = { id: 's1', action: { kind: 'click' }, target: 'Search', status: 'running' };
  fixture.options.onAgent({ host: 'shop.example', steps: [search] });
  await wait(1000);
  const buy = { id: 's2', action: { kind: 'click' }, target: 'Buy now', status: 'awaiting', approval: true };
  fixture.options.onAgent({ host: 'shop.example', steps: [{ ...search, status: 'done' }, buy] });
  await wait(1000);
  check(below() < 2, 'The approval card stayed under the chat\\'s end: ' + below() + 'px below');
  fixture.options.onAgent({ host: 'shop.example', outcome: 'finished', steps: [{ ...search, status: 'done' }, { ...buy, status: 'done' }] });
  fixture.options.onDelta('Bought it.');
  fixture.options.onDone();
  await wait(1600);

  // An answer with thinking: followed while it streams, left alone while the reader reads above,
  // followed again once they are back at the end.
  await ask('Tell me a long story');
  fixture.options.onReasoning('Thinking about how the story goes. '.repeat(30));
  await wait(300);
  fixture.options.onThinkingMs(4000);
  await stream(0, 6);
  await wait(400);
  check(drawnBelow < 2, 'A streaming answer left its end ' + drawnBelow + 'px below');
  // A turn up over the thinking, which scrolls on its own, doesn't move the chat or stop following.
  box.querySelector('.sz-thinking-body').dispatchEvent(new WheelEvent('wheel', { deltaY: -40, bubbles: true }));
  await wait(100);
  await stream(6, 7);
  await wait(400);
  check(drawnBelow < 2, 'A turn up over the thinking stopped following: ' + drawnBelow + 'px below');
  // A small turn up, as a trackpad gives, is the reader's too.
  const scrollUp = (px) => {
    box.dispatchEvent(new WheelEvent('wheel', { deltaY: -px, bubbles: true }));
    box.scrollTop -= px;
  };
  scrollUp(5);
  await wait(100);
  const nudgedAt = box.scrollTop;
  await stream(7, 9);
  await wait(400);
  check(Math.abs(box.scrollTop - nudgedAt) < 2, 'A small scroll up was taken back: ' + nudgedAt + ' to ' + box.scrollTop);
  scrollUp(300);
  await wait(100);
  const readingAt = box.scrollTop;
  await stream(9, 11);
  await wait(400);
  check(Math.abs(box.scrollTop - readingAt) < 2, 'The chat moved while the reader read above: ' + readingAt + ' to ' + box.scrollTop);
  box.scrollTop = box.scrollHeight;
  await wait(100);
  await stream(11, 15);
  await wait(400);
  check(drawnBelow < 2, 'Following did not come back at the end: ' + drawnBelow + 'px below');
  fixture.options.onDone();
  await wait(1600);
  check(below() < 2, 'A finished answer left its end ' + below() + 'px below');

  // Opening the thinking of a short last answer, in view at the end, leaves it where it is.
  await ask('A short one');
  fixture.options.onReasoning('Thinking about a short answer. '.repeat(30));
  await wait(300);
  fixture.options.onThinkingMs(2000);
  fixture.options.onDelta('Short answer.');
  await wait(200);
  fixture.options.onDone();
  await wait(1600);
  const toggles = box.querySelectorAll('.sz-thinking > button[aria-expanded]');
  const toggle = toggles[toggles.length - 1];
  const top = () => Math.round(toggle.getBoundingClientRect().top);
  const shown = top();
  check(below() < 2 && shown > box.getBoundingClientRect().top, 'The short answer\\'s thinking was not in view at the end');
  toggle.click();
  await wait(800);
  check(toggle.getAttribute('aria-expanded') === 'true', 'The thinking did not open');
  check(Math.abs(top() - shown) < 2, 'Opening the thinking moved it on screen: ' + shown + ' to ' + top());

  // An error that comes alone, after a pause, before any word.
  box.scrollTop = box.scrollHeight;
  await wait(100);
  await ask('One more');
  await wait(1000);
  fixture.options.onError('The server did not answer');
  await wait(800);
  check(below() < 2, 'The error and its Retry stayed under the chat\\'s end: ' + below() + 'px below');

  // Retrying follows the new answer as it streams.
  const retry = [...box.querySelectorAll('button')].find((button) => button.textContent === 'chat.retry');
  retry.click();
  await wait(100);
  await stream(0, 8);
  await wait(400);
  check(drawnBelow < 2, 'A retried answer left its end ' + drawnBelow + 'px below while streaming');
  fixture.options.onDone();
  await wait(1600);

  // A question sent while reading above brings the chat to its end before any word comes.
  scrollUp(600);
  await wait(100);
  await ask('Last question');
  await wait(300);
  check(below() < 2, 'A question sent from above stayed under the chat\\'s end: ' + below() + 'px below');

  if (failures.length) throw new Error(failures.join('\\n'));
  document.body.dataset.result = 'passed';
}
run().catch((error) => {
  document.body.dataset.result = 'failed';
  document.getElementById('result').textContent = error.message;
});
`;

test('The chat keeps its end in view whatever comes, and stays put while the reader reads',
  { skip: (!chrome && 'Chrome unavailable; set CHROME_BIN') || (!stylesheet && 'Run pnpm build first'), timeout: 60000 },
  async () => {
    const directory = await mkdtemp(join(tmpdir(), 'shizue-panel-scroll-'));
    let browser;
    try {
      const bundle = await build({
        stdin: { contents: browserTest, resolveDir: fileURLToPath(new URL('..', import.meta.url)), loader: 'tsx' },
        bundle: true, platform: 'browser', format: 'iife', write: false, logLevel: 'silent',
        banner: { js: prelude }, define: { 'process.env.NODE_ENV': '"development"', 'import.meta.env': '{}' },
        loader: { '.css': 'empty', '.png': 'empty', '.svg': 'empty', '.woff2': 'empty' },
        plugins: [{ name: 'fixture', setup(builder) {
          builder.onResolve({ filter: /.*/ }, ({ path }) => path in stubs ? { path, namespace: 'fixture' } : undefined);
          builder.onLoad({ filter: /.*/, namespace: 'fixture' }, ({ path }) => ({ contents: stubs[path], loader: 'tsx',
            resolveDir: fileURLToPath(new URL('..', import.meta.url)) }));
        } }],
      });
      await writeFile(join(directory, 'test.js'), bundle.outputFiles[0].text);
      const html = join(directory, 'test.html');
      await writeFile(html, '<!doctype html><html><head><link rel="stylesheet" href="' +
        pathToFileURL(join(assets, stylesheet)).href + '"></head><body style="margin:0">' +
        '<div id="root" style="width:360px;height:560px"></div><pre id="result">RUNNING</pre>' +
        '<script src="test.js"></script></body></html>');
      // In real time: under --virtual-time-budget Chrome draws no frames, and a ResizeObserver never
      // answers.
      const profile = join(directory, 'profile');
      browser = spawn(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
        '--disable-background-networking', '--mute-audio', '--user-data-dir=' + profile,
        '--remote-debugging-port=0', 'about:blank'], { stdio: 'ignore' });
      let port;
      for (let n = 0; n < 200 && !port; n++) {
        port = await readFile(join(profile, 'DevToolsActivePort'), 'utf8').then((text) => text.split('\n')[0], () => null);
        if (!port) await delay(50);
      }
      assert.ok(port, 'Chrome did not start');
      const page = await fetch(`http://127.0.0.1:${port}/json/new?${pathToFileURL(html).href}`, { method: 'PUT' })
        .then((response) => response.json());
      const socket = new WebSocket(page.webSocketDebuggerUrl);
      await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }));
      const replies = new Map();
      socket.addEventListener('message', (event) => {
        const reply = JSON.parse(event.data);
        replies.get(reply.id)?.(reply);
      });
      let serial = 0;
      const read = (expression) => new Promise((resolve) => {
        const id = ++serial;
        replies.set(id, (reply) => resolve(reply.result?.result?.value));
        socket.send(JSON.stringify({ id, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
      });
      let result = 'RUNNING';
      for (let n = 0; n < 900 && result === 'RUNNING'; n++) {
        await delay(50);
        result = (await read('document.body.dataset.result')) ?? 'RUNNING';
      }
      const outcome = await read('document.getElementById("result").textContent');
      socket.close();
      assert.equal(result, 'passed', outcome);
    } finally {
      browser?.kill('SIGKILL');
      await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });
