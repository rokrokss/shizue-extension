import test from 'node:test';
import assert from 'node:assert/strict';
import { access, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { performAction } from '../src/lib/browserAgentPage.ts';

const candidates = [process.env.CHROME_BIN, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
let chrome;
for (const path of candidates) {
  try { await access(path); chrome = path; break; } catch { /* Try the next install. */ }
}

// What execCommand writes and which events it sends are a real browser's. The function goes in as
// its own source alone, as chrome.scripting injects it.
const browserTest = `
const performAction = ${performAction};
const check = (ok, message) => { if (!ok) throw new Error(message); };
const equal = (actual, expected, message) =>
  check(JSON.stringify(actual) === JSON.stringify(expected), message + ': ' + JSON.stringify(actual) + ' is not ' + JSON.stringify(expected));
const page = document.getElementById('page');
const show = (html) => { page.innerHTML = html; return page.querySelector('#field'); };
const type = async (field, text, submit) => {
  globalThis.__shizueAgentRefs = new Map([[1, field]]);
  equal(await performAction({ kind: 'type', ref: 1, text, submit }), { ok: true }, 'result');
};
// Writes only what the events of typing and pasting bring it, as Slate does (Discord's message
// field), and sends what its page last heard from it, a moment after it is written.
const ownEditor = (value) => {
  const field = show('<div id="field" contenteditable="true"><p></p></div>');
  const editor = { field, value, brought: [], sent: [] };
  field.firstChild.textContent = value;
  const write = (text) => {
    field.firstChild.textContent = text;
    setTimeout(() => { editor.value = text; });
  };
  field.addEventListener('beforeinput', (event) => {
    event.preventDefault();
    const [range] = event.getTargetRanges();
    editor.brought.push([event.inputType, event.data, range.startContainer === field && range.endOffset === 1]);
    if (event.data) write(event.data);
    else if (event.inputType.startsWith('delete')) write('');
  });
  field.addEventListener('paste', (event) => {
    event.preventDefault();
    const text = event.clipboardData.getData('text/plain');
    editor.brought.push(['paste', text]);
    write(text);
  });
  field.addEventListener('keydown', (event) => { if (event.key === 'Enter') editor.sent.push(editor.value); });
  return editor;
};
// Writes what it is pasted and what its keys do, as Draft.js does, and breaks when the browser writes
// in it.
const draftEditor = (value) => {
  const field = show('<div id="field" contenteditable="true"><div data-contents="true"><div data-block="true"><span></span></div></div></div>');
  const line = field.querySelector('span');
  line.textContent = value;
  const editor = { field, brought: [], broken: false, sent: [] };
  field.addEventListener('input', () => { editor.broken = true; });
  field.addEventListener('paste', (event) => {
    event.preventDefault();
    line.textContent = event.clipboardData.getData('text/plain');
    editor.brought.push(['paste', line.textContent]);
  });
  field.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') editor.sent.push(line.textContent);
    if (event.keyCode !== 8) return;
    event.preventDefault();
    line.textContent = '';
    editor.brought.push(['Backspace']);
  });
  return editor;
};

const tests = {
  async 'An editor that writes only what beforeinput brings holds and sends what is on screen'() {
    for (const before of ['안녕하세요', '']) {
      const editor = ownEditor(before);
      await type(editor.field, 'Hello', true);
      equal(editor.brought, [['insertText', 'Hello', true]], 'brought');
      equal(editor.field.textContent, 'Hello', 'nothing is typed over it');
      equal(editor.sent, ['Hello'], 'sent');
    }
  },
  async 'Several lines come to it as one paste'() {
    const editor = ownEditor('안녕하세요');
    await type(editor.field, 'First\\nSecond', true);
    equal(editor.brought, [['paste', 'First\\nSecond']], 'brought');
    equal(editor.field.textContent, 'First\\nSecond', 'nothing is typed over it');
    equal(editor.sent, ['First\\nSecond'], 'sent');
  },
  async 'Clearing it is a deletion'() {
    const editor = ownEditor('안녕하세요');
    await type(editor.field, '');
    await new Promise((resolve) => setTimeout(resolve));
    equal(editor.brought, [['deleteContentBackward', null, true]], 'brought');
    equal([editor.value, editor.field.textContent], ['', ''], 'cleared');
  },
  async 'An editor like Draft.js is pasted one line too, and cleared with its key'() {
    for (const before of ['안녕하세요', '']) {
      const editor = draftEditor(before);
      await type(editor.field, 'Hello', true);
      equal([editor.brought, editor.broken, editor.sent], [[['paste', 'Hello']], false, ['Hello']], 'typed');
    }
    const editor = draftEditor('안녕하세요');
    await type(editor.field, '');
    equal([editor.brought, editor.broken, editor.field.textContent], [[['Backspace']], false, ''], 'cleared');
  },
  async 'A field of the browser is typed in as before, in one undoable step with its input events'() {
    for (const [text, shown] of [['Hello', 'Hello'], ['First\\nSecond', 'First|Second'], ['', '']]) {
      const field = show('<div id="field" contenteditable="true"><p>안녕하세요</p></div>');
      const heard = [];
      field.addEventListener('input', (event) => heard.push(event.inputType));
      field.addEventListener('keydown', (event) => heard.push(event.key));
      await type(field, text, true);
      equal(field.innerText.trim().replace(/\\n+/g, '|'), shown, 'field');
      check(heard.length > 1 && heard.at(-1) === 'Enter', 'heard: ' + heard);
      document.execCommand('undo');
      equal(field.innerText.trim(), '안녕하세요', 'undone');
    }
  },
};
const failures = [];
const run = async () => {
for (const [name, body] of Object.entries(tests)) {
  try { await body(); } catch (error) { failures.push(name + ' — ' + error.message); }
}
document.body.dataset.result = failures.length ? 'failed' : 'passed';
document.getElementById('result').textContent = failures.join('\\n');
};
run();
`;

test('What the agent types in an editor is what the editor holds and sends',
  { skip: !chrome && 'Chrome unavailable; set CHROME_BIN', timeout: 60000 }, async () => {
    const directory = await mkdtemp(join(tmpdir(), 'shizue-agent-typing-'));
    try {
      await writeFile(join(directory, 'test.js'), browserTest);
      const html = join(directory, 'test.html');
      await writeFile(html, '<!doctype html><meta charset="utf-8"><body><div id="page"></div><pre id="result"></pre><script src="test.js"></script></body>');
      const { stdout } = await promisify(execFile)(chrome, ['--headless=new', '--disable-gpu', '--no-first-run',
        '--no-default-browser-check', '--disable-background-networking', '--user-data-dir=' + join(directory, 'profile'),
        '--dump-dom', '--virtual-time-budget=8000', pathToFileURL(html).href],
      { timeout: 45000, killSignal: 'SIGKILL', maxBuffer: 4 * 1024 * 1024 });
      const failures = stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
      assert.match(stdout, /data-result="passed"/, failures || stdout.slice(0, 2000));
    } finally {
      await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });
