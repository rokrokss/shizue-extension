import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { access, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const candidates = [process.env.CHROME_BIN, '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser'].filter(Boolean);
let chrome;
for (const path of candidates) {
  try { await access(path); chrome = path; break; } catch { /* Try the next install. */ }
}

// What is drawn, where the caret is and what execCommand writes are a real browser's.
const browserTest = `
import { conversationAround, hasConversation } from './src/lib/replyContext';
import { caretTarget, frameCaretTarget, writeEdit } from './src/lib/selectionEdit';
const check = (ok, message) => { if (!ok) throw new Error(message); };
const equal = (actual, expected, message) =>
  check(actual === expected, message + ': ' + JSON.stringify(actual) + ' is not ' + JSON.stringify(expected));
const page = document.getElementById('page');
const show = (html) => { page.innerHTML = html; return page.querySelector('#field'); };
const read = (field) => { field.focus(); return conversationAround(caretTarget(field)); };
const START = '[[my field starts]]', MARK = '[[my reply goes here]]', END = '[[my field ends]]';
const EMPTY = [START, MARK, END].join('\\n');

const tests = {
  'A mail thread is read in its order, without menus and what is hidden'() {
    const field = show(
      '<nav>Inbox Sent</nav><div role="toolbar">Archive</div>' +
      '<div><button>Kim</button> <time>9:12</time><p>Can you make it <b>Friday</b>?</p><p>See you <img alt="🙂"><img alt="Profile picture of Kim"></p></div>' +
      '<div style="display:none">Hidden draft</div><script>var x = 1;</' + 'script>' +
      '<div id="field" contenteditable="true"></div><span role="button">Send</span><input value="search words">');
    equal(read(field), 'Kim 9:12\\nCan you make it Friday?\\nSee you 🙂\\n' + EMPTY + '\\nSend', 'mail');
  },
  'A comment\\'s own reply box has that comment nearest to it'() {
    const field = show('<div>First comment<div></div></div><div>Second comment<div><textarea id="field"></textarea></div></div><div>Third comment</div>');
    equal(read(field), 'First comment\\nSecond comment\\n' + EMPTY + '\\nThird comment', 'comments');
  },
  'What the field holds is read around the caret'() {
    const field = show('<p>Hello there</p><textarea id="field">Hi Kim, bye</textarea>');
    field.focus();
    field.setSelectionRange(7, 7);
    equal(read(field), 'Hello there\\n' + START + '\\nHi Kim,\\n' + MARK + '\\nbye\\n' + END, 'field');
    const editor = show('<div id="field" contenteditable="true"><p>Hi Kim,</p><blockquote>Can you come?</blockquote></div>');
    editor.focus();
    getSelection().collapse(editor.querySelector('p').firstChild, 7);
    equal(read(editor), START + '\\nHi Kim,\\n' + MARK + '\\nCan you come?\\n' + END, 'editor');
  },
  'Page translation is left out, and the original it hides is read'() {
    const field = show('<p data-shizue-translation-only><b style="display:none">Bonjour</b><shizue-translation-overlay>Hello</shizue-translation-overlay></p><textarea id="field"></textarea>');
    equal(read(field), 'Bonjour\\n' + EMPTY, 'translated');
  },
  async 'A field in a web component is read with the page around it'() {
    show('<p>The post</p><x-reply><i>Slotted words</i></x-reply><p>After</p>');
    const shadow = page.querySelector('x-reply').attachShadow({ mode: 'open' });
    shadow.innerHTML = '<div>Replying to <slot></slot></div><div contenteditable="true"></div>';
    const field = shadow.querySelector('[contenteditable]');
    equal(read(field), 'The post\\nReplying to Slotted words\\n' + EMPTY + '\\nAfter', 'component');
    field.focus();
    check(await writeEdit(caretTarget(field), 'Thanks', 'caret'), 'Nothing was written in the component');
    equal(field.innerText, 'Thanks', 'component field');
  },
  async 'An editor in a frame of the page is read and written in'() {
    show('<p>Subject line</p><iframe></iframe>');
    const inner = page.querySelector('iframe').contentDocument;
    inner.body.contentEditable = 'true';
    inner.body.innerHTML = '<p><br></p><p>Kim wrote: can you come?</p>';
    page.querySelector('iframe').focus();
    inner.body.focus();
    inner.getSelection().collapse(inner.querySelector('p'), 0);
    const target = frameCaretTarget();
    equal(target.kind, 'editable', 'frame target');
    equal(conversationAround(target), 'Subject line\\n' + START + '\\n' + MARK + '\\nKim wrote: can you come?\\n' + END, 'frame');
    check(await writeEdit(target, 'Yes', 'caret'), 'Nothing was written in the frame');
    equal(inner.querySelector('p').textContent, 'Yes', 'frame field');
  },
  'A long page gives what is nearest to the field'() {
    const line = 'word '.repeat(50);
    const field = show(('<p>' + line + '</p>').repeat(200) + '<p>The last message</p><textarea id="field"></textarea><p>Next</p>' + ('<p>' + line + '</p>').repeat(200));
    const text = read(field);
    check(text.length < 10200, 'Too much was read: ' + text.length);
    check(text.includes('The last message\\n' + EMPTY + '\\nNext'), 'The nearest text is missing');
  },
  'A page with nothing to answer is told apart'() {
    check(!hasConversation(read(show('<textarea id="field"></textarea><button>Send</button>'))), 'A button counted as a conversation');
    check(hasConversation(read(show('<p>Can you make it on Friday?</p><textarea id="field"></textarea>'))), 'A question did not');
  },
  async 'A reply goes in at the caret and takes nothing away'() {
    const area = show('<textarea id="field">Hi Kim, -- Me</textarea>');
    area.focus();
    area.setSelectionRange(7, 7);
    const target = caretTarget(area);
    // A right click on a Mac selects the word there.
    area.setSelectionRange(3, 6);
    check(await writeEdit(target, ' Friday works.\\nSee you then. ', 'caret'), 'Nothing was written');
    equal(area.value, 'Hi Kim, Friday works.\\nSee you then. -- Me', 'textarea');
    document.execCommand('undo');
    equal(area.value, 'Hi Kim, -- Me', 'undone');

    equal(caretTarget(show('<textarea id="field">Notes</textarea>')), null, 'a field without the caret');
    equal(caretTarget(show('<div id="field" contenteditable="true">Notes</div>')), null, 'an editor without it');

    const editor = show('<div id="field" contenteditable="true"><p><br></p><p>-- Me</p></div>');
    editor.focus();
    getSelection().collapse(editor.querySelector('p'), 0);
    check(await writeEdit(caretTarget(editor), 'Friday works.\\n\\nSee you then.', 'caret'), 'Nothing was written');
    equal(editor.innerText.replace(/\\n+/g, '|'), 'Friday works.|See you then.|-- Me', 'editor');
    for (const html of ['<input id="field" readonly>', '<input id="field" type="password">']) {
      const closed = show(html);
      closed.focus();
      equal(caretTarget(closed), null, html);
    }
  },
  async 'A reply on an empty line stays on it when the right click selected its line break'() {
    const editor = show('<div id="field" contenteditable="true"><p><br></p><p>-- Rok</p></div>');
    editor.focus();
    getSelection().setBaseAndExtent(editor.firstChild, 0, editor.lastChild, 0);
    await writeEdit(caretTarget(editor), 'Yes', 'caret');
    equal(editor.innerText.trim().replace(/\\n+/g, '|'), 'Yes|-- Rok', 'an editor');
    const field = show('<textarea id="field"></textarea>');
    field.value = '\\n-- Rok';
    field.focus();
    field.setSelectionRange(0, 1);
    await writeEdit(caretTarget(field), 'Yes', 'caret');
    equal(field.value, 'Yes\\n-- Rok', 'a text field');
  },
  async 'Text goes to an editor with a paste of its own as one paste, a single line too'() {
    const editor = show('<div id="field" contenteditable="true"><p><br></p></div>');
    const pasted = [];
    editor.addEventListener('paste', (event) => {
      event.preventDefault();
      pasted.push(event.clipboardData.getData('text/plain'));
      editor.firstChild.textContent = 'drawn by the editor';
    });
    editor.focus();
    check(await writeEdit(caretTarget(editor), 'One\\n\\nTwo', 'caret'), 'The paste counted as nothing written');
    equal(JSON.stringify(pasted), JSON.stringify(['One\\n\\nTwo']), 'pasted');
    equal(editor.innerText, 'drawn by the editor', 'nothing is typed over the paste');
    editor.firstChild.textContent = '';
    getSelection().collapse(editor.firstChild, 0);
    check(await writeEdit(caretTarget(editor), 'line', 'caret'), 'The line counted as nothing written');
    equal(JSON.stringify(pasted), JSON.stringify(['One\\n\\nTwo', 'line']), 'pasted');
    equal(editor.innerText, 'drawn by the editor', 'nothing is typed over the line');
  },
  async 'An editor that leaves the paste and writes only what beforeinput brings it, as Slate does, holds what is on screen'() {
    const editor = show('<div id="field" contenteditable="true"><p>안녕하세요</p></div>');
    const line = editor.firstChild.firstChild;
    const brought = [];
    editor.addEventListener('beforeinput', (event) => {
      event.preventDefault();
      brought.push([event.inputType, event.data, event.getTargetRanges()[0].endOffset]);
      line.data = event.data;
    });
    const all = document.createRange();
    all.selectNodeContents(line);
    check(await writeEdit({ kind: 'editable', root: editor, range: all, text: '안녕하세요' }, 'Hello', 'replace'), 'It counted as nothing written');
    equal(JSON.stringify(brought), JSON.stringify([['insertText', 'Hello', 5]]), 'brought');
    equal(editor.innerText, 'Hello', 'nothing is typed over it');
  },
  async 'Text under the selection is on its own line, in an editor with a paste of its own too'() {
    const write = (editor) => {
      const range = document.createRange();
      range.selectNodeContents(editor.firstChild.firstChild);
      return writeEdit({ kind: 'editable', root: editor, range, text: '안녕하세요' }, 'Hello', 'below');
    };
    const plain = show('<div id="field" contenteditable="true"><p>안녕하세요</p></div>');
    check(await write(plain), 'Nothing was written');
    equal(plain.innerText.replace(/\\n+/g, '|'), '안녕하세요|Hello', 'an editor of the browser');
    const editor = show('<div id="field" contenteditable="true"><p>안녕하세요</p></div>');
    const pasted = [];
    editor.addEventListener('paste', (event) => {
      event.preventDefault();
      pasted.push(event.clipboardData.getData('text/plain'));
      editor.append('drawn by the editor');
    });
    check(await write(editor), 'The paste counted as nothing written');
    equal(JSON.stringify(pasted), JSON.stringify(['\\nHello']), 'pasted');
    equal(editor.querySelectorAll('p').length, 1, 'nothing is typed over the paste');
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

test('Chrome reads what a field answers and writes the reply at its caret',
  { skip: !chrome && 'Chrome unavailable; set CHROME_BIN', timeout: 60000 }, async () => {
    const directory = await mkdtemp(join(tmpdir(), 'shizue-reply-draft-'));
    try {
      const result = await build({
        stdin: { contents: browserTest, resolveDir: fileURLToPath(new URL('..', import.meta.url)), loader: 'ts' },
        bundle: true, platform: 'browser', format: 'iife', write: false, logLevel: 'silent',
        define: { 'import.meta.env': '{}' },
      });
      await writeFile(join(directory, 'test.js'), result.outputFiles[0].text);
      const html = join(directory, 'test.html');
      await writeFile(html, '<!doctype html><meta charset="utf-8"><body><div id="page"></div><pre id="result"></pre><script src="test.js"></script></body>');
      const { stdout } = await promisify(execFile)(chrome, ['--headless=new', '--disable-gpu', '--no-first-run',
        '--no-default-browser-check', '--disable-background-networking', '--user-data-dir=' + join(directory, 'profile'),
        '--dump-dom', '--virtual-time-budget=5000', pathToFileURL(html).href],
      { timeout: 45000, killSignal: 'SIGKILL', maxBuffer: 4 * 1024 * 1024 });
      const failures = stdout.match(/<pre id="result">([\s\S]*?)<\/pre>/)?.[1];
      assert.match(stdout, /data-result="passed"/, failures || stdout.slice(0, 2000));
    } finally {
      await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });
