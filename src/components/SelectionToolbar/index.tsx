import CopyIcon from '@/assets/icons/selection/s_copy.svg?react';
import HideIcon from '@/assets/icons/selection/s_hide.svg?react';
import MemoIcon from '@/assets/icons/selection/s_memo.svg?react';
import PanelIcon from '@/assets/icons/selection/s_panel.svg?react';
import PowerIcon from '@/assets/icons/selection/s_power.svg?react';
import RabbitIcon from '@/assets/icons/selection/rabbit.svg?react';
import SendIcon from '@/assets/icons/selection/s_send.svg?react';
import SettingIcon from '@/assets/icons/selection/s_setting.svg?react';
import { characterCountChat } from '@/components/Character/CharacterPickToggle';
import Card, { CARD_WIDTH, CardSpec } from '@/components/SelectionToolbar/Card';
import {
  copyText,
  keepSelection,
  Menu,
  MenuEntry,
  MoreIcon,
  TASK_ICONS,
  themeColors,
  TOP,
} from '@/components/SelectionToolbar/parts';
import SelectionToolbarSettings from '@/components/SelectionToolbar/SelectionToolbarSettings';
import Toolbar, {
  TOOLBAR_HEIGHT,
  ToolbarButton,
  toolbarWidth,
} from '@/components/SelectionToolbar/Toolbar';
import {
  MESSAGE_SAVE_MEMO,
  MESSAGE_UPDATE_PANEL_INIT_DATA,
  SUMMARY_PAGE_TEXT_MAX_CHARS,
} from '@/config/constants';
import { useTranslateTargetLanguage } from '@/hooks/language';
import { useThemeValue } from '@/hooks/layout';
import { useAnyModelAvailable } from '@/hooks/models';
import {
  useSelectionToolbar,
  useSelectionToolbarAltUnit,
  useSelectionToolbarHiddenSites,
  useSelectionToolbarMode,
  useSelectionToolbarScope,
  useSelectionWriteLanguage,
} from '@/hooks/selectionToolbar';
import { hashStringToIndex } from '@/lib/hash';
import { initSelectionAttachContent, initSelectionCardContent } from '@/lib/initPanelData';
import {
  type CardRequest,
  type CardTask,
  isLongSelection,
  isShortSelection,
  REWRITE_STYLES,
} from '@/lib/selectionCard';
import { editableRoot, type EditTarget, fieldSelection } from '@/lib/selectionEdit';
import { selectText, type TextAtPoint, textAtPoint } from '@/lib/textAtPoint';
import { isInLanguage } from '@/lib/textLanguage';
import { debugLog } from '@/logs';
import { panelService } from '@/services/panelService';
import { ConfigProvider } from 'antd';
import { CSSProperties, useCallback, useEffect, useRef, useState } from 'react';
import { LeftOutlined } from '@ant-design/icons';
import { useTranslation } from 'react-i18next';

// The selection toolbar (issue #49): selecting text on a page shows a faint rabbit button beside
// it, which opens a toolbar of what Shizue can do with the text; each tool answers in a card next
// to it. Text selected in an input field gets the writing tools, whose answer can replace it.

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

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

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

  const settings = { enabled, mode, scope, altUnit, hiddenSites };
  const settingsRef = useRef(settings);
  settingsRef.current = settings;
  const openRef = useRef<{ selected: Selected | null; phase: Phase }>({ selected, phase });
  openRef.current = { selected, phase };

  const close = useCallback(() => {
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
      if (!event.isTrusted || inside(event)) return;
      if (openRef.current.selected) close();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (!event.isTrusted || inside(event)) return;
      // In every mode, pressing Alt over text already selected shows the toolbar too, not only
      // holding it while selecting. With none selected, it selects the sentence or word under the
      // mouse first; with the rabbit or toolbar open, Alt over other text moves the selection
      // there, and over the selection itself opens the toolbar from the rabbit.
      if (event.key === 'Alt' && !event.repeat && showable()) {
        const { selected, phase } = openRef.current;
        if (!selected && readSelection(lastPoint)) {
          show(lastPoint, true);
          return;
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
    document.addEventListener('selectionchange', onSelectionChange);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
    return () => {
      window.removeEventListener('mouseup', onMouseUp, { capture: true });
      window.removeEventListener('mousedown', onMouseDown, { capture: true });
      window.removeEventListener('mousemove', onMouseMove, { capture: true });
      document.removeEventListener('keydown', onKeyDown, { capture: true });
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
    if (!anyModelAvailable) {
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
  const vw = window.innerWidth;
  const vh = window.innerHeight;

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
    icon: MoreIcon,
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
      icon: CopyIcon,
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
            icon: MemoIcon,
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
      icon: PanelIcon,
      onClick: () => handOff(() => initSelectionAttachContent(text, document.title, location.href)),
    },
    { line: true, key: 'line' },
    {
      key: 'site',
      label: t('selectionToolbar.hideOnSite'),
      icon: HideIcon,
      onClick: () => {
        setHiddenSites([...hiddenSites, location.hostname]);
        close();
      },
    },
    {
      key: 'all',
      label: t('selectionToolbar.hideEverywhere'),
      icon: PowerIcon,
      onClick: () => {
        setEnabled(false);
        close();
      },
    },
    {
      key: 'settings',
      label: t('selectionToolbar.settings'),
      icon: SettingIcon,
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
      className="sz:mx-[4px] sz:mt-[2px] sz:mb-[4px] sz:flex sz:items-center sz:gap-[6px] sz:border sz:border-solid sz:border-(color:--sz-card-line) sz:rounded-[18px] sz:py-[2px] sz:pr-[3px] sz:pl-[10px]"
    >
      <input
        value={instruction}
        onChange={(e) => setInstruction(e.target.value)}
        placeholder={t('selectionToolbar.rewriteStyle.custom')}
        className="sz:flex-1 sz:min-w-0 sz:border-0 sz:outline-none sz:bg-transparent sz:font-sans sz:text-[13px] sz:text-(color:--sz-card-text)"
      />
      <button
        type="submit"
        aria-label={t('selectionToolbar.send')}
        disabled={!instruction.trim()}
        className="sz:w-[24px] sz:h-[24px] sz:rounded-[12px] sz:border-0 sz:p-0 sz:flex sz:items-center sz:justify-center sz:bg-[#32ccbc] sz:text-[#10302b] sz:cursor-pointer sz:disabled:opacity-50"
      >
        <SendIcon className="sz:w-[12px] sz:h-[12px] sz:block" />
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
          'sz:group sz:w-[24px] sz:h-[24px] sz:p-0 sz:box-border sz:rounded-[7px] sz:flex sz:items-center',
          'sz:justify-center sz:cursor-pointer sz:border sz:border-solid',
          dark
            ? 'sz:bg-[rgba(26,27,34,0.92)] sz:border-[rgba(255,255,255,0.12)]'
            : 'sz:bg-[rgba(255,255,255,0.92)] sz:border-[rgba(16,48,43,0.12)]',
          'sz:shadow-[0_1px_4px_rgba(0,0,0,0.12)] sz:hover:border-[#32ccbc]',
          'sz:hover:shadow-[0_2px_8px_rgba(34,211,238,0.35)]',
        ].join(' ')}
      >
        <RabbitIcon className="sz:w-[15px] sz:h-[15px] sz:block sz:grayscale sz:opacity-55 sz:group-hover:grayscale-0 sz:group-hover:opacity-100" />
      </button>
    );
  } else if (phase === 'toolbar' && box && onScreen(box)) {
    const width = toolbarWidth(buttons);
    const below = box.bottom + 8 + TOOLBAR_HEIGHT <= vh - 8;
    const top = below ? box.bottom + 8 : Math.max(8, box.top - TOOLBAR_HEIGHT - 8);
    const left = clamp(box.x - 40, 8, vw - width - 8);
    content = flash ? (
      <div
        role="status"
        style={{ position: 'fixed', left, top, zIndex: TOP, ...themeColors(dark) }}
        className="sz:py-[5px] sz:px-[11px] sz:bg-(color:--sz-card-bg) sz:rounded-[8px] sz:shadow-[0_2px_10px_rgba(0,0,0,0.15)] sz:font-sans sz:text-[13px] sz:text-(color:--sz-card-accent)"
      >
        {flash}
      </div>
    ) : (
      <Toolbar
        buttons={buttons}
        left={left}
        top={top}
        dark={dark}
        // A menu goes up when there is no room for it under the toolbar.
        menuAbove={top + TOOLBAR_HEIGHT + 330 > vh && top > 330}
        menu={
          menu === 'more' ? (
            <Menu label={t('selectionToolbar.more')} entries={moreEntries} width={188} />
          ) : menu === 'rewrite' ? (
            <Menu label={t('selectionToolbar.rewrite')} entries={rewriteEntries} width={170}>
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
          {/* Framed as the toggle's translation settings are (Modal/TogglePopoverModal): the
              title in the middle, back and close on its line. */}
          <div
            className={`sz:relative sz:min-h-0 sz:rounded-[10px] sz:shadow-[0_10px_30px_-6px_rgba(0,0,0,0.2),0_2px_6px_rgba(0,0,0,0.06)] sz:px-[12px] sz:pt-[10px] sz:pb-[12px] sz:overflow-y-auto sz:box-border sz:flex sz:flex-col sz:items-center ${
              dark ? 'sz:bg-[#1A1B22]' : 'sz:bg-white'
            }`}
          >
            <button
              type="button"
              aria-label={t('onboarding.back')}
              onClick={backToToolbar}
              className={`sz:absolute sz:top-[8px] sz:left-[10px] sz:p-0 sz:border-0 sz:cursor-pointer sz:bg-transparent sz:text-[11px] sz:leading-none ${
                dark
                  ? 'sz:text-white sz:hover:text-gray-300'
                  : 'sz:text-gray-600 sz:hover:text-black'
              }`}
            >
              <LeftOutlined />
            </button>
            <button
              type="button"
              aria-label={t('selectionToolbar.close')}
              onClick={close}
              className={`sz:absolute sz:top-[8px] sz:right-[10px] sz:p-0 sz:border-0 sz:cursor-pointer sz:bg-transparent sz:text-[12px] ${
                dark
                  ? 'sz:text-white sz:hover:text-gray-300'
                  : 'sz:text-gray-600 sz:hover:text-black'
              }`}
            >
              ✕
            </button>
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
