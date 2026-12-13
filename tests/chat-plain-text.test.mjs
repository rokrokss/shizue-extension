import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';

const temporaries = [];
after(() => Promise.all(temporaries.map((file) => rm(file, { force: true }))));
const load = async (source) => {
  const temporary = fileURLToPath(
    new URL(`../.wxt/chat-plain-text-${randomUUID()}.mjs`, import.meta.url)
  );
  temporaries.push(temporary);
  await build({
    entryPoints: [fileURLToPath(new URL(source, import.meta.url))],
    outfile: temporary,
    bundle: true,
    platform: 'node',
    format: 'esm',
    packages: 'external',
    logLevel: 'silent',
  });
  return import(pathToFileURL(temporary).href);
};

const { plainText } = await load('../src/lib/plainText.ts');

test('bold and italic lose their marks, also next to Korean', () => {
  assert.equal(plainText('**ㅁㄴㅇㄹ**'), 'ㅁㄴㅇㄹ');
  assert.equal(plainText('**‘불가’**입니다'), '‘불가’입니다');
  assert.equal(plainText('*강조*는 __굵게__ _기울임_ ***둘 다***'), '강조는 굵게 기울임 둘 다');
});

test('headings, lists, quotes, rules and tables read as one line', () => {
  assert.equal(
    plainText('## 요약\n\n- **핵심**: 내용\n1. 둘째\n- [x] 끝난 일\n\n> 인용\n\n---\n끝'),
    '요약 핵심: 내용 둘째 끝난 일 인용 끝'
  );
  assert.equal(plainText('| 이름 | 값 |\n|---|:-:|\n| a | 1 |'), '이름 값 a 1');
});

test('links keep their words; citations and page line numbers go', () => {
  // As OpenAI's web search writes them, and as tidyCitations marks them for the chat.
  assert.equal(
    plainText(
      '맑습니다 ([기상청](https://www.weather.go.kr)). ' +
        '내일은 흐림.([기상청](https://www.weather.go.kr/), [KBS](https://news.kbs.co.kr/a_(b))) ' +
        '끝 [¶12] [¶3-5]'
    ),
    '맑습니다. 내일은 흐림. 끝'
  );
  assert.equal(
    plainText('맑습니다. [기상청](https://www.weather.go.kr "sz-citation") 내일은'),
    '맑습니다. 내일은'
  );
  assert.equal(plainText('[문서](https://en.wikipedia.org/wiki/A_(b))를 보세요'), '문서를 보세요');
  assert.equal(
    plainText('![그림](https://example.com/a.png) <https://example.com>'),
    '그림 https://example.com'
  );
  assert.equal(plainText('[12:34] 시작'), '[12:34] 시작');
});

test('code keeps what is written in it; a chart block has no words', () => {
  assert.equal(plainText('**`npm install`** 후 `__init__`'), 'npm install 후 __init__');
  assert.equal(
    plainText('설명\n```js\nconst a = **b**;\n```\n```chart\n{"type":"bar"}\n```\n끝'),
    '설명 const a = **b**; 끝'
  );
});

test('what only looks like a mark stays', () => {
  const asWritten = 'snake_case_name, 2 * 3 * 4, 3~5일, ~~취소~~';
  assert.equal(plainText(asWritten), asWritten);
  assert.equal(plainText('\\*별표\\* 그대로'), '*별표* 그대로');
});
