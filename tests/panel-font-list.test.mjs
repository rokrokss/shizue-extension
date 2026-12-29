import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { access, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';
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

const stubs = {
  '@/components/Parts/Icon': 'export default () => null;',
  'react-i18next': 'const t = (key) => key; export const useTranslation = () => ({ t });',
  '@/hooks/layout': `import { useState } from 'react';
    export const useThemeValue = () => 'light';
    export const useTranslationLook = () => {
      const [look, setLook] = useState(fixture.look);
      return [look, (next) => { fixture.look = next; setLook(next); }];
    };`,
};

const browserTest = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import Settings from './src/components/Setting/TranslationLookSettings';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const equal = (one, other, message) => { if (one !== other) throw new Error(message + ': ' + one + ', not ' + other); };
// Waits for what React and the popover draw a little later.
const becomes = async (read, other, message) => {
  for (let i = 0; i < 40 && read() !== other; i++) await wait(50);
  equal(read(), other, message);
};
const FONTS = [
  { fontId: 'Zapfino', displayName: 'Zapfino' },
  { fontId: 'Microsoft YaHei', displayName: '微软雅黑' },
  { fontId: 'Arial Black', displayName: 'Arial Black' },
  { fontId: 'Arial', displayName: 'Arial' },
];
const value = (of = 'Font') => [...document.querySelectorAll('.sz-value')].find((button) => button.getAttribute('aria-label').startsWith('settings.translationLook' + of + ':'));
const options = () => [...document.querySelectorAll('[role=radio]')].filter((option) => option.getClientRects().length);
const names = () => options().map((option) => option.querySelector('span').firstChild.data).join('|');
const search = () => document.querySelector('input[type=search]');
const type = async (text) => {
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(search(), text);
  search().dispatchEvent(new Event('input', { bubbles: true }));
  await wait(30);
};
const key = async (name, init) => {
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true, ...init }));
  await wait(60);
};
const open = async () => {
  // A pick leaves the focus in the closed list, and opening takes it back only once it has unfolded.
  document.activeElement.blur();
  value().click();
  await becomes(() => Boolean(document.activeElement.closest('.sz-items')), true, 'The list has the focus');
};
let root;
const show = async (look, fonts) => {
  root?.unmount();
  document.querySelectorAll('.ant-popover').forEach((popover) => popover.remove());
  fixture.look = look;
  globalThis.chrome = fonts ? { fontSettings: { getFontList: async () => fonts } } : {};
  root = createRoot(document.getElementById('root'));
  root.render(React.createElement(Settings));
  await wait(100);
};
const OWN = 'settings.translationLookPage|settings.translationLookFontSans|settings.translationLookFontSerif';

(async () => {
  await show({}, FONTS);
  await open();
  // The browser's language decides whether Han names come before or after Latin ones.
  await becomes(() => names().replace('|微软雅黑', ''), OWN + '|Arial|Arial Black|Zapfino', 'The fonts in order');
  await becomes(() => options().length, 7, 'Every font is there');
  await becomes(() => document.activeElement, search(), 'The search box has the focus');

  await type('ARIAL');
  await becomes(() => names(), 'Arial|Arial Black', 'Found in any case');
  await type('雅黑');
  await becomes(() => names(), '微软雅黑', 'Found by its name on this computer');
  await type(' yahei ');
  await becomes(() => names(), '微软雅黑', 'Found by its English name');
  options()[0].click();
  await wait(60);
  await becomes(() => JSON.stringify(fixture.look), '{"font":"Microsoft YaHei"}', 'Saved by the name CSS knows');
  await becomes(() => value().textContent, '微软雅黑', 'Shown by its name on this computer');
  const preview = [...document.querySelectorAll('p span')].find((line) => line.textContent === 'settings.translationLookSample');
  equal(getComputedStyle(preview).fontFamily.startsWith('"Microsoft YaHei"'), true, 'The preview has the font: ' + getComputedStyle(preview).fontFamily);

  await open();
  await becomes(() => search().value, '', 'The next search starts empty');
  await type('no such font');
  await becomes(() => names(), '', 'Nothing found');
  await becomes(() => document.body.innerText.includes('memo.noSearchResults'), true, 'Said that nothing was found');
  await key('Enter');
  await becomes(() => fixture.look.font, 'Microsoft YaHei', 'Enter picked something with nothing found');

  await type('arial');
  await key('Enter', { isComposing: true });
  await key('ArrowDown', { isComposing: true });
  await becomes(() => document.activeElement, search(), 'A key of the input method moved the focus');
  await becomes(() => fixture.look.font, 'Microsoft YaHei', 'Enter ended a composition and picked');
  await key('ArrowUp');
  await becomes(() => document.activeElement, options()[1], 'Up goes to the last');
  await key('ArrowUp');
  await becomes(() => document.activeElement, options()[0], 'Up goes on');
  search().focus();
  await key('Enter');
  await becomes(() => fixture.look.font, 'Arial', 'Enter picks the first one found');

  await show({ font: 'Gone Sans' }, FONTS);
  await becomes(() => value().textContent, 'Gone Sans', 'A font that is not installed any more keeps its name');

  await show({ font: 'serif' }, undefined);
  await becomes(() => value().textContent, 'settings.translationLookFontSerif', 'The pick without a list of fonts');
  await open();
  await becomes(() => names(), OWN, 'The picks without a list of fonts');
  await becomes(() => search(), null, 'Three picks need no search');

  await show({}, undefined);
  equal(value('Weight'), undefined, 'Weight and spacing start folded');
  [...document.querySelectorAll('[aria-expanded]')].find((row) => row.textContent === 'settings.translationLookMore').click();
  for (const [of, pick] of [['Weight', 'Bolder'], ['LineHeight', 'Wide'], ['LetterSpacing', 'Wider']]) {
    await becomes(() => value(of)?.textContent, 'settings.translationLookPage', of + ' starts as the page has it');
    value(of).click();
    await becomes(() => options().some((option) => option.textContent === 'settings.translationLook' + pick), true, of + ' unfolds');
    options().find((option) => option.textContent === 'settings.translationLook' + pick).click();
    await becomes(() => options().length, 0, of + ' folds again');
  }
  equal(JSON.stringify(fixture.look), '{"weight":100,"lineHeight":130,"letterSpacing":5}', 'Weight and spacing saved');
  const spaced = getComputedStyle([...document.querySelectorAll('p span')].find((line) => line.textContent === 'settings.translationLookSample'));
  equal(spaced.fontWeight, '500', 'The weight of the preview');
  equal(spaced.letterSpacing, '0.8px', 'The letter spacing of the preview');
  value('Weight').click();
  await becomes(() => options().length, 3, 'The weights unfold again');
  options()[0].click();
  await becomes(() => JSON.stringify(fixture.look), '{"lineHeight":130,"letterSpacing":5}', 'Back to the weight of the page');
  document.body.dataset.result = 'passed';
})().catch((error) => {
  document.body.dataset.result = 'failed';
  document.getElementById('result').textContent = error.stack;
});
`;

test('The font of translations is picked from the installed fonts, found by either of their names, and weight and spacing behind "More"',
  { skip: !chrome && 'Chrome unavailable; set CHROME_BIN', timeout: 60000 }, async () => {
    const directory = await mkdtemp(join(tmpdir(), 'shizue-font-list-'));
    let browser;
    try {
      const bundle = await build({
        stdin: { contents: browserTest, resolveDir: fileURLToPath(new URL('..', import.meta.url)), loader: 'tsx' },
        bundle: true, platform: 'browser', format: 'iife', write: false, logLevel: 'silent', jsx: 'automatic',
        banner: { js: 'globalThis.fixture = {};' }, define: { 'process.env.NODE_ENV': '"production"' },
        plugins: [{ name: 'stubs', setup(b) {
          b.onResolve({ filter: /.*/ }, ({ path }) => (path in stubs ? { path, namespace: 'stub' } : undefined));
          b.onLoad({ filter: /.*/, namespace: 'stub' }, ({ path }) =>
            ({ contents: stubs[path], loader: 'js', resolveDir: fileURLToPath(new URL('..', import.meta.url)) }));
        } }],
      });
      await writeFile(join(directory, 'test.js'), bundle.outputFiles[0].text);
      const html = join(directory, 'test.html');
      await writeFile(html, '<!doctype html><meta charset="utf-8"><body><div id="root"></div><pre id="result">RUNNING</pre><script src="test.js"></script></body>');
      // In real time: under --virtual-time-budget Chrome draws no frames, and the list takes the focus
      // once it has unfolded.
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
      const read = (expression) => new Promise((resolve) => {
        socket.addEventListener('message', (event) => resolve(JSON.parse(event.data).result?.result?.value), { once: true });
        socket.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
      });
      let result;
      for (let n = 0; n < 600 && !result; n++) {
        await delay(50);
        result = await read('document.body?.dataset.result');
      }
      const outcome = await read('document.getElementById("result").textContent');
      socket.close();
      assert.equal(result, 'passed', outcome);
    } finally {
      browser?.kill('SIGKILL');
      await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });
