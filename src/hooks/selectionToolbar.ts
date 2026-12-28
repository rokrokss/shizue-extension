import {
  MESSAGE_CAN_CHROME_TRANSLATE,
  STORAGE_SELECTION_TOOLBAR,
  STORAGE_SELECTION_TOOLBAR_ALT_CHROME,
  STORAGE_SELECTION_TOOLBAR_ALT_TRANSLATE,
  STORAGE_SELECTION_TOOLBAR_ALT_UNIT,
  STORAGE_SELECTION_TOOLBAR_HIDDEN_SITES,
  STORAGE_SELECTION_TOOLBAR_MODE,
  STORAGE_SELECTION_TOOLBAR_SCOPE,
  STORAGE_SELECTION_WRITE_LANGUAGE,
} from '@/config/constants';
import { type Language, useTranslateTargetLanguageValue } from '@/hooks/language';
import { useAnyModelAvailable } from '@/hooks/models';
import { atomWithChromeStorage } from '@/lib/atomWithChromeStorage';
import type { TextUnit } from '@/lib/textAtPoint';
import { useAtom, useAtomValue } from 'jotai';
import { useEffect, useState } from 'react';

// What selecting text shows: the small rabbit button, which opens the toolbar; the toolbar itself;
// or the toolbar only when Alt (Option) is held while selecting. In every mode, Alt held while
// selecting or pressed over text shows the toolbar, never the rabbit: with none selected, it
// selects the sentence or word under the mouse (`altUnit`).
export type SelectionToolbarMode = 'button' | 'toolbar' | 'alt';

// Where: everywhere, only in text being read, or only in text being written (input fields).
export type SelectionToolbarScope = 'all' | 'reading' | 'writing';

// Sites with editors of their own, where the toolbar starts off. The user can turn it back on.
export const defaultSelectionToolbarHiddenSites = ['docs.google.com', 'www.figma.com'];

export const selectionToolbarAtom = atomWithChromeStorage<boolean>(STORAGE_SELECTION_TOOLBAR, true);

export const selectionToolbarModeAtom = atomWithChromeStorage<SelectionToolbarMode>(
  STORAGE_SELECTION_TOOLBAR_MODE,
  'button'
);

export const selectionToolbarScopeAtom = atomWithChromeStorage<SelectionToolbarScope>(
  STORAGE_SELECTION_TOOLBAR_SCOPE,
  'all'
);

export const selectionToolbarAltUnitAtom = atomWithChromeStorage<TextUnit>(
  STORAGE_SELECTION_TOOLBAR_ALT_UNIT,
  'sentence'
);

// Whether pressing Alt over text being read, with none selected, translates it (`altUnit`) instead of
// showing the toolbar: a sentence in place (lib/sentenceTranslator.ts), a word in a card.
export const selectionToolbarAltTranslateAtom = atomWithChromeStorage<boolean>(
  STORAGE_SELECTION_TOOLBAR_ALT_TRANSLATE,
  false
);

const selectionToolbarAltChromeAtom = atomWithChromeStorage<boolean>(
  STORAGE_SELECTION_TOOLBAR_ALT_CHROME,
  false
);

// The language a field's translate card translates writing into: the one picked in it last time.
export const selectionWriteLanguageAtom = atomWithChromeStorage<Language>(
  STORAGE_SELECTION_WRITE_LANGUAGE,
  'English'
);

export const selectionToolbarHiddenSitesAtom = atomWithChromeStorage<string[]>(
  STORAGE_SELECTION_TOOLBAR_HIDDEN_SITES,
  defaultSelectionToolbarHiddenSites
);

export const useSelectionToolbar = () => useAtom(selectionToolbarAtom);
export const useSelectionToolbarMode = () => useAtom(selectionToolbarModeAtom);
export const useSelectionToolbarScope = () => useAtom(selectionToolbarScopeAtom);
export const useSelectionToolbarAltUnit = () => useAtom(selectionToolbarAltUnitAtom);
export const useSelectionToolbarAltTranslate = () => useAtom(selectionToolbarAltTranslateAtom);

// Whether Chrome's own translator translates the word under Alt, and not the AI model. It is offered
// when Alt translates words and Chrome can write the reader's language, and without a model it is the
// only one.
export const useSelectionToolbarAltChrome = () => {
  const [picked, setPicked] = useAtom(selectionToolbarAltChromeAtom);
  const altTranslate = useAtomValue(selectionToolbarAltTranslateAtom);
  const altUnit = useAtomValue(selectionToolbarAltUnitAtom);
  const translatesWords = altTranslate && altUnit === 'word';
  const anyModelAvailable = useAnyModelAvailable();
  const language = useTranslateTargetLanguageValue();
  const [offered, setOffered] = useState(false);
  useEffect(() => {
    if (!translatesWords) return setOffered(false);
    let current = true;
    chrome.runtime
      .sendMessage({ action: MESSAGE_CAN_CHROME_TRANSLATE, language })
      .then((can) => current && setOffered(can === true))
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [translatesWords, language]);
  return { offered, on: offered && (picked || !anyModelAvailable), setOn: setPicked };
};

export const useSelectionWriteLanguage = () => useAtom(selectionWriteLanguageAtom);
export const useSelectionWriteLanguageValue = () => useAtomValue(selectionWriteLanguageAtom);
export const useSelectionToolbarHiddenSites = () => useAtom(selectionToolbarHiddenSitesAtom);
