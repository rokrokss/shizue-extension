import {
  MESSAGE_CAN_CHROME_TRANSLATE,
  MESSAGE_CANCEL_NOT_STARTED_MESSAGE,
  MESSAGE_FETCH_YOUTUBE_PLAYER,
  MESSAGE_FETCH_LINK_PREVIEW,
  MESSAGE_SUMMARIZE_LINK_PREVIEW,
  MESSAGE_FRAME_TRANSLATION_STATE,
  MESSAGE_INJECT_NETFLIX_BRIDGE,
  MESSAGE_INJECT_TRACK_CAPTIONS,
  MESSAGE_INJECT_TWITCH_BRIDGE,
  MESSAGE_SCC_CAPTION_SNAPSHOT,
  MESSAGE_SCC_SET_HIDDEN,
  MESSAGE_LOAD_THREAD,
  MESSAGE_LOOKUP_WORD,
  MESSAGE_OPEN_PANEL,
  MESSAGE_READ_PDF_TAB,
  MESSAGE_READ_TAB_VIDEO_TRANSCRIPT,
  MESSAGE_READ_VIDEO_TRANSCRIPT,
  MESSAGE_WAIT_PANEL_SUMMARY,
  MESSAGE_SET_PANEL_OPEN_OR_NOT,
  MESSAGE_SET_DRAG_FREE,
  MESSAGE_TRANSLATE_FRAMES,
  MESSAGE_REMEMBER_THREAD,
  MESSAGE_SUGGEST_QUESTIONS,
  MESSAGE_PICK_OPEN_TABS,
  MESSAGE_HISTORY_SEARCH_TERMS,
  MESSAGE_BRAIN_SETTINGS,
  MESSAGE_BRAIN_ALLOWED,
  MESSAGE_BRAIN_READ,
  MESSAGE_BRAIN_CONVERSATION,
  MESSAGE_AGENT_RESUME,
  MESSAGE_AGENT_STOP,
  MESSAGE_FORM_FILL_PROPOSE,
  MESSAGE_TRANSLATE_IMAGE,
  MESSAGE_SAVE_WORD,
  MESSAGE_SAVE_MEMO,
  MESSAGE_TRANSLATE_LIVE_CAPTION,
  MESSAGE_TRANSLATE_SUBTITLES,
  MESSAGE_WARM_UP_TRANSLATION,
  SUMMARY_PAGE_TEXT_MAX_CHARS,
} from '@/config/constants';
import { openPanel, togglePanel } from '@/entrypoints/background/sidepanel';
import { DRAG_FREE_CSS, setDragFreeInFrame } from '@/lib/dragFree';
import { addWord, createMemo, db, getLatestMessageForThread, loadThread } from '@/lib/indexDB';
import { canChromeTranslateInto } from '@/lib/liveCaption/chromeTranslator';
import { parsePlayerResponse } from '@/lib/youtube';
import { getChatModelHandler } from '@/services/background/chatModelHandler';
import {
  brainAllowed,
  connectBrain,
  disconnectBrain,
  readBrain,
  readBrainConversation,
} from '@/services/background/brain';
import { historySearchTerms, pickOpenTabs } from '@/services/background/chatLookupHandler';
import { translateImage } from '@/services/background/imageTranslationHandler';
import { proposeFormFill } from '@/services/background/formFillHandler';
import { fetchLinkPreview, summarizeLinkPreview } from '@/services/background/linkPreview';
import { resumeAgentInTab, stopAgentInTab } from '@/services/background/browserAgentHandler';
import { pauseBridgeInTab } from '@/services/background/nativeBridge';
import { getTranslationHandler } from '@/services/background/translationHandler';
import { openPanelForSummary, waitForPanelSummary } from '@/services/background/panelSummary';
import { readPdf } from '@/services/background/pdfTab';
import type { PageRead } from '@/lib/tabText';

async function handleSetPanelOpenOrNot(
  msg: any,
  sendResponse: (response?: any) => void,
  sender: chrome.runtime.MessageSender
) {
  await togglePanel(sender.tab?.windowId, sender.tab?.id);
  sendResponse({ status: 'success' });
}

async function handleLoadThread(msg: any, sendResponse: (response?: any) => void) {
  const data = await loadThread(msg.threadId);
  sendResponse(
    data
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        actionType: m.actionType,
        summaryTitle: m.summaryTitle,
        summaryPageLink: m.summaryPageLink,
        summaryVideo: m.summaryVideo,
        summaryCaptions: m.summaryCaptions,
        summaryPdf: m.summaryPdf,
        summaryStoryboard: m.summaryStoryboard,
        summaryMode: m.summaryMode,
        selectionText: m.selectionText,
        translateMode: m.translateMode ?? false,
        done: m.done,
        images: m.images,
        attachments: m.attachments,
        webSearch: m.webSearch,
        sources: m.sources,
        onInterrupt: m.onInterrupt,
        stopped: m.stopped,
        errorMessage: m.errorMessage,
        errorCode: m.errorCode,
        contextTruncated: m.contextTruncated,
      }))
  );
}

async function handleLatestMessageForThread(msg: any, sendResponse: (response?: any) => void) {
  const latestMessage = await getLatestMessageForThread(msg.threadId);
  if (
    latestMessage &&
    !latestMessage.done &&
    !latestMessage.onInterrupt &&
    !latestMessage.stopped &&
    latestMessage.role === 'ai'
  ) {
    await db.messages.update(latestMessage.id, { stopped: true });
  }
  sendResponse({ status: 'success' });
}

async function handleOpenPanel(
  msg: any,
  sendResponse: (response?: any) => void,
  sender: chrome.runtime.MessageSender
) {
  if (msg.summarizePage === true && sender.tab?.id !== undefined) {
    try {
      await openPanelForSummary(sender.tab.id, sender.tab.windowId);
    } catch (error) {
      // The page tells the user why when the page itself is the reason, such as a PDF with no text.
      sendResponse({ status: 'error', reason: (error as { reason?: string }).reason });
      return;
    }
  } else {
    await openPanel(sender.tab?.windowId, sender.tab?.id);
  }
  sendResponse({ status: 'success' });
}

async function handleWaitPanelSummary(_msg: any, sendResponse: (response?: any) => void) {
  await waitForPanelSummary();
  sendResponse({ status: 'success' });
}

// Answered at once: the warming goes on by itself.
async function handleWarmUpTranslation(_msg: any, sendResponse: (response?: any) => void) {
  sendResponse({ success: true });
  await getTranslationHandler().warmUp();
}

async function handleTranslateLiveCaption(msg: any, sendResponse: (response?: any) => void) {
  const { lines, context, targetLanguage, metadata } = msg;
  sendResponse(
    await getTranslationHandler().translateLiveCaption(lines, context, targetLanguage, metadata)
  );
}

async function handleTranslateSubtitles(msg: any, sendResponse: (response?: any) => void) {
  const { lines, context, following, targetLanguage, metadata } = msg;
  sendResponse(
    await getTranslationHandler().translateSubtitles(lines, context, following, targetLanguage, metadata)
  );
}

// The Twitch caption script asks for its MAIN-world bridge when the tab predates the extension's
// install or update (recovery injects isolated scripts only).
async function handleInjectTwitchBridge(
  _msg: any,
  sendResponse: (response?: any) => void,
  sender: chrome.runtime.MessageSender
) {
  if (sender.tab?.id === undefined) return sendResponse({ status: 'error' });
  await chrome.scripting.executeScript({
    target: { tabId: sender.tab.id, frameIds: [sender.frameId ?? 0] },
    world: 'MAIN',
    files: ['content-scripts/twitch-player-bridge.js'],
  });
  sendResponse({ status: 'success' });
}

// The caption script for a frame whose <video> has a caption track, with the fonts it draws in.
async function handleInjectTrackCaptions(
  _msg: any,
  sendResponse: (response?: any) => void,
  sender: chrome.runtime.MessageSender
) {
  if (sender.tab?.id === undefined) return sendResponse({ status: 'error' });
  const target = sender.documentId
    ? { tabId: sender.tab.id, documentIds: [sender.documentId] }
    : { tabId: sender.tab.id, frameIds: [sender.frameId ?? 0] };
  // The top frame has the fonts from the manifest, and Firefox refuses a stylesheet twice.
  if (sender.frameId) {
    await chrome.scripting.insertCSS({ target, files: ['fonts/fonts.css'] }).catch(() => {});
  }
  await chrome.scripting.executeScript({ target, files: ['content-scripts/track-caption.js'] });
  sendResponse({ status: 'success' });
}

// Likewise for the Netflix caption script and its player bridge.
async function handleInjectNetflixBridge(
  _msg: any,
  sendResponse: (response?: any) => void,
  sender: chrome.runtime.MessageSender
) {
  if (sender.tab?.id === undefined) return sendResponse({ status: 'error' });
  await chrome.scripting.executeScript({
    target: { tabId: sender.tab.id, frameIds: [sender.frameId ?? 0] },
    world: 'MAIN',
    files: ['content-scripts/netflix-player-bridge.js'],
  });
  sendResponse({ status: 'success' });
}

// Stream Closed Captioner text comes from a nested extension frame; the caption script runs in
// the tab's top frame.
async function handleSccCaptionSnapshot(
  msg: any,
  sendResponse: (response?: any) => void,
  sender: chrome.runtime.MessageSender
) {
  if (sender.tab?.id !== undefined) {
    await chrome.tabs
      .sendMessage(sender.tab.id, { action: MESSAGE_SCC_CAPTION_SNAPSHOT, text: msg.text }, { frameId: 0 })
      .catch(() => {});
  }
  sendResponse({ status: 'success' });
}

// A page summary runs in the toggle script, while a Netflix title's subtitles are read by the
// caption script in the same tab (lib/netflix/netflixTranscript.ts).
// A PDF tab's text for its page summary. Chrome's PDF viewer leaves the page empty, so the file is
// read, under the tab's title, which Chrome takes from the PDF.
async function handleReadPdfTab(
  _msg: any,
  sendResponse: (response: PageRead) => void,
  sender: chrome.runtime.MessageSender
) {
  if (sender.frameId !== 0 || !sender.url) return sendResponse({ error: 'unreadable' });
  sendResponse(await readPdf(sender.url, sender.tab?.title ?? ''));
}

async function handleReadTabVideoTranscript(
  msg: any,
  sendResponse: (response?: any) => void,
  sender: chrome.runtime.MessageSender
) {
  if (sender.tab?.id === undefined) return sendResponse(null);
  sendResponse(
    await chrome.tabs
      .sendMessage(sender.tab.id, { action: MESSAGE_READ_VIDEO_TRANSCRIPT }, { frameId: 0 })
      .catch(() => null)
  );
}

// From the top frame to every frame of the tab; only the SCC frame acts on it.
async function handleSccSetHidden(
  msg: any,
  sendResponse: (response?: any) => void,
  sender: chrome.runtime.MessageSender
) {
  if (sender.tab?.id !== undefined) {
    await chrome.tabs
      .sendMessage(sender.tab.id, { action: MESSAGE_SCC_SET_HIDDEN, hidden: msg.hidden === true })
      .catch(() => {});
  }
  sendResponse({ status: 'success' });
}

const PAGE_TRANSLATED_BADGE = '✓';
const PAGE_TRANSLATED_BADGE_COLOR = '#1FA595';

// Page translation in a tab's frames (translate-frame.content.ts): while it is on, the frame
// translator goes into every frame Shizue may read (it skips the top frame and frames that already
// have it), then each frame hears whether translation is on.
async function handleTranslateFrames(
  msg: any,
  sendResponse: (response?: any) => void,
  sender: chrome.runtime.MessageSender
) {
  const tabId = sender.tab?.id;
  if (tabId === undefined) return sendResponse({ status: 'error' });
  // The toolbar button marks a translated tab. The browser clears a tab's badge when the tab
  // loads another page, where translation is off again. Firefox for Android may have no badges.
  void Promise.all([
    chrome.action.setBadgeBackgroundColor?.({ tabId, color: PAGE_TRANSLATED_BADGE_COLOR }),
    chrome.action.setBadgeText?.({ tabId, text: msg.active ? PAGE_TRANSLATED_BADGE : '' }),
  ]).catch(() => {});
  if (msg.active) {
    await chrome.scripting
      .executeScript({ target: { tabId, allFrames: true }, files: ['content-scripts/translate-frame.js'] })
      .catch(() => {});
  }
  await chrome.tabs
    .sendMessage(tabId, {
      action: MESSAGE_FRAME_TRANSLATION_STATE,
      active: msg.active === true,
      targetLanguage: msg.targetLanguage,
      labels: msg.labels,
    })
    .catch(() => {});
  sendResponse({ status: 'success' });
}

// Drag free in every frame of the sender's tab (lib/dragFree.ts). Frames added afterwards don't
// get it, and a frame or the tab loading another page loses it.
async function handleSetDragFree(
  msg: any,
  sendResponse: (response?: any) => void,
  sender: chrome.runtime.MessageSender
) {
  const tabId = sender.tab?.id;
  if (tabId === undefined) return sendResponse({ status: 'error' });
  const active = msg.active === true;
  const target = { tabId, allFrames: true };
  const css = { target, css: DRAG_FREE_CSS, origin: 'USER' as const };
  await Promise.all([
    (active ? chrome.scripting.insertCSS(css) : chrome.scripting.removeCSS(css)).catch(() => {}),
    chrome.scripting
      .executeScript({ target, func: setDragFreeInFrame, args: [active] })
      .catch(() => {}),
  ]);
  sendResponse({ status: 'success' });
}

async function handleSuggestQuestions(msg: any, sendResponse: (response?: any) => void) {
  sendResponse(await getChatModelHandler().suggestQuestions(msg.threadId));
}

// Find in open tabs, before a question goes out (services/chatLookup.ts).
async function handlePickOpenTabs(msg: any, sendResponse: (response?: any) => void) {
  const tabs = Array.isArray(msg.tabs) ? msg.tabs : [];
  sendResponse(await pickOpenTabs(String(msg.question ?? ''), tabs, Number(msg.max) || 1));
}

// Search past chats and history, before a question goes out (services/chatLookup.ts).
async function handleHistorySearchTerms(msg: any, sendResponse: (response?: any) => void) {
  sendResponse(await historySearchTerms(String(msg.question ?? ''), String(msg.today ?? '')));
}

// The Shizue app's brain (lib/brain.ts), for the extension's own pages only: a page's content
// script is told nothing.
const fromOwnPage = (sender?: chrome.runtime.MessageSender) =>
  sender?.id === chrome.runtime.id && Boolean(sender.url?.startsWith(chrome.runtime.getURL('')));

async function handleBrainSettings(
  msg: any,
  sendResponse: (response?: any) => void,
  sender?: chrome.runtime.MessageSender
) {
  if (!fromOwnPage(sender)) return sendResponse({ success: false });
  if (msg.operation === 'connect') await connectBrain();
  else if (msg.operation === 'disconnect') await disconnectBrain();
  else return sendResponse({ success: false });
  sendResponse({ success: true });
}

async function handleBrainAllowed(
  msg: any,
  sendResponse: (response?: any) => void,
  sender?: chrome.runtime.MessageSender
) {
  if (!fromOwnPage(sender)) return sendResponse({ success: false });
  sendResponse({ success: await brainAllowed(String(msg.go), msg.pending, String(msg.root)) });
}

async function handleBrainRead(
  msg: any,
  sendResponse: (response?: any) => void,
  sender?: chrome.runtime.MessageSender
) {
  if (!fromOwnPage(sender)) return sendResponse({ failure: 'failed' });
  const queries = (Array.isArray(msg.queries) ? msg.queries : []).filter(
    (query: unknown): query is string => typeof query === 'string'
  );
  sendResponse(await readBrain(queries, Number(msg.days) || 0));
}

async function handleBrainConversation(
  msg: any,
  sendResponse: (response?: any) => void,
  sender?: chrome.runtime.MessageSender
) {
  if (!fromOwnPage(sender) || typeof msg.note !== 'string') {
    return sendResponse({ failure: 'failed' });
  }
  sendResponse(await readBrainConversation(msg.note, SUMMARY_PAGE_TEXT_MAX_CHARS));
}

// An image on a page (lib/imageTranslator.ts).
async function handleTranslateImage(msg: any, sendResponse: (response?: any) => void) {
  sendResponse(await translateImage(msg.srcUrl, msg.dataUrl, msg.targetLanguage, msg.title ?? ''));
}

// A link's preview card (components/Toggle/LinkPreview.tsx): its page, then its key lines.
async function handleCanChromeTranslate(msg: any, sendResponse: (response?: any) => void) {
  sendResponse(await canChromeTranslateInto(msg.language));
}

async function handleFetchLinkPreview(msg: any, sendResponse: (response?: any) => void) {
  sendResponse(await fetchLinkPreview(String(msg.url ?? '')));
}

async function handleSummarizeLinkPreview(msg: any, sendResponse: (response?: any) => void) {
  sendResponse(await summarizeLinkPreview(String(msg.title ?? ''), String(msg.text ?? '')));
}

// Values for a form from another tab (components/FormFill/FormFillCard.tsx).
async function handleFormFillPropose(msg: any, sendResponse: (response?: any) => void) {
  sendResponse(await proposeFormFill(msg.fields, msg.form, msg.sourceTabId));
}

// The stop button of the browser agent's pill on the page, which Claude Code's bridge shows too.
async function handleAgentStop(
  msg: any,
  sendResponse: (response?: any) => void,
  sender: chrome.runtime.MessageSender
) {
  // The panel's "take over" names the tab of a run behind the user's.
  if (typeof msg.tabId === 'number') {
    stopAgentInTab(msg.tabId);
    return sendResponse({ status: 'success' });
  }
  stopAgentInTab(sender.tab?.id);
  await pauseBridgeInTab(sender.tab?.id);
  sendResponse({ status: 'success' });
}

// The hand-back button of the browser agent's pill, on the user's turn.
async function handleAgentResume(
  msg: any,
  sendResponse: (response?: any) => void,
  sender: chrome.runtime.MessageSender
) {
  resumeAgentInTab(sender.tab?.id);
  sendResponse({ status: 'success' });
}

// The side panel moved on from a chat; auto memory reads it if it is on.
async function handleRememberThread(msg: any, sendResponse: (response?: any) => void) {
  sendResponse({ status: 'success' });
  if (typeof msg.threadId === 'string') await getChatModelHandler().rememberThread(msg.threadId);
}

// A word clicked in the captions (components/Youtube/WordPopup.tsx).
async function handleLookupWord(msg: any, sendResponse: (response?: any) => void) {
  const { word, sentence, translation, targetLanguage } = msg;
  sendResponse(await getTranslationHandler().lookupWord(word, sentence, translation, targetLanguage));
}

// Content scripts can't reach the extension's IndexedDB, so the background saves the word.
async function handleSaveWord(msg: any, sendResponse: (response?: any) => void) {
  await addWord({ ...msg.word, id: crypto.randomUUID(), createdAt: Date.now() });
  sendResponse({ status: 'success' });
}

// A selection toolbar card's answer saved as a memo (components/SelectionToolbar).
async function handleSaveMemo(msg: any, sendResponse: (response?: any) => void) {
  if (typeof msg.title !== 'string' || typeof msg.content !== 'string') {
    sendResponse({ status: 'error' });
    return;
  }
  await createMemo(msg.title.slice(0, 200), msg.content);
  sendResponse({ status: 'success' });
}

// A youtube-nocookie.com embed's captions (lib/youtube.ts): that site has no watch page, and its frames
// may not read youtube.com's.
async function handleFetchYoutubePlayer(msg: any, sendResponse: (response?: any) => void) {
  try {
    const response = await fetch(`https://www.youtube.com/watch?v=${encodeURIComponent(msg.videoId)}`);
    sendResponse(response.ok ? parsePlayerResponse(await response.text()) : null);
  } catch {
    sendResponse(null);
  }
}

export const messageHandlers = {
  [MESSAGE_LOAD_THREAD]: handleLoadThread,
  [MESSAGE_CANCEL_NOT_STARTED_MESSAGE]: handleLatestMessageForThread,
  [MESSAGE_SET_PANEL_OPEN_OR_NOT]: handleSetPanelOpenOrNot,
  [MESSAGE_OPEN_PANEL]: handleOpenPanel,
  [MESSAGE_WAIT_PANEL_SUMMARY]: handleWaitPanelSummary,
  [MESSAGE_WARM_UP_TRANSLATION]: handleWarmUpTranslation,
  [MESSAGE_TRANSLATE_LIVE_CAPTION]: handleTranslateLiveCaption,
  [MESSAGE_TRANSLATE_SUBTITLES]: handleTranslateSubtitles,
  [MESSAGE_INJECT_TWITCH_BRIDGE]: handleInjectTwitchBridge,
  [MESSAGE_INJECT_TRACK_CAPTIONS]: handleInjectTrackCaptions,
  [MESSAGE_INJECT_NETFLIX_BRIDGE]: handleInjectNetflixBridge,
  [MESSAGE_READ_PDF_TAB]: handleReadPdfTab,
  [MESSAGE_READ_TAB_VIDEO_TRANSCRIPT]: handleReadTabVideoTranscript,
  [MESSAGE_SCC_CAPTION_SNAPSHOT]: handleSccCaptionSnapshot,
  [MESSAGE_SCC_SET_HIDDEN]: handleSccSetHidden,
  [MESSAGE_TRANSLATE_FRAMES]: handleTranslateFrames,
  [MESSAGE_SET_DRAG_FREE]: handleSetDragFree,
  [MESSAGE_REMEMBER_THREAD]: handleRememberThread,
  [MESSAGE_SUGGEST_QUESTIONS]: handleSuggestQuestions,
  [MESSAGE_PICK_OPEN_TABS]: handlePickOpenTabs,
  [MESSAGE_HISTORY_SEARCH_TERMS]: handleHistorySearchTerms,
  [MESSAGE_BRAIN_SETTINGS]: handleBrainSettings,
  [MESSAGE_BRAIN_ALLOWED]: handleBrainAllowed,
  [MESSAGE_BRAIN_READ]: handleBrainRead,
  [MESSAGE_BRAIN_CONVERSATION]: handleBrainConversation,
  [MESSAGE_TRANSLATE_IMAGE]: handleTranslateImage,
  [MESSAGE_FETCH_LINK_PREVIEW]: handleFetchLinkPreview,
  [MESSAGE_SUMMARIZE_LINK_PREVIEW]: handleSummarizeLinkPreview,
  [MESSAGE_AGENT_STOP]: handleAgentStop,
  [MESSAGE_AGENT_RESUME]: handleAgentResume,
  [MESSAGE_FORM_FILL_PROPOSE]: handleFormFillPropose,
  [MESSAGE_CAN_CHROME_TRANSLATE]: handleCanChromeTranslate,
  [MESSAGE_LOOKUP_WORD]: handleLookupWord,
  [MESSAGE_SAVE_WORD]: handleSaveWord,
  [MESSAGE_SAVE_MEMO]: handleSaveMemo,
  [MESSAGE_FETCH_YOUTUBE_PLAYER]: handleFetchYoutubePlayer,
};
