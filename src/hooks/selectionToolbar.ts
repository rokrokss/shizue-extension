import {
  STORAGE_SELECTION_TOOLBAR,
  STORAGE_SELECTION_TOOLBAR_ALT_TRANSLATE,
  STORAGE_SELECTION_TOOLBAR_ALT_TRANSLATE_UNIT,
  STORAGE_SELECTION_TOOLBAR_ALT_UNIT,
  STORAGE_SELECTION_TOOLBAR_HIDDEN_SITES,
  STORAGE_SELECTION_TOOLBAR_MODE,
  STORAGE_SELECTION_TOOLBAR_SCOPE,
  STORAGE_SELECTION_WRITE_LANGUAGE,
} from '@/config/constants';
import type { Language } from '@/hooks/language';
import { atomWithChromeStorage } from '@/lib/atomWithChromeStorage';
import type { TextUnit } from '@/lib/textAtPoint';
import { useAtom, useAtomValue } from 'jotai';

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
  'word'
);

// Whether pressing Alt over text being read, with none selected, translates the sentence or word under
// the mouse in place (lib/sentenceTranslator.ts) and shows no toolbar.
export const selectionToolbarAltTranslateAtom = atomWithChromeStorage<boolean>(
  STORAGE_SELECTION_TOOLBAR_ALT_TRANSLATE,
  false
);

export const selectionToolbarAltTranslateUnitAtom = atomWithChromeStorage<TextUnit>(
  STORAGE_SELECTION_TOOLBAR_ALT_TRANSLATE_UNIT,
  'sentence'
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
export const useSelectionToolbarAltTranslateUnit = () =>
  useAtom(selectionToolbarAltTranslateUnitAtom);
export const useSelectionWriteLanguage = () => useAtom(selectionWriteLanguageAtom);
export const useSelectionWriteLanguageValue = () => useAtomValue(selectionWriteLanguageAtom);
export const useSelectionToolbarHiddenSites = () => useAtom(selectionToolbarHiddenSitesAtom);
