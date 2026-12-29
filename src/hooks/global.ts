import { SelectionActionType, STORAGE_GLOBAL_STATE } from '@/config/constants';
import type { Language } from '@/hooks/language';
import type { BrainConversation } from '@/lib/brain';
import type { CardTask } from '@/lib/selectionCard';
import { atomWithChromeStorage } from '@/lib/atomWithChromeStorage';
import { atom, useAtom } from 'jotai';
import { unwrap } from 'jotai/utils';

export const messageAddedInPanelAtom = atom<number | null>(null);

export type ActionType =
  | 'chat'
  | 'askForSummary'
  | 'describeImage'
  | 'extractImageText'
  | 'browserControl'
  | 'fillForm'
  | 'words'
  | 'translationGuide'
  // From the selection toolbar: the selected text attached to the chat box, and a card's answer
  // continued in a new chat.
  | 'attachSelection'
  | 'selectionCard'
  | SelectionActionType;

export type GlobalState = {
  actionType: ActionType;
  summaryTitle?: string;
  summaryText?: string;
  summaryPageLink?: string;
  // The summarized page is a YouTube video, and its text is the video's captions.
  summaryVideo?: boolean;
  summaryCaptions?: boolean;
  // The summarized page is a PDF open in a tab, and its text is the PDF's.
  summaryPdf?: boolean;
  // The video's preview frames, for the scenes its summary shows (lib/storyboard.ts).
  summaryStoryboard?: string;
  selectionText?: string;
  // An X-ray's passages of the page that mention the selection, and whether they stop where the
  // reader is (lib/xray.ts).
  xray?: { passages: string; cut: boolean };
  // A selection toolbar card continued in the chat: what it did and its answer.
  selectionCard?: { task: CardTask; language?: Language; question?: string; answer: string };
  imageBase64?: string;
  imageUrl?: string;
  // The form to fill from another tab: the tab and frame of the right-clicked field.
  formFillTabId?: number;
  formFillFrameId?: number;
  // The site whose translation role and terms the settings open on.
  guideSite?: string;
};

export const defaultGlobalState: GlobalState = {
  actionType: 'chat',
};

export const globalStateAtom = atomWithChromeStorage<GlobalState>(
  STORAGE_GLOBAL_STATE,
  defaultGlobalState
);

// Resolve asynchronous action data before initializing the panel.
const resolvedGlobalStateAtom = unwrap(globalStateAtom);
export const sidePanelHydratedAtom = atom((get) => get(resolvedGlobalStateAtom) !== undefined);

export const updateGlobalStateAtom = atom(null, (_get, set, changes: Partial<GlobalState>) =>
  set(globalStateAtom, (prev) => prev instanceof Promise
    ? prev.then((state) => ({ ...state, ...changes }))
    : { ...prev, ...changes })
);

// Selection belongs to this panel's store. A reopened panel starts a new chat;
// saved conversations remain available through the IndexedDB history.
export const threadIdAtom = atom<string | undefined>(undefined);

// Set when the page's overlay menu asks for a new chat with browser control on; the chat turns it
// on and clears it.
export const browserControlRequestedAtom = atom(false);

// A continue card in the new chat's greeting (components/Chat/ChatGreeting.tsx) opened its chat:
// these tabs, still open from it, go into the chat box as attachments.
export const continueTabsAtom = atom<number[]>([]);

// Text selected on a page that the selection toolbar sent to the chat box, as pasted text.
export const continueSelectionAtom = atom<string | null>(null);

// A note Search my Shizue brain found, picked under its question (components/Chat/ChatContainer.tsx):
// the chat box reads its whole conversation and attaches it.
export const continueConversationAtom = atom<BrainConversation | null>(null);

// Set when a form field's menu asks to fill its form from another tab; the chat shows the form fill
// card for it (components/FormFill/FormFillCard.tsx) and clears it when the card closes.
export const formFillRequestAtom = atom<{ tabId: number; frameId: number; at: number } | null>(null);

// Set when a page's menu asks for its site's translation role and terms; the chat opens the settings
// there and clears it when they close.
export const guideSiteRequestAtom = atom<{ site: string; at: number } | null>(null);

export const actionTypeAtom = atom(
  (get) => get(resolvedGlobalStateAtom)?.actionType ?? 'chat',
  (_get, set, newActionType: ActionType) =>
    set(updateGlobalStateAtom, { actionType: newActionType })
);

export const useActionType = () => useAtom(actionTypeAtom);
