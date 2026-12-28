import { PORT_SELECTION_CARD } from '@/config/constants';
import { getCurrentLanguage } from '@/entrypoints/background/states/language';
import { getCurrentTranslateModel } from '@/entrypoints/background/states/models';
import { whenBackgroundStateReady } from '@/entrypoints/background/states/ready';
import { browserControlMarkSplitter } from '@/lib/browserAgent';
import { prepareChromeTranslator, translateOnDevice } from '@/lib/liveCaption/chromeTranslator';
import { getModelInstance, isLocalModel, localContextLength } from '@/lib/models';
import {
  getInitialSystemMessage,
  getReplyPrompt,
  getSelectionActionPrompt,
  getSelectionAskPrompt,
  getSelectionFixPrompt,
  getSelectionRewritePrompt,
} from '@/lib/prompts';
import { chunkParts, thinkTagSplitter } from '@/lib/reasoning';
import { type CardRequest, isWritingTask, REWRITE_STYLES } from '@/lib/selectionCard';
import { trackStreamingTokenUsage } from '@/lib/tokenUsageTracker';
import { errorLog } from '@/logs';
import { chatErrorCode } from '@/services/background/chatgpt';
import {
  fitLocalContext,
  getChatModelPreset,
  reasoningEffortFor,
} from '@/services/background/chatModelHandler';
import { AIMessageChunk, BaseMessage, HumanMessage, SystemMessage } from '@langchain/core/messages';

const promptFor = (req: CardRequest) => {
  const language = req.language ?? getCurrentLanguage();
  switch (req.task) {
    case 'translate':
    case 'writeTranslate':
      return getSelectionActionPrompt(
        'translateSelection',
        req.text,
        req.title,
        language,
        undefined,
        req.sentence
      );
    case 'explain':
      return getSelectionActionPrompt('explainSelection', req.text, req.title, language);
    case 'summarize':
      return getSelectionActionPrompt('summarizeSelection', req.text, req.title, language);
    case 'lookup':
      return getSelectionActionPrompt('xraySelection', req.text, req.title, language, req.xray);
    case 'ask':
      return getSelectionAskPrompt(req.text, req.title, req.question ?? '');
    case 'fix':
      return getSelectionFixPrompt(req.text);
    case 'rewrite':
      return getSelectionRewritePrompt(
        req.text,
        req.style && (REWRITE_STYLES.includes(req.style) || req.style === 'custom')
          ? req.style
          : 'natural',
        req.instruction
      );
    case 'reply':
      return getReplyPrompt(req.text, req.title, req.question);
  }
};

const isCardRequest = (msg: any): msg is CardRequest =>
  typeof msg?.text === 'string' &&
  msg.text.trim() !== '' &&
  typeof msg.title === 'string' &&
  [
    'translate',
    'explain',
    'summarize',
    'lookup',
    'ask',
    'fix',
    'rewrite',
    'writeTranslate',
    'reply',
  ].includes(msg.task);

// The answer of a selection toolbar card (components/SelectionToolbar). Unlike the side panel's
// chat it keeps nothing: the request comes from a page's content script, whose shadow root the page
// can read, so it goes without the user's custom instructions and remembered facts, and the answer
// is stored nowhere. The text streams back as `{delta}`, then `{done}` or `{error, code}`; the card
// disconnects to stop it.
const streamCard = async (
  req: CardRequest,
  post: (message: object) => void,
  signal: AbortSignal
) => {
  // Translations go to the translation model, as page translation does; the rest to the chat model.
  const translating = req.task === 'translate' || req.task === 'writeTranslate';
  const modelPreset = getChatModelPreset(translating ? getCurrentTranslateModel() : undefined);
  const writing = isWritingTask(req.task);
  // Translating and editing text needs no thinking; the reading answers think as the chat does.
  const fast = writing || req.task === 'translate';
  const llm = getModelInstance({
    streaming: true,
    temperature: 0.3,
    fast,
    reasoningEffort: fast ? undefined : await reasoningEffortFor(modelPreset.modelName),
    modelPreset,
  });
  // The persona's tone and language rules would bend text being written, so those go alone.
  const messages: BaseMessage[] = [
    ...(writing ? [] : [new SystemMessage(getInitialSystemMessage(getCurrentLanguage()))]),
    new HumanMessage(promptFor(req)),
  ];
  const local = modelPreset.localModel;
  const fitted =
    local?.kind === 'ollama'
      ? fitLocalContext(messages, localContextLength(local))
      : { messages, truncated: false };
  if (fitted.truncated) post({ contextTruncated: true });

  const splitThinkTag = isLocalModel(modelPreset.modelName) ? thinkTagSplitter() : null;
  const markSplitter = browserControlMarkSplitter();
  let aggregated: AIMessageChunk | undefined;
  let thinking = false;
  for await (const chunk of await llm.stream(fitted.messages, { signal })) {
    const parts = chunkParts(chunk);
    delete chunk.additional_kwargs.__raw_response;
    aggregated = aggregated ? aggregated.concat(chunk) : chunk;
    const tagged = splitThinkTag ? splitThinkTag(parts.text) : { text: parts.text, reasoning: '' };
    if (!thinking && (parts.reasoning || tagged.reasoning)) {
      thinking = true;
      post({ thinking: true });
    }
    const text = markSplitter.push(tagged.text).text;
    if (text) post({ delta: text });
  }
  const rest = markSplitter.flush();
  if (rest) post({ delta: rest });
  if (aggregated) await trackStreamingTokenUsage(modelPreset, aggregated);
};

// A word and its sentence translated by Chrome's own translator, which knows the word alone: the
// sentence shows which sense it has there. False when Chrome can't translate from the page's language,
// or the page is in the reader's own: the model answers then.
const translateWithChrome = async (
  req: CardRequest,
  from: string,
  post: (message: object) => void
) => {
  const language = req.language ?? getCurrentLanguage();
  // Said again each second, which also keeps the worker from stopping while the model downloads.
  const waiting = setInterval(() => post({ preparing: true }), 1000);
  await prepareChromeTranslator(from, language).finally(() => clearInterval(waiting));
  const texts = [req.text, ...(req.sentence && req.sentence !== req.text ? [req.sentence] : [])];
  const translated = await translateOnDevice(from, language, texts);
  if (!translated || translated === texts) return false;
  const [word, sentence] = translated;
  post({ delta: word });
  if (sentence) post({ sentence });
  return true;
};

export const selectionCardPortListeners = () => {
  chrome.runtime.onConnect.addListener((port) => {
    if (port.name !== PORT_SELECTION_CARD) return;
    const controller = new AbortController();
    port.onDisconnect.addListener(() => controller.abort());
    const post = (message: object) => {
      if (controller.signal.aborted) return;
      try {
        port.postMessage(message);
      } catch {
        controller.abort();
      }
    };

    // Safari can deliver the first message twice (see sidepanel.ts).
    let answered = false;
    port.onMessage.addListener(async (msg) => {
      if (answered) return;
      answered = true;
      if (!isCardRequest(msg)) {
        post({ error: 'Bad request' });
        return;
      }
      await whenBackgroundStateReady();
      try {
        if (!msg.chromeFrom || !(await translateWithChrome(msg, msg.chromeFrom, post))) {
          await streamCard(msg, post, controller.signal);
        }
        post({ done: true });
      } catch (error) {
        if (controller.signal.aborted) return;
        errorLog('[selectionCard] answer failed:', error);
        post({ error: (error as Error).message ?? String(error), code: chatErrorCode(error) });
      }
    });
  });
};
