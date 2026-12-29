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

// The translator answers every snippet with "KO:" before it, except one that drops its placeholder
// and, until fixture.fixed, one it can't translate (null). With fixture.failWith the whole batch
// fails for that reason. With fixture.hold, batches wait for fixture.release(). Each batch comes
// over its own port, as services/background/pageTranslationPort.ts takes it, and is kept in
// fixture.requests with `open` false once the page disconnects.
const prelude = `
globalThis.fixture = { mode: 'bilingual', batches: [], contexts: [], requests: [], listeners: new Set(), storage: {},
  fixed: false, hold: false, failWith: undefined };
fixture.setMode = (mode) => {
  const oldValue = fixture.mode;
  fixture.mode = mode;
  for (const fn of fixture.listeners) fn({ PAGE_TRANSLATION_MODE: { oldValue, newValue: mode } }, 'local');
};
fixture.setLook = (look) => {
  const oldValue = fixture.storage.TRANSLATION_LOOK;
  fixture.storage.TRANSLATION_LOOK = look;
  for (const fn of fixture.listeners) fn({ TRANSLATION_LOOK: { oldValue, newValue: look } }, 'local');
};
fixture.reply = (texts) => fixture.failWith
  ? { success: false, error: 'Failed for a test.', reason: fixture.failWith }
  : {
    success: true,
    translatedTexts: texts.map((text) =>
      text.startsWith('Lose') ? 'KO: lost it' : text.startsWith('Fail') && !fixture.fixed ? null : 'KO: ' + text),
  };
fixture.release = () => fixture.requests.filter((request) => request.open && !request.answered).forEach((request) => request.answer());
globalThis.chrome = {
  storage: {
    local: {
      get: async (keys) => Object.fromEntries([keys].flat().map((key) =>
        [key, key === 'PAGE_TRANSLATION_MODE' ? fixture.mode : fixture.storage[key]])),
    },
    onChanged: { addListener: (fn) => fixture.listeners.add(fn) },
  },
  runtime: {
    sendMessage: async () => undefined,
    connect: () => {
      const listeners = new Set();
      const request = { texts: null, open: true, answered: false };
      return {
        onMessage: { addListener: (fn) => listeners.add(fn) },
        onDisconnect: { addListener: () => {} },
        postMessage: ({ texts, context }) => {
          fixture.batches.push(texts);
          fixture.contexts.push(context);
          request.texts = texts;
          request.answer = () => {
            request.answered = true;
            const result = fixture.reply(texts);
            setTimeout(() => request.open && listeners.forEach((fn) => fn(result)), 0);
          };
          fixture.requests.push(request);
          if (!fixture.hold) request.answer();
        },
        disconnect: () => { request.open = false; },
      };
    },
  },
};
`;

const browserTest = `
import { getPageTranslator } from './src/lib/pageTranslator';

const check = (ok, message) => { if (!ok) throw new Error(message); };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const ONLY = 'data-shizue-translation-only';

async function run() {
  document.getElementById('page').innerHTML = \`
    <p id="math" style="font-size: 16px; line-height: 24px">Let <span class="katex"><span class="katex-mathml" style="position:absolute;clip:rect(1px,1px,1px,1px);width:1px;height:1px;overflow:hidden"><math><semantics><annotation encoding="application/x-tex">x^2</annotation></semantics></math></span><span class="katex-html" aria-hidden="true"><span class="base" style="display:inline-block">x squared</span></span></span> be the square of a number.</p>
    <p id="code">Call <code>useState</code> to keep the value.</p>
    <pre id="block"><code>const value = useState(0);</code></pre>
    <p id="only-formula"><span class="katex"><span class="base" style="display:inline-block">a plus b</span></span></p>
    <p id="lost">Lose <code>this</code> token please.</p>
  \`;
  const translator = getPageTranslator();
  translator.activate('Korean');
  await wait(800);
  const sent = fixture.batches.flat();

  check(sent.includes('Let {{0}} be the square of a number.'), 'Formula not sent as a placeholder: ' + JSON.stringify(sent));
  check(sent.includes('Call {{0}} to keep the value.'), 'Inline code not sent as a placeholder: ' + JSON.stringify(sent));
  check(!sent.some((text) => text.includes('const value')), 'A code block was sent');
  check(!sent.some((text) => text.includes('x^2') || text.includes('squared') || text.includes('a plus b')),
    'Formula text was sent: ' + JSON.stringify(sent));

  const math = document.getElementById('math');
  const mathTranslation = math.querySelector(':scope > shizue-translation-overlay');
  check(mathTranslation?.textContent.startsWith('KO: Let'), 'Paragraph with a formula not translated');
  check(mathTranslation.querySelector('.katex .base')?.textContent === 'x squared', 'Formula not put back');
  check(!mathTranslation.textContent.includes('{{'), 'Placeholder left in the translation');
  check(document.querySelector('#code > shizue-translation-overlay code')?.textContent === 'useState', 'Code not put back');
  check(!math.hasAttribute(ONLY), 'Bilingual mode hid the original');

  fixture.setMode('translationOnly');
  await wait(50);
  check(math.hasAttribute(ONLY), 'Switching to translation only left the original showing');
  check(getComputedStyle(math).fontSize === '0px', 'The original text still takes space');
  check(getComputedStyle(math.querySelector(':scope > .katex')).display === 'none', 'The original formula still shows');
  check(getComputedStyle(mathTranslation).fontSize === '16px', 'Translation lost its size: ' + getComputedStyle(mathTranslation).fontSize);
  check(getComputedStyle(mathTranslation).lineHeight === '24px', 'Translation lost its line height');
  // Headless virtual time doesn't run CSS transitions: read where the fade ends.
  mathTranslation.style.transition = 'none';
  check(getComputedStyle(mathTranslation).opacity === '1', 'Translation only is still faded');
  check(mathTranslation.getBoundingClientRect().height > 0, 'Translation has no height');
  check(!document.getElementById('lost').hasAttribute(ONLY), 'A translation that lost a placeholder hid its original');

  fixture.setMode('bilingual');
  await wait(50);
  check(!document.querySelector('[' + ONLY + ']'), 'Back to bilingual kept an original hidden');

  fixture.setMode('translationOnly');
  await wait(50);
  // The page drops the translation (a re-render): its original shows again.
  document.querySelector('#code > shizue-translation-overlay').remove();
  await wait(1500);
  check(!document.getElementById('code').hasAttribute(ONLY), 'An original stayed hidden after the page removed its translation');

  translator.deactivate();
  check(!document.querySelector('[' + ONLY + ']'), 'Turning translation off kept an original hidden');
  check(!document.querySelector('shizue-translation-overlay'), 'Turning translation off left a translation');

  // An Arabic translation reads from the right on this left-to-right page.
  fixture.setMode('bilingual');
  translator.activate('Arabic_العربية');
  await wait(800);
  const arabic = document.querySelector('#code > shizue-translation-overlay');
  check(arabic?.dir === 'rtl' && arabic.lang === 'ar', 'Arabic translation not right-to-left: ' + arabic?.outerHTML);
  check(getComputedStyle(arabic).direction === 'rtl', 'Arabic translation laid out left-to-right');
  translator.deactivate();
  document.body.dataset.result = 'passed';
}
run().catch((error) => {
  document.body.dataset.result = 'failed';
  document.getElementById('result').textContent = error.stack;
});
`;

// The rules for every site, and the real rules of some, on markup shaped like theirs (measured 2026-11).
const rulesTest = `
import { PageTranslator } from './src/lib/pageTranslator';
import { siteRule } from './src/lib/siteRules';

const check = (ok, message) => { if (!ok) throw new Error(message); };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Translates the page as it would be on this host. Returns the texts sent.
async function translate(host, html) {
  document.getElementById('page').innerHTML = html;
  fixture.batches = [];
  const translator = new PageTranslator(siteRule(host));
  translator.activate('Korean');
  await wait(800);
  translator.deactivate();
  return fixture.batches.flat();
}

async function run() {
  // Any site: menus, tabs, buttons, dates, breadcrumbs and text for screen readers stay; an
  // accordion's question (a button in a heading) and text in a box-less wrapper are translated.
  let sent = await translate('example.com', \`
    <nav><a href="/">Home</a> <a href="/about">About us</a></nav>
    <ol class="breadcrumbs"><li><a href="/docs">Documentation</a></li><li><a href="/docs/api">Reference</a></li></ol>
    <div style="display: contents"><p>Inside a wrapper without a box.</p></div>
    <div role="tablist"><div role="tab">Overview</div><div role="tab">Pricing</div></div>
    <p>Published <time datetime="2026-11-01">3 days ago</time> by the team.</p>
    <h3><button>What is page translation?</button></h3>
    <div><button>Subscribe now</button></div>
    <h2 style="position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0, 0, 0, 0)">Repository navigation</h2>
  \`);
  check(JSON.stringify(sent.sort()) === JSON.stringify(['Inside a wrapper without a box.', 'Published {{0}} by the team.', 'What is page translation?']),
    'Menus, tabs, buttons, dates, breadcrumbs or hidden text sent, or content missed: ' + JSON.stringify(sent));

  // Hacker News: the menu, a story's line and "reply" stay; a comment's bare first line goes
  // with its paragraphs.
  sent = await translate('news.ycombinator.com', \`
    <table><tr><td><span class="pagetop"><b class="hnname"><a href="news">Hacker News</a></b><a href="newest">new</a> | <a href="ask">ask</a></span></td></tr></table>
    <table><tr><td class="subtext"><span class="subline"><span class="score">2843 points</span> by <a class="hnuser">dbreunig</a> <span class="age"><a>19 hours ago</a></span> | <a>hide</a></span></td></tr></table>
    <div class="comment"><div class="commtext c00">Please read the paper first.<p>Part of my research is in weight space learning.</p><p>Some experiments here use very small models.</p></div><div class="reply"><p><font size="1"><u><a href="reply">reply</a></u></font></p></div></div>
  \`);
  check(sent.length === 1 && sent[0].startsWith('Please read the paper first.<p>Part of my research'),
    'Hacker News comment not sent whole, or its menus sent: ' + JSON.stringify(sent));

  // The comment's translation keeps its paragraphs.
  document.getElementById('page').innerHTML = '<div class="commtext">First line.<p>Second paragraph here.</p></div>';
  const translator = new PageTranslator(siteRule('news.ycombinator.com'));
  translator.activate('Korean');
  await wait(800);
  const comment = document.querySelector('.commtext > shizue-translation-overlay');
  check(comment?.querySelectorAll('p').length === 1, 'Comment translation lost its paragraph: ' + comment?.innerHTML);
  translator.deactivate();

  // GitHub: only the title and the body, while the page has them.
  sent = await translate('github.com', \`
    <header><nav><a href="/pulls">Pull requests</a> <a href="/issues">Issues</a></nav></header>
    <h1><bdi class="markdown-title">Hooks and multiple instances of React</bdi></h1>
    <div><h3>Assignees</h3><div>No one assigned</div></div>
    <div class="markdown-body"><p>I had multiple instances of React by mistake.</p></div>
  \`);
  check(JSON.stringify(sent.sort()) === JSON.stringify(['Hooks and multiple instances of React', 'I had multiple instances of React by mistake.']),
    'GitHub sent more than its content: ' + JSON.stringify(sent));
  sent = await translate('github.com', '<h2>Build and ship software on a single platform</h2>');
  check(sent.includes('Build and ship software on a single platform'), 'A GitHub page without content was not translated');

  // Medium on its own domain, known by its markup: only what it marks as the post's paragraphs.
  sent = await translate('blog.example.com', \`
    <meta property="al:android:package" content="com.medium.reader">
    <h1 data-selectable-paragraph>On data structures: lists</h1>
    <div><div>Radu Zaharia</div><p>10 min read</p></div>
    <p data-selectable-paragraph>Last time we started talking about arrays.</p>
  \`);
  check(JSON.stringify(sent.sort()) === JSON.stringify(['Last time we started talking about arrays.', 'On data structures: lists']),
    'Medium sent more than its post: ' + JSON.stringify(sent));

  // Stack Overflow: posts and comments, which are spans; not tags.
  sent = await translate('stackoverflow.com', \`
    <div class="s-prose"><p>Use git reset to undo the commit.</p></div>
    <div class="post-taglist"><a class="post-tag">version-control</a></div>
    <div class="comment-body"><span class="comment-copy">See this guide for undoing commits.</span> – <a class="comment-user">Luzan Baral</a></div>
  \`);
  check(JSON.stringify(sent.sort()) === JSON.stringify(['See this guide for undoing commits.', 'Use git reset to undo the commit.']),
    'Stack Overflow sent more or less than its posts and comments: ' + JSON.stringify(sent));
}
run().then(() => { document.body.dataset.result = 'passed'; }, (error) => {
  document.body.dataset.result = 'failed';
  document.getElementById('result').textContent = error.stack;
});
`;

// A paragraph that fails can be tried again; text already in the target language, private values
// and the page's context; text inside web components.
const recoveryTest = `
import { PageTranslator } from './src/lib/pageTranslator';

const check = (ok, message) => { if (!ok) throw new Error(message); };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const labels = { failed: '번역하지 못했습니다', retry: '다시 시도' };

customElements.define('my-card', class extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' }).innerHTML = '<p id="inside">Text inside a web component.</p>';
  }
});

async function run() {
  document.title = 'Shizue test page';
  document.head.insertAdjacentHTML('beforeend', '<meta name="description" content="A page for testing translation.">');
  document.getElementById('page').innerHTML = \`
    <p id="ok">Plain English paragraph to translate.</p>
    <p id="fail">Fail this paragraph at first.</p>
    <p id="korean">이 문단은 이미 한국어로 쓰여 있어서 보내지 않아도 됩니다.</p>
    <p id="private">Write to jane.doe@example.com or call +1 (415) 555-0100, card 4242 4242 4242 4242, key sk-proj-abcdefghijklmnopqrstuvwx1234.</p>
    <p id="link">Read <a href="mailto:jane.doe@example.com" title="Mail jane.doe@example.com" data-user="jane.doe@example.com">the docs</a> now.</p>
    <p id="numbers">Released 2026-11-04 as version 1.2.3 for 1234567890123 users.</p>
    <my-card id="card"></my-card>
  \`;
  fixture.batches = [];
  fixture.contexts = [];
  const translator = new PageTranslator(null);
  translator.activate('Korean_한국어', labels);
  await wait(800);
  let sent = fixture.batches.flat();

  check(sent.includes('Plain English paragraph to translate.'), 'A paragraph was not sent: ' + JSON.stringify(sent));
  check(!sent.some((text) => text.includes('한국어')), 'Korean text was sent for a Korean translation');
  check(!document.querySelector('#korean > shizue-translation-overlay'), 'Korean text got a translation');

  const context = fixture.contexts[0];
  check(context?.title === 'Shizue test page' && context.description === 'A page for testing translation.',
    'Page context not sent: ' + JSON.stringify(context));

  check(!sent.some((text) => /@|4242|555-0100|sk-proj/.test(text)), 'A private value was sent: ' + JSON.stringify(sent));
  check(sent.includes('Write to {{0}} or call {{1}}, card {{2}}, key {{3}}.'), 'Private values not sent as placeholders: ' + JSON.stringify(sent));
  check(sent.includes('Released 2026-11-04 as version 1.2.3 for 1234567890123 users.'), 'Dates or numbers were masked: ' + JSON.stringify(sent));
  const shown = document.querySelector('#private > shizue-translation-overlay')?.textContent ?? '';
  check(shown.includes('jane.doe@example.com') && shown.includes('+1 (415) 555-0100') && shown.includes('4242 4242 4242 4242')
    && shown.includes('sk-proj-abcdefghijklmnopqrstuvwx1234'), 'Private values not put back: ' + shown);
  const link = document.querySelector('#link > shizue-translation-overlay a');
  check(link?.getAttribute('href') === 'mailto:jane.doe@example.com' && link.title === 'Mail jane.doe@example.com',
    'Link lost its address: ' + link?.outerHTML);
  check(!link.hasAttribute('data-user'), 'An attribute that never comes back was sent');

  // Text in an open shadow root is translated, and so is text added there later.
  const card = document.getElementById('card');
  check(sent.includes('Text inside a web component.'), 'Shadow DOM text not sent: ' + JSON.stringify(sent));
  check(card.shadowRoot.querySelector('#inside > shizue-translation-overlay')?.textContent === 'KO: Text inside a web component.',
    'Shadow DOM translation not shown');
  card.shadowRoot.append(Object.assign(document.createElement('p'), { textContent: 'Added later inside the component.' }));
  await wait(1500);
  check(fixture.batches.flat().includes('Added later inside the component.'), 'Text added to a shadow root was not translated');

  // The failed paragraph shows a note with a button; trying again translates it.
  const failed = document.querySelector('#fail > shizue-translation-overlay');
  const retry = failed?.querySelector('button.shizue-retry');
  check(failed?.textContent.includes(labels.failed) && retry?.textContent === labels.retry, 'No retry note: ' + failed?.innerHTML);
  let pageClicks = 0;
  document.getElementById('fail').addEventListener('click', () => pageClicks++);
  fixture.fixed = true;
  retry.click();
  await wait(800);
  check(pageClicks === 0, 'The retry click reached the page');
  check(document.querySelector('#fail > shizue-translation-overlay')?.textContent === 'KO: Fail this paragraph at first.',
    'Trying again did not translate: ' + document.querySelector('#fail > shizue-translation-overlay')?.innerHTML);
  translator.deactivate();

  // With masking off, the values go as they are.
  fixture.storage.TRANSLATION_MASK_PRIVATE = false;
  fixture.batches = [];
  translator.activate('Korean_한국어', labels);
  await wait(800);
  sent = fixture.batches.flat();
  check(sent.some((text) => text.includes('jane.doe@example.com')), 'Masking off still masked: ' + JSON.stringify(sent));
  translator.deactivate();
  fixture.storage = {};
}
run().then(() => { document.body.dataset.result = 'passed'; }, (error) => {
  document.body.dataset.result = 'failed';
  document.getElementById('result').textContent = error.stack;
});
`;

const queueTest = `
import { PageTranslator } from './src/lib/pageTranslator';

const check = (ok, message) => { if (!ok) throw new Error(message); };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const labels = { failed: '번역하지 못했습니다', retry: '다시 시도', key: '번역하지 못했습니다: API 키나 로그인을 확인하세요' };
const names = () => fixture.requests.map((request) => request.texts[0].slice(0, 3)).join();

async function run() {
  // Four paragraphs fill the screen, each long enough to go in a batch of its own.
  const height = Math.ceil(innerHeight / 4);
  document.body.style.margin = '0';
  document.getElementById('page').innerHTML = Array.from({ length: 30 }, (_, i) =>
    '<p id="p' + i + '" style="height: ' + height + 'px; margin: 0; overflow: hidden">P' + String(i).padStart(2, '0') + ' '
      + 'word '.repeat(120) + '</p>').join('');
  window.scrollTo(0, 0);
  fixture.hold = true;
  const translator = new PageTranslator(null);
  translator.activate('Korean_한국어', labels);
  await wait(800);
  check(names() === 'P00,P01,P02', 'Not three batches at once: ' + names());

  // Scrolled down, the paragraphs on screen go before the one scrolled past. Headless Chrome draws
  // no frames here, so the scroll event is sent by hand.
  window.scrollTo(0, 20 * height);
  window.dispatchEvent(new Event('scroll'));
  await wait(800);
  check(scrollY > 0, 'The page did not scroll');
  check(fixture.requests.length === 3, 'More than three batches at once: ' + names());
  fixture.release();
  await wait(300);
  check(names() === 'P00,P01,P02,P20,P21,P22', 'The paragraphs on screen did not go first: ' + names());
  check(document.querySelector('#p0 > shizue-translation-overlay')?.textContent.startsWith('KO: P00'), 'A batch answered was not shown');

  // Turning translation off disconnects the batches on their way, which stops the model.
  const held = fixture.requests.filter((request) => request.open);
  check(held.length === 3, 'Batches on their way: ' + held.length);
  translator.deactivate();
  check(held.every((request) => !request.open), 'A batch on its way was not stopped');
  check(!document.querySelector('shizue-translation-overlay'), 'A loader stayed after turning off');

  // Turned on again, nothing waits for the batches stopped.
  fixture.hold = false;
  translator.activate('Korean_한국어', labels);
  await wait(800);
  for (const i of [20, 21, 22, 23]) {
    check(document.querySelector('#p' + i + ' > shizue-translation-overlay')?.textContent.startsWith('KO: P' + i),
      'P' + i + ' not translated after turning on again');
  }
  translator.deactivate();

  // On again with nothing changed, the page asks for nothing; after the role or terms changed, for all.
  const asked = fixture.requests.length;
  translator.activate('Korean_한국어', labels);
  await wait(800);
  check(fixture.requests.length === asked, 'Translated again with nothing changed');
  translator.deactivate();
  fixture.storage.TRANSLATION_GUIDE = { all: { role: 'news' } };
  translator.activate('Korean_한국어', labels);
  await wait(800);
  check(fixture.requests.slice(asked).flatMap((request) => request.texts).some((text) => text.startsWith('P20')),
    'Not translated again with another role');
  translator.deactivate();
  fixture.storage = {};

  // A failure the reader can fix says why, and trying again still works.
  window.scrollTo(0, 0);
  fixture.failWith = 'key';
  const failing = new PageTranslator(null);
  failing.activate('Korean_한국어', labels);
  await wait(800);
  const note = document.querySelector('#p0 > shizue-translation-overlay');
  check(note?.textContent.includes(labels.key), 'The reason was not shown: ' + note?.textContent);
  fixture.failWith = undefined;
  note.querySelector('button.shizue-retry').click();
  await wait(800);
  check(document.querySelector('#p0 > shizue-translation-overlay')?.textContent.startsWith('KO: P00'), 'Trying again did not translate');
  failing.deactivate();

  // A local model answers one request at a time, so it gets one batch at a time.
  fixture.storage.TRANSLATE_MODEL = 'local:fake';
  fixture.hold = true;
  fixture.requests = [];
  const local = new PageTranslator(null);
  local.activate('Korean_한국어', labels);
  await wait(800);
  check(fixture.requests.length === 1, 'A local model got ' + fixture.requests.length + ' batches at once');
  local.deactivate();
  fixture.storage = {};
  fixture.hold = false;
}
run().then(() => { document.body.dataset.result = 'passed'; }, (error) => {
  document.body.dataset.result = 'failed';
  document.getElementById('result').textContent = error.stack;
});
`;

// Text in a row (a badge, a label with a checkbox) and its translation: Chinese, Japanese and Korean
// wrap at any letter, so beside each other in a tight row both stood in columns one letter wide.
const layoutTest = `
import { PageTranslator } from './src/lib/pageTranslator';

const check = (ok, message) => { if (!ok) throw new Error(message); };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const $ = (selector) => document.querySelector(selector);
const overlay = (id) => $('#' + id + ' > shizue-translation-overlay');
const contents = (node) => { const range = document.createRange(); range.selectNodeContents(node); return range; };
const lines = (node) => new Set(Array.from(contents(node).getClientRects(), (rect) => Math.round(rect.top / 4))).size;
const textOf = (id) => Array.from($('#' + id).childNodes).find((node) => node.nodeType === 3 && node.data.trim());

async function run() {
  document.getElementById('page').innerHTML = \`
    <style>
      #page { font: 12px/18px sans-serif; width: 600px; }
      .row { display: flex; align-items: center; gap: 8px; }
      .icon { width: 16px; height: 16px; flex: none; }
    </style>
    <div class="row" style="width: 260px">
      <input type="checkbox"><span id="badge" class="row" style="padding: 2px 6px">小红书</span>
      <b id="name" style="min-width: 0; overflow: hidden; white-space: nowrap">主号小红书示例号</b>
      <small id="group">户外露营主号</small>
    </div>
    <label id="label" class="row" style="width: 120px"><svg class="icon"></svg>我已核对账号、文案、可见范围与排期</label>
    <div id="pushed" class="row" style="width: 300px">发布素材<svg class="icon" style="margin-left: auto"></svg></div>
    <div id="spread" class="row" style="width: 300px; justify-content: space-between">发布素材<svg class="icon"></svg></div>
    <div id="centered" class="row" style="width: 300px; justify-content: center">发布素材</div>
    <div id="pair" class="row" style="width: 300px; justify-content: center"><svg class="icon"></svg>发布素材</div>
    <div id="wrapping" class="row" style="width: 120px; flex-wrap: wrap"><svg class="icon"></svg>发布素材<svg class="icon"></svg><svg class="icon"></svg><svg class="icon"></svg></div>
    <div id="grid" style="display: grid; grid-template-columns: 16px 1fr; width: 200px"><svg class="icon"></svg>发布素材</div>
    <p id="measured" style="max-width: 40ch">一次上传素材与主文案，按跨平台矩阵组一键错峰群发，并统一追踪全平台发布进度。</p>
  \`;
  const ids = ['badge', 'label', 'pushed', 'spread', 'centered', 'pair', 'wrapping', 'grid'];
  const place = (id) => Array.from($('#' + id).querySelectorAll(':scope > svg'), (icon) => {
    const { left, top } = $('#' + id).getBoundingClientRect();
    const rect = icon.getBoundingClientRect();
    return Math.round(rect.left - left) + ',' + Math.round(rect.top - top);
  }).join(' ');
  const before = Object.fromEntries(ids.map((id) => [id, {
    lines: lines(textOf(id)), icons: place(id), left: contents(textOf(id)).getBoundingClientRect().left - $('#' + id).getBoundingClientRect().left,
  }]));
  const groupLines = lines($('#group').firstChild);
  const measured = $('#measured').getBoundingClientRect().width;

  const translator = new PageTranslator(null);
  translator.activate('Korean_한국어');
  await wait(1500);

  for (const id of ids) {
    const text = contents(textOf(id)).getBoundingClientRect();
    const translation = overlay(id).getBoundingClientRect();
    check(lines(textOf(id)) === before[id].lines, id + ': the original went from ' + before[id].lines + ' to ' + lines(textOf(id)) + ' lines');
    check(translation.top >= text.bottom - 1, id + ': the translation is not under the original');
    check(translation.width >= 48, id + ': the translation stands in a column ' + Math.round(translation.width) + 'px wide');
    check(place(id) === before[id].icons, id + ': icons moved from ' + before[id].icons + ' to ' + place(id));
    if (id !== 'badge') check(Math.abs(text.left - $('#' + id).getBoundingClientRect().left - before[id].left) < 1, id + ': the original moved sideways');
  }
  check(lines($('#group').firstChild) === groupLines, 'The badge squeezed the text next to it');

  // Alone, the translation takes the original's place in the row.
  fixture.setMode('translationOnly');
  await wait(50);
  check(getComputedStyle($('#badge')).display === 'flex', 'The row was still laid out for two texts');
  check(overlay('badge').getBoundingClientRect().width >= 48, 'The translation alone stands in a column');
  // A width in letters of the original (40ch) stays, though the original is hidden by making it 0px.
  check(Math.abs(overlay('measured').getBoundingClientRect().width - measured) < 1,
    'A paragraph ' + measured + 'px wide holds a translation ' + overlay('measured').getBoundingClientRect().width + 'px wide');
  fixture.setMode('bilingual');
  await wait(50);
  check(overlay('badge').getBoundingClientRect().top >= contents(textOf('badge')).getBoundingClientRect().bottom - 1, 'Back to both, they are side by side');

  // The page drops a translation (a re-render), and then translation stops: every row is as it was.
  overlay('pushed').remove();
  await wait(50);
  check(getComputedStyle($('#pushed')).display === 'flex', 'A row stayed changed after the page removed its translation');
  translator.deactivate();
  check(ids.every((id) => getComputedStyle($('#' + id)).display === (id === 'grid' ? 'grid' : 'flex')), 'Turning translation off left a row changed');
  check(Math.abs($('#measured').getBoundingClientRect().width - measured) < 1 && !$('#measured').getAttribute('style').includes('shizue'),
    'Turning translation off left a paragraph changed: ' + $('#measured').getAttribute('style'));
}
run().then(() => { document.body.dataset.result = 'passed'; }, (error) => {
  document.body.dataset.result = 'failed';
  document.getElementById('result').textContent = error.stack;
});
`;

const sentenceTest = `
import { getPageTranslator } from './src/lib/pageTranslator';
import { canTranslateInPlace, clearSentenceTranslations, sentenceContext, toggleSentenceTranslation } from './src/lib/sentenceTranslator';
import { textAtPoint } from './src/lib/textAtPoint';

const check = (ok, message) => { if (!ok) throw new Error(message); };
const equal = (actual, expected, message) =>
  check(actual === expected, message + ': ' + JSON.stringify(actual) + ' is not ' + JSON.stringify(expected));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const page = document.getElementById('page');
const TAG = 'shizue-translation-overlay';
const overlays = () => Array.from(document.querySelectorAll(TAG));
const labels = { failed: 'Not translated', retry: 'Try again' };

// Where the words are on the screen.
const rectOf = (words) => {
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const { data } = walker.currentNode;
    if (!data.includes(words)) continue;
    const range = document.createRange();
    range.setStart(walker.currentNode, data.indexOf(words));
    range.setEnd(walker.currentNode, data.indexOf(words) + words.length);
    return range.getBoundingClientRect();
  }
  throw new Error('Not on the page: ' + words);
};
// What Alt does over the words.
const alt = async (words) => {
  const rect = rectOf(words);
  const found = textAtPoint(rect.left + rect.width / 2, rect.top + rect.height / 2, 'sentence');
  check(found?.kind === 'range', 'No sentence at ' + words);
  toggleSentenceTranslation(found.range, 'Korean_한국어', labels);
  await wait(50);
  // A translation unfolds over 0.3 s, and the text under it moves with it.
  page.getAnimations({ subtree: true }).forEach((animation) => animation instanceof CSSTransition && animation.finish());
};
const show = (html) => { clearSentenceTranslations(); page.innerHTML = html; fixture.batches.length = 0; return page.firstElementChild; };
// The lines of the block in order, translations included.
const linesOf = (element) => element.innerText.split('\\n').map((line) => line.trim()).filter(Boolean);
const THREE = 'The last train leaves at midnight. Nobody waits for it. The station closes after.';

const tests = {
  async 'A sentence in the middle of a paragraph has its translation right under it'() {
    const p = show('<p>' + THREE + '</p>');
    const node = p.firstChild;
    await alt('waits');
    equal(fixture.batches.flat().join('|'), 'Nobody waits for it.', 'sent');
    equal(linesOf(p).join('|'), 'The last train leaves at midnight. Nobody waits for it.|KO: Nobody waits for it.|The station closes after.', 'lines');
    check(rectOf('KO: Nobody').top >= rectOf('waits').bottom - 1, 'The translation is not under its sentence');
    check(rectOf('The station').top >= rectOf('KO: Nobody').bottom - 1, 'The rest is not under the translation');
    // Alt before and after it, in what was cut.
    await alt('train');
    await alt('station');
    equal(linesOf(p).join('|'), ['The last train leaves at midnight.', 'KO: The last train leaves at midnight.', 'Nobody waits for it.',
      'KO: Nobody waits for it.', 'The station closes after.', 'KO: The station closes after.'].join('|'), 'all three');
    // Again, on the sentence or on its translation, takes each away.
    await alt('train');
    await alt('KO: Nobody');
    equal(linesOf(p).join('|'), 'The last train leaves at midnight. Nobody waits for it. The station closes after.|KO: The station closes after.', 'one left');
    await alt('station');
    equal(p.childNodes.length, 1, 'text nodes');
    check(p.firstChild === node && node.data === THREE, 'The paragraph is not as it was: ' + p.innerHTML);
  },
  async 'Source line breaks, links and footnotes stay in the sentence'() {
    const p = show('<p>The last train\\n  leaves at <a href="/m"><em>midnight.</em></a><sup><a href="#1"><span>[</span>1<span>]</span></a></sup><sup>[a]</sup> Nobody waits.</p>');
    await alt('train');
    check(/^The last train\\s+leaves at <a href="\\/m"><em>midnight.<\\/em><\\/a>$/.test(fixture.batches.flat()[0]), 'sent: ' + fixture.batches.flat());
    equal(overlays()[0].previousSibling.textContent, '[a]', 'The translation comes after the footnotes');
    check(overlays()[0].parentElement === p, 'The translation is in the link');
    await alt('Nobody');
    equal(fixture.batches.flat()[1], 'Nobody waits.', 'the sentence after a footnote');
    await alt('train');
    equal(overlays().length, 1, 'translations left');
  },
  async 'A line break the page keeps doesn\\'t leave an empty line'() {
    const lineHeight = 20;
    const p = show('<p style="white-space: pre-wrap; line-height: 20px">First line.\\nSecond line.</p>');
    await alt('First');
    equal(Math.round(rectOf('Second').top - rectOf('KO: First').top), lineHeight, 'pre-wrap');
    const br = show('<p style="line-height: 20px">First line.<br>Second line.</p>');
    await alt('First');
    equal(Math.round(rectOf('Second').top - rectOf('KO: First').top), lineHeight, 'br');
  },
  async 'Text in a row has it under the row, and the row is put back'() {
    const row = show('<div style="display: flex; gap: 6px; width: 300px"><i style="width: 16px; height: 16px"></i>Send the file</div>');
    await alt('Send');
    check(rectOf('KO: Send').top >= rectOf('Send the file').bottom - 1, 'Not under the row');
    await alt('Send');
    equal(getComputedStyle(row).display, 'flex', 'display');
    equal(overlays().length, 0, 'translations');
  },
  async 'Once the page changes the text, no old text or translation stays'() {
    const p = show('<p>' + THREE + '</p>');
    const node = p.firstChild;
    await alt('train');
    await alt('waits');
    // As React does to a text node among others.
    node.data = 'A new text. Of two sentences.';
    await wait(50);
    equal(p.textContent, 'A new text. Of two sentences.', 'new text');
    await alt('two sentences');
    node.remove();
    await wait(50);
    equal(p.textContent, '', 'removed');
    equal(node.data, 'A new text. Of two sentences.', 'the node removed');
    // Changes that leave the text alone, or are elsewhere, change nothing.
    const other = show('<p>' + THREE + '</p>');
    await alt('waits');
    other.className = 'read';
    page.append('Elsewhere');
    await wait(50);
    equal(overlays().length, 1, 'translations');
  },
  async 'Leaving a request on its way stops it, and a failed one can be tried again'() {
    const p = show('<p>' + THREE + '</p>');
    fixture.hold = true;
    await alt('waits');
    check(fixture.requests.at(-1).open, 'Not asked');
    await alt('waits');
    check(!fixture.requests.at(-1).open, 'The request went on');
    equal(p.innerHTML, THREE, 'paragraph');
    fixture.hold = false;
    show('<p>Fail this one. Then go on.</p>');
    await alt('Fail');
    check(overlays()[0].textContent.includes('Not translated'), 'No note: ' + overlays()[0].textContent);
    fixture.fixed = true;
    overlays()[0].querySelector('button').click();
    await wait(50);
    equal(overlays()[0].textContent, 'KO: Fail this one.', 'tried again');
  },
  async 'The original stays in translation only mode, private values stay here, and code is left alone'() {
    fixture.setMode('translationOnly');
    const p = show('<p>Write to kim@example.com today. Then wait.</p>');
    await alt('Write');
    equal(fixture.batches.flat()[0], 'Write to {{0}} today.', 'sent');
    equal(linesOf(p).join('|'), 'Write to kim@example.com today.|KO: Write to kim@example.com today.|Then wait.', 'lines');
    fixture.setMode('bilingual');
    show('<pre><code>const value = 1;</code></pre>');
    const rect = rectOf('value');
    check(!canTranslateInPlace(textAtPoint(rect.left + 3, rect.top + 3, 'sentence').range), 'Code would be translated');
  },
  async 'The sentence a word is in goes without private values and code'() {
    show('<p>Ask <a href="/k">the clerk</a> or kim@example.com, then run <code>train --now</code> today. Then wait.</p>');
    const rect = rectOf('clerk');
    const { range } = textAtPoint(rect.left + 3, rect.top + 3, 'sentence');
    equal(await sentenceContext(range), 'Ask the clerk or …, then run … today.', 'its sentence');
  },
  async 'Page translation starts from the page as it was'() {
    const p = show('<p>' + THREE + '</p>');
    await alt('waits');
    getPageTranslator().activate('Korean_한국어', labels);
    await wait(800);
    equal(linesOf(p).join('|'), THREE + '|KO: ' + THREE, 'lines');
    getPageTranslator().deactivate();
    equal(p.innerHTML, THREE, 'paragraph');
  },
};
(async () => {
  for (const [name, run] of Object.entries(tests)) {
    try { await run(); } catch (error) { throw new Error(name + '\\n' + error.stack); }
  }
})().then(() => { document.body.dataset.result = 'passed'; }, (error) => {
  document.body.dataset.result = 'failed';
  document.getElementById('result').textContent = error.stack;
});
`;

// The look the reader picked: from the first translation on, on those already there when it changes, and
// readable wherever they stand.
const lookTest = `
import { getPageTranslator } from './src/lib/pageTranslator';

const check = (ok, message) => { if (!ok) throw new Error(message); };
const equal = (one, other, message) => check(one === other, message + ': ' + one + ', not ' + other);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const rgb = (color) => color.match(/[\\d.]+/g).slice(0, 3).map(Number);
const luminance = (color) => {
  const [r, g, b] = rgb(color).map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (one, other) => {
  const [dark, light] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
};

(async () => {
  fixture.storage.TRANSLATION_LOOK = { size: 150, opacity: 80, color: '#ffff00', font: 'serif' };
  document.head.insertAdjacentHTML('beforeend', '<style>#page * { font-family: Arial; }</style>');
  document.getElementById('page').innerHTML = \`
    <p id="fixed" style="width: 300px; font-size: 16px; line-height: 24px">A paragraph that is long enough to take <b>several lines</b> with <code>code</code> in a narrow column.</p>
    <p id="normal" style="font-size: 16px; line-height: normal">The browser picks the height of this line.</p>
    <h2 id="heading" style="font-size: 20px; font-weight: 700; letter-spacing: 1px">A heading with spaced letters</h2>
    <div style="background: oklch(0.2 0 0); color: #eeeeee"><p id="dark">A paragraph on a dark ground.</p></div>
    <div style="background: #555555; color: #ffffff"><p id="gray">A paragraph on a gray ground.</p></div>
    <div style="background: linear-gradient(#000, #222); color: #eeeeee"><p id="picture">A paragraph over a picture.</p></div>
    <p id="failed">Fail to translate this paragraph.</p>
  \`;
  getPageTranslator().activate('Korean');
  await wait(1200);
  const of = (id) => document.querySelector('#' + id + ' > shizue-translation-overlay');
  const look = (id) => getComputedStyle(of(id));
  // Headless virtual time doesn't run CSS transitions: read where they end.
  document.querySelectorAll('shizue-translation-overlay').forEach((el) => { el.style.transition = 'none'; });

  equal(look('fixed').fontSize, '24px', 'Size');
  equal(look('fixed').lineHeight, '36px', 'A line height fixed in px did not grow with the letters');
  equal(look('fixed').opacity, '0.8', 'Opacity');
  equal(look('normal').lineHeight, 'normal', 'Line height left to the browser');
  equal(getComputedStyle(document.getElementById('fixed')).fontSize, '16px', 'The original changed size');
  equal(look('fixed').fontFamily, 'serif', 'Font');
  equal(getComputedStyle(of('fixed').querySelector('b')).fontFamily, 'serif', 'The page kept its font on a bold word');
  equal(getComputedStyle(of('fixed').querySelector('code')).fontFamily, 'Arial', 'Code changed its font');

  check(contrast(look('fixed').color, 'rgb(255, 255, 255)') >= 4.5, 'Yellow stayed on white: ' + look('fixed').color);
  equal(look('dark').color, 'rgb(255, 255, 0)', 'Yellow on a dark ground');
  equal(look('picture').color, 'rgb(255, 255, 0)', 'Yellow over a dark picture');
  equal(look('failed').color, getComputedStyle(document.getElementById('failed')).color, 'The failure note took the color');
  equal(look('failed').opacity, '1', 'The failure note is faded');

  fixture.setMode('translationOnly');
  await wait(50);
  equal(look('fixed').fontSize, '24px', 'Size alone');
  equal(look('fixed').lineHeight, '36px', 'Line height alone');
  equal(look('fixed').opacity, '1', 'Opacity alone');
  fixture.setLook({ size: 50 });
  await wait(50);
  equal(look('fixed').fontSize, '8px', 'A new size alone');
  fixture.setMode('bilingual');
  await wait(50);
  equal(look('fixed').fontSize, '8px', 'Size back beside the original');
  equal(look('fixed').lineHeight, '12px', 'Line height back beside the original');

  fixture.setLook({ color: 'mint', font: 'No Such Font' });
  await wait(50);
  equal(look('fixed').color, 'rgb(11, 122, 110)', 'Mint on white');
  equal(look('dark').color, 'rgb(90, 214, 200)', 'Mint on a dark ground');
  check(contrast(look('gray').color, 'rgb(85, 85, 85)') >= 4.5, 'Mint stayed on gray: ' + look('gray').color);
  equal(look('fixed').fontFamily, '"No Such Font", Arial', 'A font that is not installed');

  const px = (value, other, message) => check(Math.abs(parseFloat(value) - other) < 0.05, message + ': ' + value + ', not ' + other + 'px');
  fixture.setLook({ weight: 100, lineHeight: 130, letterSpacing: 5 });
  await wait(50);
  equal(look('fixed').fontWeight, '500', 'Weight');
  equal(look('heading').fontWeight, '800', 'A heading is heavier still');
  px(look('fixed').letterSpacing, 0.8, 'Letter spacing');
  px(look('heading').letterSpacing, 2, 'Letter spacing over what the page has');
  equal(getComputedStyle(document.getElementById('heading')).letterSpacing, '1px', 'The original changed its letter spacing');
  px(look('fixed').lineHeight, 31.2, 'Line height');
  px(look('normal').lineHeight, 29.12, 'Line height over one left to the browser');
  equal(look('failed').letterSpacing, 'normal', 'The failure note is spaced');
  fixture.setMode('translationOnly');
  await wait(50);
  px(look('fixed').lineHeight, 31.2, 'A picked line height alone');
  px(look('normal').lineHeight, 29.12, 'A picked line height alone, over one left to the browser');
  equal(look('heading').fontWeight, '800', 'Weight alone');
  fixture.setLook({ weight: 300, size: 150, lineHeight: 130 });
  await wait(50);
  equal(look('heading').fontWeight, '900', 'The heaviest there is');
  px(look('fixed').lineHeight, 46.8, 'Line height with a size, alone');
  px(look('normal').lineHeight, 43.68, 'Line height with a size, alone, over one left to the browser');
  fixture.setLook({ size: 150 });
  await wait(50);
  equal(look('normal').lineHeight, 'normal', 'Line height left to the browser again, alone');
  fixture.setLook({ size: 150, lineHeight: 130 });
  fixture.setMode('bilingual');
  await wait(50);
  px(look('fixed').lineHeight, 46.8, 'Line height with a size, back beside the original');
  px(look('normal').lineHeight, 43.68, 'Line height with a size, back beside the original, over one left to the browser');

  fixture.setLook({});
  await wait(50);
  equal(look('fixed').fontWeight, '400', 'Weight after a reset');
  equal(look('fixed').letterSpacing, 'normal', 'Letter spacing after a reset');
  equal(look('normal').lineHeight, 'normal', 'Line height left to the browser after a reset');
  equal(look('fixed').fontSize, '16px', 'Size after a reset');
  equal(look('fixed').lineHeight, '24px', 'Line height after a reset');
  equal(look('fixed').opacity, '0.5', 'Opacity after a reset');
  equal(look('fixed').color, getComputedStyle(document.getElementById('fixed')).color, 'Color after a reset');
  equal(look('fixed').fontFamily, 'Arial', 'Font after a reset');
  document.body.dataset.result = 'passed';
})().catch((error) => {
  document.body.dataset.result = 'failed';
  document.getElementById('result').textContent = error.stack;
});
`;

// Figma's release notes: a tag's box has no letters of its own size, and the word inside has one.
const badgeTest = `
import { getPageTranslator } from './src/lib/pageTranslator';

const equal = (one, other, message) => { if (one !== other) throw new Error(message + ': ' + one + ', not ' + other); };
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

(async () => {
  document.getElementById('page').innerHTML = \`
    <div style="display: flex; flex-wrap: wrap; gap: 4px; font-size: 16px; line-height: 24px">
      <div id="tag" style="display: inline-block; flex-shrink: 0; font-size: 0; padding: 4px 8px"><span style="font-size: 12px; line-height: 1">New release</span></div>
      <div id="flat" style="display: inline-block; font-size: 0; line-height: 0"> <span> <span style="font-size: 14px; line-height: 21px">Administration</span></span></div>
    </div>
  \`;
  const check = (id, fontSize, lineHeight, when) => {
    const overlay = document.querySelector('#' + id + ' > shizue-translation-overlay');
    const style = getComputedStyle(overlay);
    equal(style.fontSize, fontSize, id + ' size ' + when);
    equal(style.lineHeight, lineHeight, id + ' line height ' + when);
    equal(overlay.offsetWidth > 40 && overlay.offsetHeight >= parseInt(lineHeight), true, id + ' has room ' + when);
  };
  const both = async (scale, when) => {
    await wait(50);
    check('tag', 12 * scale + 'px', 12 * scale + 'px', when);
    check('flat', 14 * scale + 'px', 21 * scale + 'px', when);
  };
  fixture.mode = 'translationOnly';
  getPageTranslator().activate('Korean');
  await wait(1200);
  await both(1, 'alone');
  fixture.setLook({ size: 150 });
  await both(1.5, 'alone and larger');
  fixture.setMode('bilingual');
  await both(1.5, 'beside the original and larger');
  fixture.setLook({});
  await both(1, 'beside the original');
  fixture.setMode('translationOnly');
  await both(1, 'alone again');
  getPageTranslator().deactivate();
  equal(document.getElementById('tag').innerText.trim(), 'New release', 'The tag after translation stops');
  equal(getComputedStyle(document.querySelector('#tag span')).fontSize, '12px', 'Its size after translation stops');
  document.body.dataset.result = 'passed';
})().catch((error) => {
  document.body.dataset.result = 'failed';
  document.getElementById('result').textContent = error.stack;
});
`;

// Bundles a test script with the stubbed extension APIs and runs it on a page in headless Chrome.
async function runInChrome(script) {
  const directory = await mkdtemp(join(tmpdir(), 'shizue-page-translation-'));
  try {
    const result = await build({ stdin: { contents: script, resolveDir: fileURLToPath(new URL('..', import.meta.url)), loader: 'ts' },
      bundle: true, platform: 'browser', format: 'iife', write: false, logLevel: 'silent',
      banner: { js: prelude }, define: { 'process.env.NODE_ENV': '"development"' } });
    await writeFile(join(directory, 'test.js'), result.outputFiles[0].text);
    const html = join(directory, 'test.html');
    await writeFile(html, '<!doctype html><html><body><div id="page"></div><pre id="result">RUNNING</pre><script src="test.js"></script></body></html>');
    const { stdout } = await promisify(execFile)(chrome, ['--headless=new', '--disable-gpu', '--no-first-run',
      '--no-default-browser-check', '--disable-background-networking', '--user-data-dir=' + join(directory, 'profile'),
      '--dump-dom', '--virtual-time-budget=10000', pathToFileURL(html).href], { timeout: 45000, maxBuffer: 1024 * 1024 });
    assert.match(stdout, /data-result="passed"/, stdout);
  } finally {
    await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  }
}

test('Page translation keeps code and formulas, shows the translation alone when asked, and sets its direction',
  { skip: !chrome && 'Chrome unavailable; set CHROME_BIN', timeout: 60000 }, () => runInChrome(browserTest));

test('Menus, buttons and dates stay on every site; site rules keep to the content and translate a comment whole',
  { skip: !chrome && 'Chrome unavailable; set CHROME_BIN', timeout: 60000 }, () => runInChrome(rulesTest));

test('A failed paragraph can be tried again; same-language text and private values stay; shadow DOM is translated',
  { skip: !chrome && 'Chrome unavailable; set CHROME_BIN', timeout: 60000 }, () => runInChrome(recoveryTest));

test('Batches go three at a time, those on screen first, stop when translation does, and say why they failed',
  { skip: !chrome && 'Chrome unavailable; set CHROME_BIN', timeout: 60000 }, () => runInChrome(queueTest));

test('A translation goes under its original in a row or a grid, and neither is squeezed into a column',
  { skip: !chrome && 'Chrome unavailable; set CHROME_BIN', timeout: 60000 }, () => runInChrome(layoutTest));

test('Translations take the size, color, font, opacity, weight and spacing picked for them, and stay readable',
  { skip: !chrome && 'Chrome unavailable; set CHROME_BIN', timeout: 60000 }, () => runInChrome(lookTest));

test('A translation shows in a box whose own letters have no size, alone and beside the original',
  { skip: !chrome && 'Chrome unavailable; set CHROME_BIN', timeout: 60000 }, () => runInChrome(badgeTest));

test('Alt puts a sentence\'s translation right under it and takes it away, and the page\'s text stays whole',
  { skip: !chrome && 'Chrome unavailable; set CHROME_BIN', timeout: 60000 }, () => runInChrome(sentenceTest));

test('Private values are found without catching dates, versions or plain numbers', async () => {
  const { splitSensitive } = await import('../src/lib/sensitiveText.ts');
  const values = (text) => splitSensitive(text).filter((_, i) => i % 2 === 1);
  assert.deepEqual(values('Mail a.b+c@mail.example.co.kr today'), ['a.b+c@mail.example.co.kr']);
  assert.deepEqual(values('전화 010-1234-5678, 02-123-4567'), ['010-1234-5678', '02-123-4567']);
  assert.deepEqual(values('Card 4111-1111-1111-1111 and 1234 5678 9012 3456'), ['4111-1111-1111-1111']);
  assert.deepEqual(values('Key AKIAIOSFODNN7EXAMPLE and ghp_abcdefghijklmnopqrstuvwxyz0123456789'),
    ['AKIAIOSFODNN7EXAMPLE', 'ghp_abcdefghijklmnopqrstuvwxyz0123456789']);
  assert.deepEqual(values('RRN 900101-1234567'), ['900101-1234567']);
  assert.deepEqual(values('On 2026-11-04, v1.2.3 cost $1,234.56 for 0000000000000 rows.'), []);
});
