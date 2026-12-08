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

// A callback that writes the class it watches every time never lets the page go on, so the page
// must be a real browser's: the hang shows as Chrome not answering in time.
const browserTest = `
import { keepYoutubeControlsShown } from './src/lib/youtube';
const check = (ok, message) => { if (!ok) throw new Error(message); };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function run() {
  const player = document.getElementById('player');
  const hidden = () => player.classList.contains('ytp-autohide');
  player.classList.add('ytp-autohide');
  const release = keepYoutubeControlsShown(player);
  await wait(20);
  check(!hidden(), 'Hidden controls did not come up');
  player.classList.add('ytp-autohide');
  await wait(20);
  check(!hidden(), 'The controls went when YouTube hid them');
  let writes = 0;
  const counter = new MutationObserver((records) => { writes += records.length; });
  counter.observe(player, { attributes: true });
  player.classList.add('playing-mode');
  await wait(50);
  counter.disconnect();
  check(writes === 1, 'Another class of the player was answered with ' + (writes - 1) + ' writes');
  release();
  await wait(400);
  check(hidden(), 'The controls stayed after the menu closed with the mouse elsewhere');
  player.classList.remove('ytp-autohide');
  player.classList.add('ytp-autohide');
  await wait(20);
  check(hidden(), 'The controls were still held after the menu closed');
  document.body.dataset.result = 'passed';
}
run().catch((error) => {
  document.body.dataset.result = 'failed';
  document.getElementById('result').textContent = error.stack;
});
`;

test('Chrome keeps YouTube\'s controls up while the caption menu is open, and the page goes on',
  { skip: !chrome && 'Chrome unavailable; set CHROME_BIN', timeout: 60000 }, async () => {
    const directory = await mkdtemp(join(tmpdir(), 'shizue-youtube-controls-'));
    try {
      const result = await build({
        stdin: { contents: browserTest, resolveDir: fileURLToPath(new URL('..', import.meta.url)), loader: 'ts' },
        bundle: true, platform: 'browser', format: 'iife', write: false, logLevel: 'silent',
        define: { 'import.meta.env': '{}' },
      });
      await writeFile(join(directory, 'test.js'), result.outputFiles[0].text);
      const html = join(directory, 'test.html');
      await writeFile(html, '<!doctype html><body><div id="player"></div><pre id="result"></pre><script src="test.js"></script></body>');
      const { stdout } = await promisify(execFile)(chrome, ['--headless=new', '--disable-gpu', '--no-first-run',
        '--no-default-browser-check', '--disable-background-networking', '--user-data-dir=' + join(directory, 'profile'),
        '--dump-dom', '--virtual-time-budget=5000', pathToFileURL(html).href],
      { timeout: 20000, killSignal: 'SIGKILL', maxBuffer: 1024 * 1024 });
      assert.match(stdout, /data-result="passed"/, stdout);
    } finally {
      await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  });
