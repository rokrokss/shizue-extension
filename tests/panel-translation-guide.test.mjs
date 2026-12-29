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
  '@/hooks/language': `import { useState } from 'react';
    export const useTranslateTargetLanguageValue = () => fixture.language;
    export const useTranslationGuides = () => {
      const [guides, setGuides] = useState(fixture.guides);
      return [guides, (next) => { fixture.guides = next; setGuides(next); }];
    };`,
};

const browserTest = `
import React from 'react';
import { createRoot } from 'react-dom/client';
import Settings from './src/components/Setting/TranslationGuideSettings';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const becomes = async (read, other, message) => {
  for (let i = 0; i < 40 && read() !== other; i++) await wait(50);
  if (read() !== other) throw new Error(message + ': ' + read() + ', not ' + other);
};
const S = 'settings.translationGuide';
const value = (of) => [...document.querySelectorAll('.sz-value')].find((button) => button.getAttribute('aria-label').startsWith(S + of + ':'));
const options = () => [...document.querySelectorAll('[role=radio]')].filter((option) => option.getClientRects().length);
const pick = async (of, label) => {
  await becomes(() => options().length, 0, 'No list is open before ' + of);
  value(of).click();
  await becomes(() => options().some((option) => option.textContent === label), true, label + ' is in the list of ' + of);
  options().find((option) => option.textContent === label).click();
  await becomes(() => options().length, 0, 'The list of ' + of + ' folds');
};
const box = (label) => document.querySelector('[aria-label="' + label + '"]:is(input, textarea)');
const type = async (element, text) => {
  element.focus();
  Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value').set.call(element, text);
  element.dispatchEvent(new Event('input', { bubbles: true }));
  await wait(30);
};
const enter = async (init) => {
  document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true, ...init }));
  await wait(60);
};
const button = (label) => [...document.querySelectorAll('.sz-quiet')].find((one) => one.textContent === label);
const kept = () => JSON.stringify(fixture.guides);
const words = () => [...document.querySelectorAll('.sz-rows > div')].filter((row) => row.textContent.includes('→')).map((row) => row.firstChild.textContent).join('|');
let root;
const show = async (guides, startsAt) => {
  root?.unmount();
  fixture.guides = guides;
  root = createRoot(document.getElementById('root'));
  root.render(React.createElement(Settings, { startsAt }));
  await wait(100);
};

(async () => {
  fixture.language = 'Korean_한국어';
  await show({});
  await becomes(() => value('Role').textContent, S + 'RoleNone', 'No role at first');
  await becomes(() => box(S + 'RoleOwn'), null, 'No box for a role of one\\'s own at first');
  await pick('Role', S + 'RoleTech');
  await becomes(kept, '{"all":{"role":"tech"}}', 'The role is kept');

  await type(box(S + 'TermFrom'), ' agent ');
  await type(box(S + 'TermTo'), '에이전트');
  await enter({ isComposing: true });
  await becomes(words, '', 'Enter ended a composition and added a term');
  await enter();
  await becomes(words, 'agent→에이전트', 'Enter adds a term');
  await becomes(() => document.activeElement, box(S + 'TermFrom'), 'The next term is typed at once');
  await type(box(S + 'TermFrom'), 'Pixel');
  button(S + 'Add').click();
  await becomes(words, 'agent→에이전트|Pixel→' + S + 'TermKept', 'A term without a translation stays as it is');
  await becomes(() => button(S + 'Add').disabled, true, 'Nothing to add');

  await pick('Where', S + 'AddSite');
  await type(box(S + 'AddSite'), 'tech');
  await enter();
  await becomes(() => button(S + 'Add').disabled, true, 'Not a site');
  await type(box(S + 'AddSite'), 'https://www.techdaily.example/a');
  await enter();
  await becomes(() => value('Where').textContent, 'techdaily.example', 'The added site is picked');
  await becomes(() => value('Role').textContent, S + 'RoleSame', 'A site has the role of all sites at first');
  await becomes(words, '', 'A site has no terms of its own at first');
  await becomes(() => document.body.innerText.includes(S + 'Both'), true, 'Said that the terms of all sites are used');
  await becomes(() => button(S + 'RemoveSite'), undefined, 'Nothing is kept for the site yet');

  await pick('Role', S + 'RoleOwn');
  await type(box(S + 'RoleOwn'), 'Like a reporter.');
  await type(box(S + 'TermFrom'), 'token');
  await type(box(S + 'TermTo'), '토큰');
  await enter();
  const site = { role: 'own', own: 'Like a reporter.', terms: [{ from: 'token', to: '토큰', language: 'Korean_한국어' }] };
  await becomes(() => JSON.stringify(fixture.guides.sites['techdaily.example']), JSON.stringify(site), 'What a site has is kept');
  await pick('Where', S + 'AllSites');
  await becomes(() => value('Role').textContent, S + 'RoleTech', 'All sites kept their role');

  fixture.language = 'Japanese_日本語';
  await show(fixture.guides, 'techdaily.example');
  await becomes(() => value('Where').textContent, 'techdaily.example', 'Starts at the site of the page');
  await becomes(() => box(S + 'RoleOwn').value, 'Like a reporter.', 'Its own role');
  await becomes(words, '', 'Terms are of their target language');
  button(S + 'RemoveSite').click();
  await becomes(() => JSON.stringify(fixture.guides.sites), '{}', 'The site is forgotten');
  await becomes(() => value('Where').textContent, S + 'AllSites', 'Back at all sites');

  fixture.language = 'Korean_한국어';
  await show(fixture.guides);
  button('settings.autoMemoryDelete').click();
  await becomes(words, 'Pixel→' + S + 'TermKept', 'A term is deleted');
  await pick('Role', S + 'RoleNone');
  await becomes(() => fixture.guides.all.role, undefined, 'Back to no role');
  document.body.dataset.result = 'passed';
})().catch((error) => {
  document.body.dataset.result = 'failed';
  document.getElementById('result').textContent = error.stack;
});
`;

test('A translation role and terms are picked for all sites or one, added with Enter, and kept by target language',
  { skip: !chrome && 'Chrome unavailable; set CHROME_BIN', timeout: 60000 }, async () => {
    const directory = await mkdtemp(join(tmpdir(), 'shizue-guide-'));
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
