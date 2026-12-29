import { SelectionActionType, STORAGE_GLOBAL_STATE } from '@/config/constants';
import type { CardRequest } from '@/lib/selectionCard';
import { readStorage, setStorage } from '@/lib/storageBackend';

export async function initSummarizePageContent(
  title: string,
  text: string,
  pageLink: string,
  {
    video,
    captions,
    storyboard,
    pdf,
  }: { video: boolean; captions: boolean; storyboard?: string; pdf?: boolean }
) {
  const prevGlobalState = await readStorage<GlobalState>(STORAGE_GLOBAL_STATE);
  const saved = await setStorage(STORAGE_GLOBAL_STATE, {
    ...(prevGlobalState ?? {}),
    actionType: 'askForSummary',
    summaryTitle: title,
    summaryPageLink: pageLink,
    summaryText: text,
    summaryVideo: video,
    summaryCaptions: captions,
    summaryStoryboard: storyboard,
    summaryPdf: pdf,
  });
  if (!saved) throw new Error('Unable to save page summary.');
}

export async function initSelectionActionContent(
  actionType: SelectionActionType,
  text: string,
  title: string,
  pageLink: string,
  xray?: GlobalState['xray']
) {
  const prevGlobalState = await readStorage<GlobalState>(STORAGE_GLOBAL_STATE);
  await setStorage(STORAGE_GLOBAL_STATE, {
    ...(prevGlobalState ?? {}),
    actionType,
    selectionText: text,
    xray,
    // The summary fields hold the source page, as for page summaries.
    summaryTitle: title,
    summaryPageLink: pageLink,
  });
}

// The selection toolbar's "open in side panel": the selected text goes into the chat box.
export async function initSelectionAttachContent(text: string, title: string, pageLink: string) {
  const prevGlobalState = await readStorage<GlobalState>(STORAGE_GLOBAL_STATE);
  await setStorage(STORAGE_GLOBAL_STATE, {
    ...(prevGlobalState ?? {}),
    actionType: 'attachSelection',
    selectionText: text,
    summaryTitle: title,
    summaryPageLink: pageLink,
  });
}

// A selection toolbar card continued in the chat: its question and answer start a new chat.
export async function initSelectionCardContent(
  request: CardRequest,
  answer: string,
  pageLink: string
) {
  const prevGlobalState = await readStorage<GlobalState>(STORAGE_GLOBAL_STATE);
  await setStorage(STORAGE_GLOBAL_STATE, {
    ...(prevGlobalState ?? {}),
    actionType: 'selectionCard',
    selectionText: request.text,
    xray: request.xray,
    summaryTitle: request.title,
    summaryPageLink: pageLink,
    selectionCard: {
      task: request.task,
      language: request.language,
      question: request.question,
      answer,
    },
  });
}

// A new chat with browser control on, from the page's overlay menu.
export async function initBrowserControlContent() {
  const prevGlobalState = await readStorage<GlobalState>(STORAGE_GLOBAL_STATE);
  await setStorage(STORAGE_GLOBAL_STATE, {
    ...(prevGlobalState ?? {}),
    actionType: 'browserControl',
  });
}

// The form fill card, from a form field's context menu (lib/formFill.ts).
export async function initFormFillContent(tabId: number, frameId: number) {
  const prevGlobalState = await readStorage<GlobalState>(STORAGE_GLOBAL_STATE);
  await setStorage(STORAGE_GLOBAL_STATE, {
    ...(prevGlobalState ?? {}),
    actionType: 'fillForm',
    formFillTabId: tabId,
    formFillFrameId: frameId,
  });
}

// A site's translation role and terms in the settings, from the page's overlay menu.
export async function initTranslationGuideContent(guideSite: string) {
  const prevGlobalState = await readStorage<GlobalState>(STORAGE_GLOBAL_STATE);
  await setStorage(STORAGE_GLOBAL_STATE, {
    ...(prevGlobalState ?? {}),
    actionType: 'translationGuide',
    guideSite,
  });
}

// The word list, from the caption word popup's link.
export async function initWordsPageContent() {
  const prevGlobalState = await readStorage<GlobalState>(STORAGE_GLOBAL_STATE);
  await setStorage(STORAGE_GLOBAL_STATE, {
    ...(prevGlobalState ?? {}),
    actionType: 'words',
  });
}

export async function initDescribeImageContent(imageBase64: string, imageUrl: string) {
  const prevGlobalState = await readStorage<GlobalState>(STORAGE_GLOBAL_STATE);
  await setStorage(STORAGE_GLOBAL_STATE, {
    ...(prevGlobalState ?? {}),
    actionType: 'describeImage',
    imageBase64: imageBase64,
    imageUrl: imageUrl,
  });
}

export async function initExtractImageTextContent(imageBase64: string, imageUrl: string) {
  const prevGlobalState = await readStorage<GlobalState>(STORAGE_GLOBAL_STATE);
  await setStorage(STORAGE_GLOBAL_STATE, {
    ...(prevGlobalState ?? {}),
    actionType: 'extractImageText',
    imageBase64: imageBase64,
    imageUrl: imageUrl,
  });
}
