import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { rm } from 'node:fs/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';

const bundle = async (entry) => {
  const outfile = fileURLToPath(new URL(`../.wxt/chat-reasoning-${randomUUID()}.mjs`, import.meta.url));
  await build({ entryPoints: [fileURLToPath(new URL(entry, import.meta.url))], outfile, bundle: true,
    platform: 'node', format: 'esm', packages: 'external', logLevel: 'silent' });
  after(() => rm(outfile, { force: true }));
  return import(pathToFileURL(outfile).href);
};

const { chunkParts, thinkTagSplitter, thinkingSeconds } = await bundle('../src/lib/reasoning.ts');
const { effortWithin } = await bundle('../src/lib/reasoning.ts');
const { getModelInstance, getWebSearchModelInstance, modelSupportsReasoningEffort, defaultThinkingFor, reasoningEffortsFor } = await bundle('../src/lib/models.ts');

test('Thinking is read from where each provider puts it, apart from the answer', () => {
  // Anthropic thinking blocks.
  assert.deepEqual(chunkParts({ content: [{ type: 'thinking', thinking: 'Weighing it.' }], text: '' }),
    { text: '', reasoning: 'Weighing it.' });
  // Gemini thought parts are text blocks marked as thoughts.
  assert.deepEqual(chunkParts({ content: [{ type: 'text', text: 'Plan.', thought: true }, { type: 'text', text: 'Answer' }], text: 'Plan.Answer' }),
    { text: 'Answer', reasoning: 'Plan.' });
  // DeepSeek, Ollama and LM Studio.
  assert.deepEqual(chunkParts({ content: '', text: '', additional_kwargs: { reasoning_content: 'Hmm.' } }),
    { text: '', reasoning: 'Hmm.' });
  // OpenRouter's raw chunk.
  assert.deepEqual(chunkParts({ content: 'Hi', text: 'Hi', additional_kwargs: { __raw_response: { choices: [{ delta: { reasoning: 'Greet.' } }] } } }),
    { text: 'Hi', reasoning: 'Greet.' });
  // Plain answers are left as they were.
  assert.deepEqual(chunkParts({ content: [{ type: 'text', text: 'Hello' }], text: 'Hello' }), { text: 'Hello', reasoning: '' });
});

test('A leading <think> block becomes thinking, even split across deltas', () => {
  const split = thinkTagSplitter();
  const parts = ['  <thi', 'nk>Let me ', 'see.</th', 'ink>\n\n', 'Hello', ' there'].map(split);
  assert.equal(parts.map((p) => p.reasoning).join(''), 'Let me see.');
  assert.equal(parts.map((p) => p.text).join(''), 'Hello there');

  const empty = thinkTagSplitter();
  assert.equal(['<think></think>', '\n', 'Answer'].map(empty).map((p) => p.text).join(''), 'Answer');

  const plain = thinkTagSplitter();
  assert.equal(['No think ', 'here <think>'].map(plain).map((p) => p.text).join(''), 'No think here <think>');
  assert.equal(thinkingSeconds(200), 1);
  assert.equal(thinkingSeconds(12_400), 12);
});

test('The thinking effort maps onto each provider, and models without one take none', () => {
  const keys = { openaiKey: 'k', openrouterKey: 'k', anthropicKey: 'k', geminiKey: 'k' };
  const params = (modelName, reasoningEffort, connectionMode = 'direct') =>
    getModelInstance({ modelPreset: { modelName, connectionMode, ...keys }, streaming: true, reasoningEffort }).invocationParams();

  assert.equal(params('gpt', 'low').reasoning_effort, 'low');
  assert.equal(params('gpt-mini', 'low').reasoning_effort, 'none');
  assert.equal(params('gpt', 'high').reasoning_effort, 'high');
  assert.equal(params('gpt', undefined).reasoning_effort, undefined);

  assert.equal(params('gpt', 'high', 'openrouter').reasoning.effort, 'high');
  assert.equal(params('deepseek-flash', 'low', 'openrouter').reasoning.enabled, false);
  assert.equal(params('deepseek-pro', undefined, 'openrouter').reasoning.effort, 'high');

  const high = params('claude-sonnet', 'high');
  assert.deepEqual(high.thinking, { type: 'adaptive', display: 'summarized' });
  assert.equal(high.output_config?.effort ?? high.outputConfig?.effort, 'high');
  assert.equal(high.max_tokens, 32_000);
  const low = params('claude-sonnet', 'low');
  assert.equal(low.output_config?.effort ?? low.outputConfig?.effort, 'low');
  assert.ok(!low.thinking || low.thinking.type === 'disabled', JSON.stringify(low.thinking));

  assert.equal(modelSupportsReasoningEffort('gpt'), true);
  assert.equal(modelSupportsReasoningEffort('claude-haiku'), true);
  assert.equal(modelSupportsReasoningEffort('gemma'), false);
  assert.equal(modelSupportsReasoningEffort('chatgpt:gpt-6.2-sol'), true);
  const server = { kind: 'ollama', baseUrl: 'http://localhost:11434', models: [
    { id: 'qwen3.5:9b', supportsImages: false, supportsThinking: true },
    { id: 'gemma4:12b', supportsImages: true, supportsThinking: false }] };
  assert.equal(modelSupportsReasoningEffort('local:qwen3.5:9b', server), true);
  assert.equal(modelSupportsReasoningEffort('local:gemma4:12b', server), false);
});

test('Models the list sets to think by default think at the medium effort, with the thinking shown', () => {
  const keys = { openaiKey: 'k', openrouterKey: 'k', anthropicKey: 'k', geminiKey: 'k' };
  const params = (modelName, options, connectionMode = 'direct') =>
    getModelInstance({ modelPreset: { modelName, connectionMode, ...keys }, streaming: true, ...options }).invocationParams({});

  // A ChatGPT account model follows the OpenAI slot with the same model.
  const models = ['gpt', 'gpt-astra', 'chatgpt:gpt-6.2-sol', 'chatgpt:gpt-6.3-astra', 'gemini-carbon', 'claude-opus', 'claude-fable', 'deepseek-pro',
    'gpt-terra', 'claude-sonnet', 'gemini-flash', 'chatgpt:gpt-6.1-terra', 'chatgpt:unknown', 'local:qwen3.5:9b'];
  assert.deepEqual(models.map(defaultThinkingFor), ['medium', 'medium', 'medium', 'medium', 'medium', 'medium', 'high', 'high',
    undefined, undefined, undefined, undefined, undefined, undefined]);

  // What each provider is sent at those efforts.
  assert.equal(params('gpt-astra', { reasoningEffort: 'medium' }).reasoning_effort, 'medium');
  assert.equal(params('gemini-carbon', { reasoningEffort: 'medium' }, 'openrouter').reasoning.effort, 'medium');
  assert.equal(params('claude-opus', { reasoningEffort: 'high' }, 'openrouter').reasoning.effort, 'high');
  const fable = params('claude-fable', { reasoningEffort: 'high' });
  assert.deepEqual(fable.thinking, { type: 'adaptive', display: 'summarized' });
  // Opus 5.6's own default is medium: it thinks there, and the thinking is shown.
  const opus = params('claude-opus', { reasoningEffort: 'medium' });
  assert.deepEqual([opus.output_config?.effort ?? opus.outputConfig?.effort, opus.thinking, opus.max_tokens],
    ['medium', { type: 'adaptive', display: 'summarized' }, 32_000]);
  assert.deepEqual(params('gemini-carbon', { reasoningEffort: 'medium' }).generationConfig.thinkingConfig, { includeThoughts: true, thinkingLevel: 'MEDIUM' });

  // Carbon and 3.8 Flash have no 'minimal': their fast calls think at low, with no thoughts mixed into the text.
  assert.deepEqual(params('gemini-carbon', { fast: true, streaming: false }).generationConfig.thinkingConfig, { includeThoughts: false, thinkingLevel: 'LOW' });
  assert.deepEqual(params('gemini-flash', { fast: true, streaming: false }).generationConfig.thinkingConfig, { includeThoughts: false, thinkingLevel: 'LOW' });
  assert.deepEqual(params('gemini-flash-lite', { fast: true, streaming: false }).generationConfig.thinkingConfig, { includeThoughts: false, thinkingLevel: 'MINIMAL' });
  assert.deepEqual(params('gemma', { streaming: false }).generationConfig.thinkingConfig, { includeThoughts: false, thinkingLevel: 'MINIMAL' });
});

test('Browser control thinks at Low until the user picks an effort, on the models that did as well there', async () => {
  const stored = {};
  globalThis.chrome = {
    runtime: { id: 'test', getURL: (path) => path, getManifest: () => ({ version: '0' }) },
    storage: { local: { get: async (key) => ({ [key]: stored[key] }), set: async () => {} }, onChanged: { addListener() {} } },
    i18n: { getUILanguage: () => 'en' },
  };
  const { agentEffortFor } = await bundle('../src/services/background/chatModelHandler.ts');
  const efforts = (models) => Promise.all(models.map(agentEffortFor));
  const lowered = ['gpt', 'gpt-astra', 'chatgpt:gpt-6.2-sol', 'claude-fable', 'claude-opus', 'claude-sonnet'];
  const kept = ['gpt-terra', 'gpt-mini', 'claude-haiku', 'gemini-carbon', 'gemini-flash', 'deepseek-pro', 'chatgpt:unknown', 'gemma'];
  const own = [undefined, undefined, undefined, 'medium', undefined, 'high', undefined, undefined];
  assert.deepEqual(await efforts(lowered), lowered.map(() => 'low'));
  assert.deepEqual(await efforts(kept), own);
  // 'medium' is what the menu shows before anything is picked.
  stored.REASONING_EFFORT = 'medium';
  assert.deepEqual(await efforts(lowered), lowered.map(() => 'low'));
  stored.REASONING_EFFORT = 'high';
  assert.deepEqual(await efforts([...lowered, 'claude-haiku', 'gemini-carbon']), [...lowered, 'claude-haiku', 'gemini-carbon'].map(() => 'high'));
});

test('Extra and Max are offered only for the models that take them, and a choice above a model runs at its highest', () => {
  const keys = { openaiKey: 'k', openrouterKey: 'k', anthropicKey: 'k', geminiKey: 'k' };
  const params = (modelName, reasoningEffort, connectionMode = 'direct') =>
    getModelInstance({ modelPreset: { modelName, connectionMode, ...keys }, streaming: true, reasoningEffort }).invocationParams({});
  const all = ['low', 'medium', 'high', 'xhigh', 'max'];
  const base = ['low', 'medium', 'high'];
  const server = { kind: 'ollama', baseUrl: 'http://localhost:11434', models: [{ id: 'qwen3.5:9b', supportsImages: false, supportsThinking: true }] };
  for (const [model, efforts] of [
    ['gpt', all], ['gpt-astra', all], ['gpt-terra', all], ['gpt-mini', all],
    ['claude-fable', all], ['claude-opus', all], ['claude-sonnet', all], ['claude-haiku', all],
    ['chatgpt:gpt-6.2-sol', all], ['chatgpt:unknown', base],
    ['deepseek-pro', ['low', 'medium', 'high', 'max']], ['deepseek-flash', ['low', 'medium', 'high', 'max']],
    ['gemini-carbon', base], ['gemini-flash', base], ['gemini-flash-lite', base], ['gemma', []],
    ['local:qwen3.5:9b', base],
  ]) assert.deepEqual(reasoningEffortsFor(model, server), efforts, model);

  // The choice stays; each model runs at the highest of its efforts at or below it.
  assert.equal(effortWithin('max', all), 'max');
  assert.equal(effortWithin('max', base), 'high');
  assert.equal(effortWithin('xhigh', ['low', 'medium', 'high', 'max']), 'high');
  assert.equal(effortWithin('medium', base), 'medium');

  // What each provider is sent.
  assert.equal(params('gpt', 'xhigh').reasoning_effort, 'xhigh');
  assert.equal(params('gpt-mini', 'max').reasoning_effort, 'max');
  assert.equal(params('claude-opus', 'max', 'openrouter').reasoning.effort, 'max');
  assert.equal(params('deepseek-pro', 'max', 'openrouter').reasoning.effort, 'max');
  const max = params('claude-sonnet', 'max');
  assert.deepEqual([max.output_config?.effort ?? max.outputConfig?.effort, max.thinking, max.max_tokens],
    ['max', { type: 'adaptive', display: 'summarized' }, 64_000]);
  const xhigh = params('claude-haiku', 'xhigh');
  assert.deepEqual([xhigh.output_config?.effort ?? xhigh.outputConfig?.effort, xhigh.max_tokens], ['xhigh', 64_000]);
  // Without thinking, Haiku 5.5 isn't left at LangChain's 4,096 fallback, which cut answers short.
  assert.equal(params('claude-haiku', undefined).max_tokens, 16_384);
  assert.equal(params('claude-haiku', 'low').max_tokens, 16_384);
  assert.equal(params('claude-sonnet', undefined).max_tokens, 16_384);
});

test('With web search, the model decides when to search and keeps its thinking effort', () => {
  const keys = { openaiKey: 'k', openrouterKey: 'k', anthropicKey: 'k', geminiKey: 'k' };
  const search = (modelName, connectionMode = 'direct') =>
    getWebSearchModelInstance({ modelPreset: { modelName, connectionMode, ...keys }, streaming: true, reasoningEffort: 'high' });

  // OpenAI: the search tool moves the request to the Responses API, where the effort has its own shape.
  const params = search('gpt').invocationParams({});
  assert.deepEqual(params.tools, [{ type: 'web_search' }]);
  assert.deepEqual(params.reasoning, { effort: 'high' });
  assert.equal(params.reasoning_effort, undefined);
  assert.deepEqual(params.include, ['web_search_call.action.sources']);

  // OpenRouter: its server tool, which the model calls when it needs to, instead of the web plugin
  // that searched before every answer. The request stays on Chat Completions.
  const openrouter = search('claude-opus', 'openrouter').invocationParams();
  assert.deepEqual(openrouter.tools, [{ type: 'openrouter:web_search', parameters: { max_results: 5, max_uses: 5 } }]);
  assert.equal(openrouter.plugins, undefined);
  assert.deepEqual(openrouter.reasoning, { effort: 'high' });
});

test('A chat with a Claude API key caches its turns; one-off requests and other providers send no cache_control', () => {
  const keys = { openaiKey: 'k', openrouterKey: 'k', anthropicKey: 'k', geminiKey: 'k' };
  const model = (modelName, options = {}, connectionMode = 'direct') =>
    getModelInstance({ modelPreset: { modelName, connectionMode, ...keys }, streaming: true, ...options });
  // The breakpoint is a call option, which the chat's binding hands to every request.
  const chat = model('claude-opus', { promptCache: true });
  assert.deepEqual(chat.bound.invocationParams(chat.config).cache_control, { type: 'ephemeral' });
  assert.equal(model('claude-opus', { fast: true }).invocationParams({}).cache_control, undefined);
  assert.equal(model('gpt-astra', { promptCache: true }).invocationParams({}).cache_control, undefined);
  assert.equal(model('claude-opus', { promptCache: true }, 'openrouter').invocationParams({}).cache_control, undefined);
});

test('The cache breakpoint reaches the streamed request the chat sends', async () => {
  const chat = getModelInstance({
    modelPreset: { modelName: 'claude-opus', connectionMode: 'direct', anthropicKey: 'k' },
    streaming: true,
    promptCache: true,
  });
  let sent;
  chat.bound.createStreamWithRetry = async (request) => {
    sent = request;
    throw new Error('not sent');
  };
  await assert.rejects(async () => {
    for await (const _ of await chat.stream('Hello', { signal: new AbortController().signal })) {
      // Nothing streams.
    }
  }, /not sent/);
  assert.deepEqual(sent.cache_control, { type: 'ephemeral' });
});
