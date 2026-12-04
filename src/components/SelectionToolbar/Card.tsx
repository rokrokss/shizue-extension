import BelowIcon from '@/assets/icons/selection/s_below.svg?react';
import ChatIcon from '@/assets/icons/selection/s_chat.svg?react';
import CloseIcon from '@/assets/icons/selection/s_close.svg?react';
import CopyIcon from '@/assets/icons/selection/s_copy.svg?react';
import MemoIcon from '@/assets/icons/selection/s_memo.svg?react';
import ReplaceIcon from '@/assets/icons/selection/s_replace.svg?react';
import RetryIcon from '@/assets/icons/selection/s_retry.svg?react';
import SendIcon from '@/assets/icons/selection/s_send.svg?react';
import CharacterPickToggle from '@/components/Character/CharacterPickToggle';
import { DotCycle } from '@/components/Loader/DotCycle';
import AnswerText from '@/components/SelectionToolbar/AnswerText';
import {
  copyText,
  IconButton,
  INVERT,
  keepSelection,
  POPOVER,
  SMALL_ICON,
  TOP,
} from '@/components/SelectionToolbar/parts';
import { useCardStream } from '@/components/SelectionToolbar/useCardStream';
import { MESSAGE_SAVE_MEMO } from '@/config/constants';
import type { Language } from '@/hooks/language';
import { CHATGPT_SIGN_IN_ENDED_ERROR } from '@/lib/chatgpt';
import { languageOptions } from '@/lib/language';
import { thinkingSeconds } from '@/lib/reasoning';
import {
  type CardRequest,
  type CardTask,
  changeCount,
  cleanRewrite,
  diffText,
  isWritingTask,
  type RewriteStyle,
} from '@/lib/selectionCard';
import { type EditTarget, writeEdit } from '@/lib/selectionEdit';
import { xrayOfPage } from '@/lib/xrayPage';
import { CSSProperties, KeyboardEvent, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

export type CardSpec = { task: CardTask; style?: RewriteStyle; instruction?: string };

export const CARD_WIDTH = 320;

// The card's colors, as CSS variables on its root (IconButton and AnswerText read them too). Dark
// mode has colors of its own rather than the light card inverted: text drawn dark on white and then
// inverted came out thin and hard to read.
const LIGHT = {
  '--sz-card-bg': '#ffffff',
  '--sz-card-tip': '#ffffff',
  '--sz-card-tip-text': '#000000',
  '--sz-card-text': '#1f1f1f',
  '--sz-card-answer': '#000000',
  '--sz-card-muted': '#6b6b6b',
  '--sz-card-head': '#effcf9',
  '--sz-card-head-line': '#d5f2ed',
  '--sz-card-head-text': '#10302b',
  '--sz-card-accent': '#0d6e63',
  '--sz-card-chip-line': '#bfeee7',
  '--sz-card-hover': '#e6f7f4',
  '--sz-card-cite': '#e3f8f5',
  '--sz-card-soft': '#f2f4f1',
  '--sz-card-soft-text': '#374151',
  '--sz-card-line': '#d9d9d9',
  '--sz-card-error': '#b4532a',
  '--sz-thinking-dim': 'rgba(0,0,0,0.4)',
  '--sz-thinking-bright': 'rgba(0,0,0,0.85)',
} as CSSProperties;

// The background and text of the dark settings panels (index.tsx, SelectionToolbarSettings).
const DARK = {
  '--sz-card-bg': '#1A1B22',
  // The toggle's dark tooltips (Toggle/OverlayMenuItem).
  '--sz-card-tip': '#505362',
  '--sz-card-tip-text': '#ffffff',
  '--sz-card-text': '#e5e7eb',
  '--sz-card-answer': '#e5e7eb',
  '--sz-card-muted': '#9ca3af',
  '--sz-card-head': '#1d2a2b',
  '--sz-card-head-line': '#2b3d3c',
  '--sz-card-head-text': '#d3f3ee',
  '--sz-card-accent': '#5fd6c7',
  '--sz-card-chip-line': '#2f5a54',
  '--sz-card-hover': 'rgba(50,204,188,0.14)',
  '--sz-card-cite': 'rgba(50,204,188,0.16)',
  '--sz-card-soft': '#2a2b33',
  '--sz-card-soft-text': '#d1d5db',
  '--sz-card-line': '#3a3b44',
  '--sz-card-error': '#f0956e',
  '--sz-thinking-dim': 'rgba(255,255,255,0.4)',
  '--sz-thinking-bright': 'rgba(255,255,255,0.85)',
} as CSSProperties;

// The passage an X-ray's answer points to ([¶3]), found and selected on the page.
const findPassage = (passages: string, n: number) => {
  const line = passages.split('\n').find((l) => l.startsWith(`[¶${n}] `));
  const start = line?.slice(`[¶${n}] `.length).trim().split(/\s+/).slice(0, 8).join(' ');
  if (!start) return;
  window.getSelection()?.removeAllRanges();
  (window as any).find?.(start, false, false, true);
};

// The chat's "Thinking · 4s" with a light sweeping across it (Chat/ThinkingBlock, global.css), in
// the card's --sz-thinking colors.
const ThinkingLabel = () => {
  const { t } = useTranslation();
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="sz-thinking-live sz:font-answer sz:text-[13px]">
      <span className="sz-thinking-label">
        {t('chat.thinking', { seconds: thinkingSeconds(now - startedAt) })}
      </span>
    </div>
  );
};

const Card = ({
  spec,
  text,
  edit,
  defaultLanguage,
  onLanguage,
  characterIndex,
  dark,
  position,
  onClose,
  onContinue,
}: {
  spec: CardSpec;
  text: string;
  edit: EditTarget | null;
  defaultLanguage: Language;
  onLanguage?: (language: Language) => void;
  characterIndex: number;
  dark: boolean;
  position: CSSProperties;
  onClose: () => void;
  onContinue: (request: CardRequest, answer: string) => void;
}) => {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLDivElement>(null);
  const { answer, start } = useCardStream();
  const [language, setLanguage] = useState(defaultLanguage);
  const [question, setQuestion] = useState('');
  const [asked, setAsked] = useState<string | null>(null);
  // What the last button did, shown in the footer for a moment.
  const [notice, setNotice] = useState<string | null>(null);
  const writing = isWritingTask(spec.task);
  const translating = spec.task === 'translate' || spec.task === 'writeTranslate';
  const xray = useMemo(
    () => (spec.task === 'lookup' ? xrayOfPage(text) : undefined),
    [spec.task, text]
  );

  const request = (q: string | null = asked): CardRequest => ({
    task: spec.task,
    text,
    title: document.title,
    ...(translating ? { language } : {}),
    ...(xray ? { xray } : {}),
    ...(q ? { question: q } : {}),
    ...(spec.style ? { style: spec.style, instruction: spec.instruction } : {}),
  });

  const run = (q?: string) => start(request(q));

  useEffect(() => {
    if (spec.task !== 'ask') run();
    // A new language asks again.
  }, [language]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 1800);
    return () => clearTimeout(timer);
  }, [notice]);

  const ask = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setAsked(trimmed);
    run(trimmed);
  };

  const streaming = !!answer && !answer.done;
  const result = writing && answer?.done && !answer.error ? cleanRewrite(answer.text, text) : '';
  const diff = useMemo(
    () => (spec.task === 'fix' && result ? diffText(text, result) : null),
    [spec.task, result, text]
  );
  const fixes = diff ? changeCount(diff) : 0;
  const unchanged = writing && answer?.done && !answer.error && result.trim() === text.trim();

  const copy = async () => {
    const value = writing ? result || answer?.text || '' : (answer?.text ?? '');
    if (value && (await copyText(value, rootRef.current))) setNotice(t('selectionToolbar.copied'));
  };

  const saveMemo = async () => {
    if (!answer?.text) return;
    const quote = text.length > 300 ? `${text.slice(0, 300)}…` : text;
    const content = [
      `“${quote}”`,
      asked ?? '',
      answer.text.trim(),
      `${document.title}\n${location.href}`,
    ]
      .filter(Boolean)
      .join('\n\n');
    const response = await chrome.runtime
      .sendMessage({ action: MESSAGE_SAVE_MEMO, title: `${title} · ${text.slice(0, 40)}`, content })
      .catch(() => null);
    if (response?.status === 'success') setNotice(t('selectionToolbar.memoSaved'));
  };

  const put = async (where: 'replace' | 'below') => {
    if (!edit || !result) return;
    if (writeEdit(edit, result, where)) {
      onClose();
      return;
    }
    // The field changed or went away since: the text goes to the clipboard instead.
    if (await copyText(result, rootRef.current)) setNotice(t('selectionToolbar.copiedInstead'));
  };

  const title =
    spec.task === 'writeTranslate'
      ? t('selectionToolbar.translate')
      : spec.task === 'lookup'
        ? t('selectionToolbar.lookupTitle')
        : t(`selectionToolbar.${spec.task}`);

  const chip =
    'sz:text-[12px] sz:px-[6px] sz:rounded-[8px] sz:bg-(color:--sz-card-bg) sz:border sz:border-solid sz:border-(color:--sz-card-chip-line) sz:text-(color:--sz-card-accent)';

  let body;
  if (spec.task === 'ask' && !asked) {
    body = null;
  } else if (!answer || (!answer.text && !answer.done)) {
    body =
      // What the side panel shows while it waits (Chat/ChatContainer, Chat/ThinkingBlock).
      answer?.thinking ? (
        <ThinkingLabel />
      ) : (
        <div className="sz:text-[18px] sz:leading-[20px] sz:pl-[2px]">
          <DotCycle />
        </div>
      );
  } else if (answer.error && !answer.text) {
    body = (
      <div className="sz:text-(color:--sz-card-error)">
        {answer.errorCode === CHATGPT_SIGN_IN_ENDED_ERROR
          ? t('chatgpt.signInRequired')
          : t('selectionToolbar.error')}
      </div>
    );
  } else if (diff) {
    body = (
      <div className="sz:whitespace-pre-wrap sz:break-words">
        {diff.map((part, i) =>
          part.type === 'same' ? (
            <span key={i}>{part.text}</span>
          ) : part.type === 'del' ? (
            <del key={i} className="sz:text-[#8a8a8a] sz:mr-[3px]">
              {part.text}
            </del>
          ) : (
            <ins
              key={i}
              className="sz:no-underline sz:bg-[rgba(50,204,188,0.22)] sz:border-0 sz:border-b-2 sz:border-solid sz:border-[#32ccbc]"
            >
              {part.text}
            </ins>
          )
        )}
      </div>
    );
  } else if (writing) {
    body = <div className="sz:whitespace-pre-wrap sz:break-words">{result || answer.text}</div>;
  } else {
    body = (
      <AnswerText
        text={answer.text}
        onCite={xray ? (n) => findPassage(xray.passages, n) : undefined}
      />
    );
  }

  const notes = [
    xray?.cut && answer?.done ? t('selectionToolbar.cutNote') : '',
    answer?.truncated ? t('selectionToolbar.truncated') : '',
    unchanged ? t('selectionToolbar.noFixes') : '',
  ].filter(Boolean);

  const stopKeys = (event: KeyboardEvent) => {
    // Page shortcuts don't fire while typing here.
    event.stopPropagation();
    if (event.key === 'Escape') onClose();
  };

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-label={title}
      onMouseDown={keepSelection}
      onKeyDown={stopKeys}
      onKeyUp={(e) => e.stopPropagation()}
      style={{
        position: 'fixed',
        zIndex: TOP,
        width: spec.task === 'fix' ? CARD_WIDTH + 40 : CARD_WIDTH,
        // Scrollbars and the language list follow our theme, not the page's color-scheme.
        colorScheme: dark ? 'dark' : 'light',
        ...(dark ? DARK : LIGHT),
        ...position,
      }}
      className={`${POPOVER} sz:flex sz:flex-col sz:overflow-hidden sz:box-border sz:font-answer sz:text-[14px] sz:leading-[1.5] sz:text-(color:--sz-card-text)`}
    >
      <div className="sz:flex sz:items-center sz:gap-[6px] sz:py-[3px] sz:pr-[3px] sz:pl-[8px] sz:bg-(color:--sz-card-head) sz:border-0 sz:border-b sz:border-solid sz:border-(color:--sz-card-head-line) sz:shrink-0">
        <div className="sz:flex-1 sz:min-w-0 sz:flex sz:items-center sz:gap-[6px] sz:text-[13px] sz:text-(color:--sz-card-head-text)">
          <div className="sz:w-[18px] sz:h-[16px] sz:flex sz:items-center sz:justify-center sz:shrink-0">
            {/* The animals' dark sheets are drawn to be shown inverted. */}
            <div style={{ zoom: 0.5, filter: dark ? INVERT : 'none' }}>
              <CharacterPickToggle index={characterIndex} dark={dark} />
            </div>
          </div>
          <span className="sz:shrink-0">{title}</span>
          {translating && (
            <label
              className={`${chip} sz:inline-flex sz:items-center sz:gap-[3px] sz:min-w-0 sz:cursor-pointer`}
            >
              <select
                aria-label={t('selectionToolbar.language')}
                value={language}
                onChange={(e) => {
                  setLanguage(e.target.value as Language);
                  onLanguage?.(e.target.value as Language);
                }}
                // As wide as the language shown, not the longest one.
                style={{ fieldSizing: 'content' } as CSSProperties}
                className="sz:appearance-none sz:bg-transparent sz:border-0 sz:p-0 sz:min-w-0 sz:max-w-[140px] sz:font-answer sz:text-[12px] sz:text-(color:--sz-card-accent) sz:outline-none sz:cursor-pointer"
              >
                {languageOptions(t).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <span aria-hidden>▾</span>
            </label>
          )}
          {spec.task === 'lookup' && (
            <span className={`${chip} sz:truncate sz:min-w-0`}>{text}</span>
          )}
          {spec.task === 'rewrite' && spec.style && (
            <span className={`${chip} sz:truncate sz:min-w-0`}>
              {spec.style === 'custom'
                ? spec.instruction
                : t(`selectionToolbar.rewriteStyle.${spec.style}`)}
            </span>
          )}
          {spec.task === 'fix' && answer?.done && !answer.error && !unchanged && (
            <span className="sz:text-[12px] sz:text-(color:--sz-card-muted)">
              {t('selectionToolbar.fixCount', { count: fixes })}
            </span>
          )}
        </div>
        <IconButton label={t('selectionToolbar.close')} onClick={onClose} tipBelow>
          <CloseIcon className={SMALL_ICON} />
        </IconButton>
      </div>

      <div
        data-selectable
        className="sz:px-[12px] sz:pt-[8px] sz:pb-[4px] sz:text-[14px] sz:leading-[20px] sz:text-(color:--sz-card-answer) sz:overflow-y-auto sz:min-h-0"
      >
        {spec.task === 'ask' && (
          <div className="sz:text-[13px] sz:text-(color:--sz-card-muted) sz:mb-[6px] sz:line-clamp-3 sz:break-words">
            “{text}”
          </div>
        )}
        {asked && <div className="sz:font-bold sz:mb-[4px] sz:break-words">{asked}</div>}
        {body}
        {notes.map((note) => (
          <div key={note} className="sz:text-[12px] sz:text-(color:--sz-card-muted) sz:mt-[6px]">
            {note}
          </div>
        ))}
      </div>

      {spec.task === 'ask' && !asked ? (
        <>
          <div className="sz:flex sz:gap-[5px] sz:flex-wrap sz:px-[8px] sz:pb-[8px]">
            {(['simple', 'evidence', 'example'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => ask(t(`selectionToolbar.suggest.${key}`))}
                className="sz:font-answer sz:text-[12px] sz:py-[2px] sz:px-[8px] sz:rounded-[10px] sz:border-0 sz:bg-(color:--sz-card-soft) sz:text-(color:--sz-card-soft-text) sz:cursor-pointer sz:hover:bg-(color:--sz-card-hover)"
              >
                {t(`selectionToolbar.suggest.${key}`)}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(question);
            }}
            className="sz:mx-[8px] sz:mb-[8px] sz:flex sz:items-center sz:gap-[6px] sz:border sz:border-solid sz:border-(color:--sz-card-line) sz:rounded-[15px] sz:py-[2px] sz:pr-[2px] sz:pl-[10px]"
          >
            <input
              autoFocus
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={t('selectionToolbar.askPlaceholder')}
              className="sz:flex-1 sz:min-w-0 sz:border-0 sz:outline-none sz:bg-transparent sz:font-answer sz:text-[13px] sz:text-(color:--sz-card-text)"
            />
            <button
              type="submit"
              aria-label={t('selectionToolbar.send')}
              disabled={!question.trim()}
              className="sz:w-[24px] sz:h-[24px] sz:rounded-[12px] sz:border-0 sz:p-0 sz:flex sz:items-center sz:justify-center sz:bg-[#32ccbc] sz:text-[#10302b] sz:cursor-pointer sz:disabled:opacity-50 sz:disabled:cursor-default"
            >
              <SendIcon className="sz:w-[12px] sz:h-[12px] sz:block" />
            </button>
          </form>
        </>
      ) : (
        <div className="sz:flex sz:items-center sz:gap-[2px] sz:pt-[4px] sz:px-[6px] sz:pb-[6px] sz:shrink-0">
          {writing ? (
            <>
              <button
                type="button"
                disabled={!result || !edit || unchanged}
                onClick={() => put('replace')}
                className="sz:h-[26px] sz:pr-[10px] sz:pl-[8px] sz:ml-[2px] sz:mr-[4px] sz:border sz:border-solid sz:border-[#32ccbc] sz:rounded-[6px] sz:bg-[#32ccbc] sz:font-answer sz:text-[13px] sz:inline-flex sz:items-center sz:gap-[5px] sz:text-[#10302b] sz:cursor-pointer sz:disabled:opacity-50 sz:disabled:cursor-default"
              >
                <ReplaceIcon className={SMALL_ICON} />
                {t('selectionToolbar.replace')}
              </button>
              <button
                type="button"
                disabled={!result || !edit || unchanged}
                onClick={() => put('below')}
                className="sz:h-[26px] sz:pr-[10px] sz:pl-[8px] sz:mr-[4px] sz:border sz:border-solid sz:border-(color:--sz-card-line) sz:rounded-[6px] sz:bg-(color:--sz-card-bg) sz:font-answer sz:text-[13px] sz:inline-flex sz:items-center sz:gap-[5px] sz:text-(color:--sz-card-text) sz:cursor-pointer sz:disabled:opacity-50 sz:disabled:cursor-default"
              >
                <BelowIcon className={SMALL_ICON} />
                {t('selectionToolbar.insertBelow')}
              </button>
              <IconButton
                label={t('selectionToolbar.copy')}
                onClick={copy}
                disabled={!answer?.text}
              >
                <CopyIcon className={SMALL_ICON} />
              </IconButton>
              <IconButton
                label={t('selectionToolbar.retry')}
                onClick={() => run()}
                disabled={streaming}
              >
                <RetryIcon className={SMALL_ICON} />
              </IconButton>
            </>
          ) : (
            <>
              <IconButton
                label={t('selectionToolbar.copy')}
                onClick={copy}
                disabled={!answer?.text}
              >
                <CopyIcon className={SMALL_ICON} />
              </IconButton>
              <IconButton
                label={t('selectionToolbar.retry')}
                onClick={() => run()}
                disabled={streaming}
              >
                <RetryIcon className={SMALL_ICON} />
              </IconButton>
              <IconButton
                label={t('selectionToolbar.saveMemo')}
                onClick={saveMemo}
                disabled={!answer?.done || !answer.text}
              >
                <MemoIcon className={SMALL_ICON} />
              </IconButton>
            </>
          )}
          {notice && (
            <span className="sz:text-[12px] sz:text-(color:--sz-card-accent) sz:ml-[4px] sz:truncate">
              {notice}
            </span>
          )}
          {!writing && (
            <button
              type="button"
              disabled={!answer?.done || !answer.text}
              onClick={() => answer && onContinue(request(), answer.text)}
              className="sz:ml-auto sz:h-[26px] sz:rounded-[6px] sz:hover:bg-(color:--sz-card-hover) sz:border-0 sz:bg-transparent sz:font-answer sz:text-[13px] sz:text-(color:--sz-card-accent) sz:inline-flex sz:items-center sz:gap-[5px] sz:px-[6px] sz:cursor-pointer sz:disabled:opacity-50 sz:disabled:cursor-default sz:shrink-0"
            >
              <ChatIcon className={SMALL_ICON} />
              {t('selectionToolbar.continueInChat')}
            </button>
          )}
        </div>
      )}
    </div>
  );
};

export default Card;
