import RabbitIcon from '@/assets/icons/selection/rabbit.svg?react';
import { characterCountChat } from '@/components/Character/CharacterPickToggle';
import Icon from '@/components/Parts/Icon';
import Card, { CARD_WIDTH, CardSpec } from '@/components/SelectionToolbar/Card';
import {
  copyText,
  keepSelection,
  Menu,
  MenuEntry,
  TASK_ICONS,
  TOP,
} from '@/components/SelectionToolbar/parts';
import SelectionToolbarSettings from '@/components/SelectionToolbar/SelectionToolbarSettings';
import Toolbar, { ToolbarButton, toolbarWidth } from '@/components/SelectionToolbar/Toolbar';
import { translationLabels } from '@/components/Translation/ShizueTranslationOverlay';
import {
  MESSAGE_CONTEXT_MENU_DRAFT_REPLY,
  MESSAGE_SAVE_MEMO,
  MESSAGE_UPDATE_PANEL_INIT_DATA,
  SUMMARY_PAGE_TEXT_MAX_CHARS,
} from '@/config/constants';
import { useTranslateTargetLanguage } from '@/hooks/language';
import { useThemeValue } from '@/hooks/layout';
import { useAnyModelAvailable } from '@/hooks/models';
import {
  useSelectionToolbar,
  useSelectionToolbarAltChrome,
  useSelectionToolbarAltTranslate,
  useSelectionToolbarAltUnit,
  useSelectionToolbarHiddenSites,
  useSelectionToolbarMode,
  useSelectionToolbarScope,
  useSelectionWriteLanguage,
} from '@/hooks/selectionToolbar';
import { hashStringToIndex } from '@/lib/hash';
import { initSelectionAttachContent, initSelectionCardContent } from '@/lib/initPanelData';
import { getPageTranslator } from '@/lib/pageTranslator';
import { conversationAround } from '@/lib/replyContext';
import {
  type CardRequest,
  type CardTask,
  isLongSelection,
  isShortSelection,
  REWRITE_STYLES,
} from '@/lib/selectionCard';
import {
  caretTarget,
  deepActiveElement,
  editableRoot,
  type EditTarget,
  fieldOf,
  fieldSelection,
  frameCaretTarget,
} from '@/lib/selectionEdit';
import { clamp, keepInWindow, placeToolbar, viewport } from '@/lib/selectionPlace';
import {
  canTranslateInPlace,
  clearSentenceTranslations,
  languageAround,
  sentenceContext,
  toggleSentenceTranslation,
} from '@/lib/sentenceTranslator';
import { selectText, type TextAtPoint, textAtPoint } from '@/lib/textAtPoint';
import { isInLanguage } from '@/lib/textLanguage';
import { debugLog } from '@/logs';
import { panelService } from '@/services/panelService';
import { ConfigProvider } from 'antd';
import { CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

// The selection toolbar (issue #49): selecting text on a page shows a faint rabbit button beside
// it, which opens a toolbar of what Shizue can do with the text; each tool answers in a card next
// to it. Text selected in an input field gets the writing tools, whose answer can replace it. A
// field's context menu opens a card too, which drafts a reply to what the page says around it.

type Selected = {
  text: string;
  // Writing: the field or editor holding the text.
  edit: EditTarget | null;
  // Where the selection is drawn, to place the toolbar by: the range of page text and editors, or
  // for an input field (which has no range) the point where the mouse let go, inside the field.
  range: Range | null;
  field: { element: Element; x: number; y: number } | null;
};

type Phase = 'dot' | 'toolbar' | 'card' | 'settings';
type Box = { x: number; top: number; bottom: number };

// The end of the selection and its top and bottom on screen.
const boxOf = (selected: Selected): Box | null => {
  if (selected.range) {
    const rects = Array.from(selected.range.getClientRects()).filter((r) => r.width > 0);
    if (!rects.length) return null;
    const last = rects[rects.length - 1];
    return { x: last.right, top: rects[0].top, bottom: last.bottom };
  }
  if (selected.field) {
    const rect = selected.field.element.getBoundingClientRect();
    if (!selected.field.element.isConnected || (!rect.width && !rect.height)) return null;
    const y = rect.top + selected.field.y;
    return { x: rect.left + selected.field.x, top: y - 12, bottom: y + 12 };
  }
  return null;
};

const onScreen = (box: Box) => box.bottom > 0 && box.top < window.innerHeight;

// The page's selection, unless it is empty. `point` is where the mouse last let go, which places
// the toolbar for a selection in an input field.
const readSelection = (point: { clientX: number; clientY: number }): Selected | null => {
  const field = fieldSelection();
  if (field?.kind === 'input') {
    if (!field.text.trim()) return null;
    const rect = field.element.getBoundingClientRect();
    return {
      text: field.text,
      edit: field,
      range: null,
      field: {
        element: field.element,
        x: clamp(point.clientX - rect.left, 0, rect.width),
        y: clamp(point.clientY - rect.top, 0, rect.height),
      },
    };
  }
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
  const text = selection.toString();
  if (!text.trim()) return null;
  const range = selection.getRangeAt(0).cloneRange();
  const root = editableRoot(range);
  return {
    text,
    edit: root ? { kind: 'editable', root, range, text: range.toString() } : null,
    range,
    field: null,
  };
};

// Whether the text under the mouse lies within the text already selected, so Alt over a longer
// selection keeps it whole instead of narrowing it to the word or sentence there.
const withinSelection = (found: TextAtPoint, selected: Selected) => {
  if (found.kind === 'field') {
    const edit = selected.edit;
    return (
      edit?.kind === 'input' &&
      edit.element === found.element &&
      edit.start <= found.start &&
      found.end <= edit.end
    );
  }
  const range = selected.range;
  return (
    !!range &&
    range.compareBoundaryPoints(Range.START_TO_START, found.range) <= 0 &&
    range.compareBoundaryPoints(Range.END_TO_END, found.range) >= 0
  );
};

const hourCharacter = () => {
  const date = new Date();
  return hashStringToIndex(
    date.toISOString().split('T')[0] + date.getHours(),
    null,
    characterCountChat
  );
};

const SelectionToolbar = () => {
  const { t } = useTranslation();
  const theme = useThemeValue();
  const dark = theme === 'dark';
  const [enabled, setEnabled] = useSelectionToolbar();
  const [mode] = useSelectionToolbarMode();
  const [scope] = useSelectionToolbarScope();
  const [altUnit] = useSelectionToolbarAltUnit();
  const [altTranslate] = useSelectionToolbarAltTranslate();
  const altChrome = useSelectionToolbarAltChrome();
  const [hiddenSites, setHiddenSites] = useSelectionToolbarHiddenSites();
  const [writeLanguage, setWriteLanguage] = useSelectionWriteLanguage();
  const [targetLanguage, setTargetLanguage] = useTranslateTargetLanguage();
  const anyModelAvailable = useAnyModelAvailable();

  const [selected, setSelected] = useState<Selected | null>(null);
  const [phase, setPhase] = useState<Phase>('dot');
  const [card, setCard] = useState<CardSpec | null>(null);
  const [cardKey, setCardKey] = useState(0);
  const [menu, setMenu] = useState<'more' | 'rewrite' | null>(null);
  const [instruction, setInstruction] = useState('');
  const [flash, setFlash] = useState<string | null>(null);
  // The selection is already in the translation's language: the toolbar leaves translate out.
  const [sameLanguage, setSameLanguage] = useState(false);
  const [characterIndex, setCharacterIndex] = useState(hourCharacter);
  // Scrolling moves what the toolbar sits beside; this draws it again.
  const [, setTick] = useState(0);
  const anchorRef = useRef<HTMLSpanElement>(null);
  // The last place of the card, kept when its text scrolls away or is gone.
  const cardPlaceRef = useRef<CSSProperties | null>(null);
  // What the last right click was on and where, with the caret the field had before the click, which
  // moves it and on a Mac selects the word there.
  const pressedRef = useRef<{
    target: Element;
    caret: EditTarget | null;
    x: number;
    y: number;
  } | null>(null);

  const settings = {
    enabled,
    mode,
    scope,
    altUnit,
    hiddenSites,
    // Without a model or Chrome's translator the toolbar shows, whose tools open the side panel to
    // connect a model.
    altTranslate: altTranslate && (anyModelAvailable || altChrome.on),
    translate: (range: Range, sentence?: Range) =>
      sentence
        ? void translateWord(range, sentence)
        : toggleSentenceTranslation(range, targetLanguage, translationLabels(t)),
  };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  // The card of a word Alt translates.
  const wordCard = phase === 'card' && card?.sentence !== undefined;
  const openRef = useRef({ selected, phase, wordCard });
  openRef.current = { selected, phase, wordCard };

  const close = useCallback(() => {
    // Alt selected the word, and the next Alt would show the toolbar for it.
    if (openRef.current.wordCard) window.getSelection()?.removeAllRanges();
    setSelected(null);
    setCard(null);
    setMenu(null);
    setFlash(null);
    setInstruction('');
    cardPlaceRef.current = null;
  }, []);

  useEffect(() => {
    // Events inside the toolbar and cards come from our shadow root.
    const inside = (event: Event) => {
      const host = (anchorRef.current?.getRootNode() as ShadowRoot | undefined)?.host;
      return !!host && event.composedPath().includes(host);
    };
    // Where the mouse last let go, for a selection shown by pressing Alt afterwards, and where it
    // is now, for the text Alt selects under it.
    let lastPoint = { clientX: 0, clientY: 0 };
    let pointer: { clientX: number; clientY: number } | null = null;
    // What to translate once Alt comes up with nothing else pressed, a word with the sentence around
    // it: Alt also starts shortcuts, a Mac's special characters and switching windows.
    let tapped: { range: Range; sentence?: Range } | null = null;
    // What Alt shows is always the toolbar, whichever way plain selecting shows it.
    const show = (point: { clientX: number; clientY: number }, alt = false) => {
      const { mode, scope } = settingsRef.current;
      const next = readSelection(point);
      if (!next) return;
      if (scope === 'reading' && next.edit) return;
      if (scope === 'writing' && !next.edit) return;
      // Neither a password-like field nor too much text.
      next.text = next.text.slice(0, SUMMARY_PAGE_TEXT_MAX_CHARS);
      setSelected(next);
      setPhase(mode === 'button' && !alt ? 'dot' : 'toolbar');
      setCard(null);
      setMenu(null);
      setFlash(null);
      cardPlaceRef.current = null;
    };
    const showable = () => {
      const { enabled, hiddenSites } = settingsRef.current;
      return enabled && !hiddenSites.includes(location.hostname);
    };
    const onMouseUp = (event: MouseEvent) => {
      // The user's own selections only: a page could otherwise make the toolbar appear.
      if (!event.isTrusted || event.button !== 0 || inside(event)) return;
      const altKey = event.altKey;
      lastPoint = { clientX: event.clientX, clientY: event.clientY };
      // After the click, when the selection has settled (a click inside a selection clears it).
      setTimeout(() => {
        if (!showable()) return;
        if (settingsRef.current.mode === 'alt' && !altKey) return;
        show(event, altKey);
      }, 0);
    };
    const onMouseDown = (event: MouseEvent) => {
      tapped = null;
      if (!event.isTrusted || inside(event)) return;
      if (openRef.current.selected) close();
      // Control and a click is a Mac's other right click.
      if (event.button === 2 || event.ctrlKey) {
        const target = event.composedPath()[0] as Element;
        const caret = caretTarget(target);
        pressedRef.current = { target, caret, x: event.clientX, y: event.clientY };
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.repeat) tapped = null;
      if (!event.isTrusted || inside(event)) return;
      pressedRef.current = null;
      // In every mode, pressing Alt over text already selected shows the toolbar too, not only
      // holding it while selecting. With none selected, it selects the sentence or word under the
      // mouse first; with the rabbit or toolbar open, Alt over other text moves the selection
      // there, and over the selection itself opens the toolbar from the rabbit.
      if (event.key === 'Alt' && !event.repeat && showable()) {
        const { selected, phase, wordCard } = openRef.current;
        if (!selected && readSelection(lastPoint)) {
          show(lastPoint, true);
          return;
        }
        // Page translation already shows the page translated.
        if (
          (!selected || wordCard) &&
          pointer &&
          settingsRef.current.altTranslate &&
          !getPageTranslator().isTranslationActive()
        ) {
          const { clientX, clientY } = pointer;
          const byWord = settingsRef.current.altUnit === 'word';
          const sentence = textAtPoint(clientX, clientY, 'sentence');
          if (sentence?.kind === 'range' && !editableRoot(sentence.range)) {
            const found = byWord ? textAtPoint(clientX, clientY, 'word') : sentence;
            // Between two words there is nothing to translate.
            if (found?.kind !== 'range') return;
            if (canTranslateInPlace(found.range)) {
              if (!event.shiftKey && !event.ctrlKey && !event.metaKey) {
                tapped = { range: found.range, sentence: byWord ? sentence.range : undefined };
              }
              return;
            }
          }
        }
        if (!selected || phase === 'dot' || phase === 'toolbar') {
          const at = pointer;
          const { scope, altUnit } = settingsRef.current;
          const found = at && textAtPoint(at.clientX, at.clientY, altUnit);
          if (!found || (selected && withinSelection(found, selected))) {
            if (phase === 'dot') setPhase('toolbar');
            return;
          }
          const edit = found.kind === 'field' || !!editableRoot(found.range);
          if ((scope === 'reading' && edit) || (scope === 'writing' && !edit)) return;
          selectText(found);
          show(at, true);
          return;
        }
      }
      if (!openRef.current.selected) return;
      if (event.key === 'Escape') {
        event.stopPropagation();
        close();
        return;
      }
      // Typing over the selection, or moving through the text; not a shortcut such as copy.
      const { phase } = openRef.current;
      if (
        (phase === 'dot' || phase === 'toolbar') &&
        !event.metaKey &&
        !event.ctrlKey &&
        !['Shift', 'Alt', 'Meta', 'Control', 'CapsLock'].includes(event.key)
      ) {
        close();
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (!event.isTrusted || event.key !== 'Alt' || !tapped) return;
      // Alt on its own moves the focus to the browser's menu on Windows and Linux.
      event.preventDefault();
      settingsRef.current.translate(tapped.range, tapped.sentence);
      tapped = null;
    };
    const onBlur = () => {
      tapped = null;
    };
    const onSelectionChange = () => {
      const { selected, phase } = openRef.current;
      if (!selected?.range || (phase !== 'dot' && phase !== 'toolbar')) return;
      // Typing in the rewrite menu's box moves the focus, and the selection, into our shadow root.
      const host = (anchorRef.current?.getRootNode() as ShadowRoot | undefined)?.host;
      if (host && document.activeElement === host) return;
      if (window.getSelection()?.isCollapsed) close();
    };
    const onMouseMove = (event: MouseEvent) => {
      pointer = { clientX: event.clientX, clientY: event.clientY };
    };
    let frame = 0;
    const onScroll = () => {
      if (!openRef.current.selected || frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        setTick((n) => n + 1);
      });
    };
    // On the window, before drag free's listeners stop events there (lib/dragFree.ts).
    window.addEventListener('mouseup', onMouseUp, { capture: true });
    window.addEventListener('mousedown', onMouseDown, { capture: true });
    window.addEventListener('mousemove', onMouseMove, { capture: true, passive: true });
    document.addEventListener('keydown', onKeyDown, { capture: true });
    document.addEventListener('keyup', onKeyUp, { capture: true });
    window.addEventListener('blur', onBlur);
    document.addEventListener('selectionchange', onSelectionChange);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('mouseup', onMouseUp, { capture: true });
      window.removeEventListener('mousedown', onMouseDown, { capture: true });
      window.removeEventListener('mousemove', onMouseMove, { capture: true });
      document.removeEventListener('keydown', onKeyDown, { capture: true });
      document.removeEventListener('keyup', onKeyUp, { capture: true });
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('selectionchange', onSelectionChange);
      window.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onScroll);
      cancelAnimationFrame(frame);
    };
  }, [close]);

  // Translate is left out for text already in the language it would translate into.
  useEffect(() => {
    setSameLanguage(false);
    if (!selected || selected.edit) return;
    let current = true;
    void isInLanguage(selected.text.slice(0, 500), targetLanguage).then((same) => {
      if (current) setSameLanguage(same);
    });
    return () => {
      current = false;
    };
  }, [selected, targetLanguage]);

  // A setting turned off elsewhere (the side panel, another tab) closes what is open.
  useEffect(() => {
    if (!enabled || hiddenSites.includes(location.hostname)) close();
  }, [enabled, hiddenSites, close]);

  // Alt no longer takes the translations it put in the page away, so they go when the setting changes.
  const translatesInPlace =
    altTranslate &&
    altUnit === 'sentence' &&
    enabled &&
    !hiddenSites.includes(location.hostname);
  useEffect(() => clearSentenceTranslations, [translatesInPlace]);

  useEffect(() => {
    if (!flash) return;
    const timer = setTimeout(close, 1200);
    return () => clearTimeout(timer);
  }, [flash, close]);

  const openPanel = () => {
    void panelService.openPanel();
  };

  const openCard = (spec: CardSpec) => {
    // Without a model to answer, the side panel shows how to connect one, as the toggle does.
    if (!anyModelAvailable && !(spec.sentence !== undefined && altChrome.on)) {
      openPanel();
      close();
      return;
    }
    setCharacterIndex(hourCharacter());
    setCard(spec);
    setCardKey((key) => key + 1);
    setMenu(null);
    setPhase('card');
  };

  // The word's translation stands in a card, as the toolbar's does. Alt over the word again closes it.
  const translateWord = async (range: Range, sentence: Range) => {
    if (selected && withinSelection({ kind: 'range', range }, selected)) return close();
    const [context, language] = await Promise.all([
      sentenceContext(sentence),
      languageAround(sentence),
    ]);
    // The page took the text away while Alt was down.
    if (range.collapsed) return;
    selectText({ kind: 'range', range });
    setSelected({ text: range.toString(), edit: null, range, field: null });
    openCard({ task: 'translate', sentence: context, pageLanguage: language });
  };

  // "Draft a reply" in a field's context menu.
  useEffect(() => {
    const onMessage = (message: any) => {
      if (message?.action !== MESSAGE_CONTEXT_MENU_DRAFT_REPLY) return;
      // A click in a frame isn't seen here, nor is the menu key; the field has the focus then.
      const pressed = message.frameId === 0 ? pressedRef.current : null;
      const at = pressed
        ? (pressed.caret ?? caretTarget(pressed.target) ?? pressed.target)
        : (frameCaretTarget() ?? document.body);
      const edit = 'kind' in at ? at : null;
      // The card stands by the click, or by the frame that holds the field.
      const element = pressed
        ? edit
          ? fieldOf(edit)
          : pressed.target
        : (deepActiveElement() ?? document.body);
      const { left, top, width } = element.getBoundingClientRect();
      setSelected({
        text: conversationAround(at),
        edit,
        range: null,
        field: {
          element,
          x: pressed ? pressed.x - left : width / 2,
          y: pressed ? pressed.y - top : 24,
        },
      });
      cardPlaceRef.current = null;
      openCard({ task: 'reply' });
    };
    chrome.runtime.onMessage.addListener(onMessage);
    return () => chrome.runtime.onMessage.removeListener(onMessage);
  }, [anyModelAvailable]);

  const handOff = (write: () => Promise<void>) => {
    // The panel opens first, inside the click: it can't open after an await.
    openPanel();
    void write()
      .then(() => chrome.runtime.sendMessage({ action: MESSAGE_UPDATE_PANEL_INIT_DATA }))
      .catch((err) => debugLog('SelectionToolbar: panel not opened yet', err));
    close();
  };

  const continueInChat = (request: CardRequest, answer: string) =>
    handOff(() => initSelectionCardContent(request, answer, location.href));

  if (!selected) return <span ref={anchorRef} hidden />;

  const text = selected.text.trim();
  const box = boxOf(selected);
  const view = viewport();
  const { width: vw, height: vh } = view;

  const task = (key: CardTask, label: string): ToolbarButton => ({
    key,
    label,
    icon: TASK_ICONS[key],
    onClick: () => openCard({ task: key }),
  });
  const sep = (key: string): ToolbarButton => ({ sep: true, key });
  const more: ToolbarButton = {
    key: 'more',
    label: t('selectionToolbar.more'),
    icon: 'more',
    active: menu === 'more',
    onClick: () => setMenu(menu === 'more' ? null : 'more'),
  };
  // One reading action for each length, so that no two look alike (as Readwise Reader and Kindle
  // do): a word is looked up in the page, which falls back on its usual sense; a sentence or more is
  // explained in plain words; only a passage long enough to shorten is summarized.
  const short = isShortSelection(text);
  const long = isLongSelection(text);
  const translate = sameLanguage ? [] : [task('translate', t('selectionToolbar.translate'))];
  const buttons: ToolbarButton[] = selected.edit
    ? [
        task('fix', t('selectionToolbar.fix')),
        {
          key: 'rewrite',
          label: t('selectionToolbar.rewrite'),
          icon: TASK_ICONS.rewrite,
          active: menu === 'rewrite',
          onClick: () => setMenu(menu === 'rewrite' ? null : 'rewrite'),
        },
        task('writeTranslate', t('selectionToolbar.translate')),
        sep('sep'),
        more,
      ]
    : short
      ? [
          task('lookup', t('selectionToolbar.lookup')),
          ...translate,
          sep('sep'),
          task('ask', t('selectionToolbar.ask')),
          more,
        ]
      : [
          ...translate,
          task('explain', t('selectionToolbar.explain')),
          ...(long ? [task('summarize', t('selectionToolbar.summarize'))] : []),
          sep('sep'),
          task('ask', t('selectionToolbar.ask')),
          more,
        ];

  const moreEntries: MenuEntry[] = [
    {
      key: 'copy',
      label: t('selectionToolbar.copy'),
      icon: 'copy',
      onClick: () =>
        void copyText(text, anchorRef.current?.getRootNode() ?? null).then(
          (copied) => copied && setFlash(t('selectionToolbar.copied'))
        ),
    },
    ...(!selected.edit
      ? [
          {
            key: 'memo',
            label: t('selectionToolbar.saveMemo'),
            icon: 'memo' as const,
            onClick: () =>
              void chrome.runtime
                .sendMessage({
                  action: MESSAGE_SAVE_MEMO,
                  title: (document.title || location.hostname).slice(0, 100),
                  content: `“${text}”\n\n${location.href}`,
                })
                .then((r) => r?.status === 'success' && setFlash(t('selectionToolbar.memoSaved')))
                .catch(() => {}),
          },
        ]
      : []),
    {
      key: 'panel',
      label: t('selectionToolbar.openInPanel'),
      icon: 'panel',
      onClick: () => handOff(() => initSelectionAttachContent(text, document.title, location.href)),
    },
    { line: true, key: 'line' },
    {
      key: 'site',
      label: t('selectionToolbar.hideOnSite'),
      icon: 'hide',
      onClick: () => {
        setHiddenSites([...hiddenSites, location.hostname]);
        close();
      },
    },
    {
      key: 'all',
      label: t('selectionToolbar.hideEverywhere'),
      icon: 'power',
      onClick: () => {
        setEnabled(false);
        close();
      },
    },
    {
      key: 'settings',
      label: t('selectionToolbar.settings'),
      icon: 'gear',
      onClick: () => {
        setMenu(null);
        setPhase('settings');
      },
    },
  ];

  const rewriteEntries: MenuEntry[] = [
    { heading: t('selectionToolbar.rewrite'), key: 'heading' },
    ...REWRITE_STYLES.flatMap((style): MenuEntry[] => [
      ...(style === 'polite' ? [{ line: true as const, key: 'line1' }] : []),
      {
        key: style,
        label: t(`selectionToolbar.rewriteStyle.${style}`),
        onClick: () => openCard({ task: 'rewrite', style }),
      },
    ]),
    { line: true, key: 'line2' },
  ];

  const customRewrite = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (instruction.trim())
          openCard({ task: 'rewrite', style: 'custom', instruction: instruction.trim() });
      }}
      onKeyDown={(e) => e.stopPropagation()}
      onKeyUp={(e) => e.stopPropagation()}
      className="sz:mx-[4px] sz:mt-[2px] sz:mb-[4px] sz:flex sz:items-center sz:gap-[6px] sz:border sz:border-solid sz:border-edge sz:rounded-[18px] sz:py-[2px] sz:pr-[3px] sz:pl-[10px]"
    >
      <input
        value={instruction}
        onChange={(e) => setInstruction(e.target.value)}
        placeholder={t('selectionToolbar.rewriteStyle.custom')}
        className="sz:flex-1 sz:min-w-0 sz:border-0 sz:outline-none sz:bg-transparent sz:font-sans sz:text-[13px] sz:text-ink"
      />
      <button
        type="submit"
        aria-label={t('selectionToolbar.send')}
        disabled={!instruction.trim()}
        className="sz-send sz:w-[24px] sz:h-[24px]"
      >
        <Icon name="up" size={16} />
      </button>
    </form>
  );

  let content = null;
  if (phase === 'dot' && box && onScreen(box)) {
    content = (
      <button
        type="button"
        aria-label={t('selectionToolbar.open')}
        title={t('selectionToolbar.open')}
        onMouseDown={keepSelection}
        onClick={() => setPhase('toolbar')}
        style={{
          position: 'fixed',
          left: clamp(box.x + 4, 4, vw - 28),
          top: clamp(box.bottom + 4, 4, vh - 28),
          zIndex: TOP,
        }}
        className={[
          'sz-float sz:group sz:w-[24px] sz:h-[24px] sz:p-0 sz:box-border sz:flex sz:items-center',
          'sz:justify-center sz:cursor-pointer sz:hover:border-mint',
        ].join(' ')}
      >
        <RabbitIcon className="sz:w-[13px] sz:h-[13px] sz:block sz:grayscale sz:opacity-55 sz:group-hover:grayscale-0 sz:group-hover:opacity-100" />
      </button>
    );
  } else if (phase === 'toolbar' && box && onScreen(box)) {
    const menuWidth = menu === 'rewrite' ? 170 : 188;
    const { left, top, menuPlace, menuMaxHeight } = placeToolbar(
      box,
      toolbarWidth(buttons),
      menuWidth,
      view
    );
    content = flash ? (
      <div
        ref={keepInWindow}
        role="status"
        style={{ position: 'fixed', left, top, zIndex: TOP }}
        className="sz-float sz:py-[6px] sz:px-[10px] sz:font-sans"
      >
        {flash}
      </div>
    ) : (
      <Toolbar
        buttons={buttons}
        left={left}
        top={top}
        // A scrollbar in the menu follows our theme, not the page's color-scheme.
        menuPlace={{ ...menuPlace, colorScheme: dark ? 'dark' : 'light' }}
        onOpenPanel={() => {
          openPanel();
          close();
        }}
        menu={
          menu === 'more' ? (
            <Menu label={t('selectionToolbar.more')} entries={moreEntries} width={menuWidth} maxHeight={menuMaxHeight} />
          ) : menu === 'rewrite' ? (
            <Menu label={t('selectionToolbar.rewrite')} entries={rewriteEntries} width={menuWidth} maxHeight={menuMaxHeight}>
              {customRewrite}
            </Menu>
          ) : null
        }
      />
    );
  } else if (phase === 'card' || phase === 'settings') {
    // Back from the settings to the toolbar, with the text selected as it was: a dropdown in the
    // settings can take the page's selection.
    const backToToolbar = () => {
      const edit = selected.edit;
      if (selected.range) {
        const selection = window.getSelection();
        selection?.removeAllRanges();
        selection?.addRange(selected.range);
      } else if (edit?.kind === 'input' && edit.element.isConnected) {
        edit.element.focus();
        edit.element.setSelectionRange(edit.start, edit.end);
      }
      setPhase('toolbar');
    };
    const width = phase === 'settings' ? 300 : card?.task === 'fix' ? CARD_WIDTH + 40 : CARD_WIDTH;
    if (box) {
      const left = clamp(box.x - width / 2, 8, vw - width - 8);
      const spaceBelow = vh - box.bottom - 16;
      const spaceAbove = box.top - 16;
      cardPlaceRef.current =
        spaceBelow >= 260 || spaceBelow >= spaceAbove
          ? { left, top: Math.max(8, box.bottom + 8), maxHeight: Math.max(160, spaceBelow) }
          : { left, bottom: vh - box.top + 8, maxHeight: spaceAbove };
    }
    const place = cardPlaceRef.current ?? { left: (vw - width) / 2, top: 16, maxHeight: vh - 32 };
    content =
      phase === 'settings' ? (
        // The dropdowns open in the outer box, which doesn't clip them as the scrolling inner one
        // would, and stays above the page with it.
        <div
          role="dialog"
          aria-label={t('selectionToolbar.settingsTitle')}
          onMouseDown={keepSelection}
          onKeyDown={(e) => e.stopPropagation()}
          // Scrollbars follow our theme, not the page's color-scheme.
          style={{
            position: 'fixed',
            zIndex: TOP,
            width,
            colorScheme: dark ? 'dark' : 'light',
            ...place,
          }}
          className="sz:flex sz:flex-col"
        >
          <div className="sz-float sz:min-h-0 sz:rounded-[12px] sz:overflow-y-auto sz:box-border sz:font-sans">
            <div className="sz:flex sz:items-center sz:gap-[4px]">
              <button type="button" aria-label={t('onboarding.back')} onClick={backToToolbar} className="sz-mark">
                <Icon name="back" size={18} />
              </button>
              <b className="sz:flex-1 sz:min-w-0 sz:font-semibold">{t('selectionToolbar.settingsTitle')}</b>
              <button type="button" aria-label={t('selectionToolbar.close')} onClick={close} className="sz-mark">
                <Icon name="close" size={18} />
              </button>
            </div>
            <ConfigProvider
              getPopupContainer={(trigger) => trigger?.closest<HTMLElement>('[role=dialog]') ?? trigger!}
            >
              <SelectionToolbarSettings compact />
            </ConfigProvider>
          </div>
        </div>
      ) : card ? (
        <Card
          key={cardKey}
          spec={card}
          text={text}
          edit={selected.edit}
          defaultLanguage={card.task === 'writeTranslate' ? writeLanguage : targetLanguage}
          // A language picked in the card stays: writing's own, and for reading the translation
          // language that page translation and captions share.
          onLanguage={card.task === 'writeTranslate' ? setWriteLanguage : setTargetLanguage}
          characterIndex={characterIndex}
          dark={dark}
          position={place}
          chrome={
            card.sentence !== undefined && altChrome.offered
              ? {
                  on: altChrome.on,
                  // Without a model there is no other translator: the side panel connects one.
                  onChange: anyModelAvailable ? altChrome.setOn : openPanel,
                }
              : undefined
          }
          onClose={close}
          onContinue={continueInChat}
        />
      ) : null;
  }

  return (
    <>
      <span ref={anchorRef} hidden />
      {content}
    </>
  );
};

export default SelectionToolbar;
