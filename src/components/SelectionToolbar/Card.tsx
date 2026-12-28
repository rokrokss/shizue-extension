import RabbitIcon from '@/assets/icons/selection/rabbit.svg?react';
import CharacterPickToggle from '@/components/Character/CharacterPickToggle';
import Beat from '@/components/Parts/Beat';
import Icon from '@/components/Parts/Icon';
import AnswerText from '@/components/SelectionToolbar/AnswerText';
import { copyText, IconButton, keepSelection, TOP } from '@/components/SelectionToolbar/parts';
import { useCardStream } from '@/components/SelectionToolbar/useCardStream';
import { MESSAGE_SAVE_MEMO } from '@/config/constants';
import type { Language } from '@/hooks/language';
import { CHATGPT_SIGN_IN_ENDED_ERROR } from '@/lib/chatgpt';
import { languageOptions } from '@/lib/language';
import { thinkingSeconds } from '@/lib/reasoning';
import { hasConversation } from '@/lib/replyContext';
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

// `sentence`: the card Alt opens, for the word under the mouse in that sentence, on a page in
// `pageLanguage`.
export type CardSpec = {
  task: CardTask;
  style?: RewriteStyle;
  instruction?: string;
  sentence?: string;
  pageLanguage?: string;
};

export const CARD_WIDTH = 320;

// The passage an X-ray's answer points to ([¶3]), found and selected on the page.
const findPassage = (passages: string, n: number) => {
  const line = passages.split('\n').find((l) => l.startsWith(`[¶${n}] `));
  const start = line?.slice(`[¶${n}] `.length).trim().split(/\s+/).slice(0, 8).join(' ');
  if (!start) return;
  window.getSelection()?.removeAllRanges();
  (window as any).find?.(start, false, false, true);
};

// The chat's "Thinking · 4s" (Chat/ThinkingBlock).
const ThinkingLabel = () => {
  const { t } = useTranslation();
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(startedAt);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return (
    <div className="sz-did sz-did-live">
      {t('chat.thinking', { seconds: thinkingSeconds(now - startedAt) })}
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
  chrome: chromeTranslation,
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
  // Whether Chrome's own translator translates, where it can.
  chrome?: { on: boolean; onChange: (on: boolean) => void };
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
  const replying = spec.task === 'reply';
  const translating = spec.task === 'translate' || spec.task === 'writeTranslate';
  const xray = useMemo(
    () => (spec.task === 'lookup' ? xrayOfPage(text) : undefined),
    [spec.task, text]
  );

  // Nothing on the page to answer: the user says what to write first.
  const nothingToAnswer = replying && !hasConversation(text);

  const request = (q: string | null = asked): CardRequest => ({
    task: spec.task,
    text,
    // For a reply the site tells whether it is a mail, a comment or a chat.
    title: replying ? `${document.title} (${location.hostname})` : document.title,
    ...(translating ? { language, sentence: spec.sentence } : {}),
    ...(chromeTranslation?.on ? { chromeFrom: spec.pageLanguage } : {}),
    ...(xray ? { xray } : {}),
    ...(q ? { question: q } : {}),
    ...(spec.style ? { style: spec.style, instruction: spec.instruction } : {}),
  });

  const run = (q?: string) => start(request(q));

  useEffect(() => {
    if (spec.task !== 'ask' && !nothingToAnswer) run();
    // A new language or translator asks again.
  }, [language, chromeTranslation?.on]);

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
  const result =
    writing && answer?.done && !answer.error ? cleanRewrite(answer.text, replying ? '' : text) : '';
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

  const put = async (where: 'replace' | 'below' | 'caret') => {
    if (!edit || !result) return;
    if (await writeEdit(edit, result, where)) {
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
    'sz:text-[12px] sz:font-medium sz:px-[6px] sz:rounded-[8px] sz:border sz:border-solid sz:border-line sz:text-muted';

  let body;
  if (spec.task === 'ask' && !asked) {
    body = null;
  } else if (nothingToAnswer && !answer) {
    body = t('selectionToolbar.replyNothing');
  } else if (!answer || (!answer.text && !answer.done)) {
    body =
      // What the side panel shows while it waits (Chat/ChatContainer, Chat/ThinkingBlock).
      answer?.thinking ? (
        <ThinkingLabel />
      ) : (
        <div aria-busy="true" className="sz:flex sz:items-center sz:gap-[8px] sz:min-h-[22px]">
          <Beat />
          {answer?.preparing && (
            <span className="sz:text-[13px] sz:leading-[19px] sz:text-muted">{t('meeting.preparing')}</span>
          )}
        </div>
      );
  } else if (answer.error && !answer.text) {
    body = (
      <div className="sz:text-ink">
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
            <del key={i} className="sz:text-muted sz:mr-[3px]">
              {part.text}
            </del>
          ) : (
            <ins key={i} className="sz:no-underline sz:bg-picked sz:text-on-picked">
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

  // ask: the question. reply: what to say, which drafts it again.
  const questionForm = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        ask(question);
      }}
      className="sz:mx-[8px] sz:mt-[4px] sz:mb-[8px] sz:shrink-0 sz:flex sz:items-center sz:gap-[6px] sz:border sz:border-solid sz:border-edge sz:rounded-[15px] sz:py-[2px] sz:pr-[2px] sz:pl-[10px]"
    >
      <input
        // A reply is drafted without being asked, and the caret stays in the page's field.
        autoFocus={!replying}
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        placeholder={t(
          replying ? 'selectionToolbar.replyPlaceholder' : 'selectionToolbar.askPlaceholder'
        )}
        className="sz:flex-1 sz:min-w-0 sz:border-0 sz:outline-none sz:bg-transparent sz:font-sans sz:text-[13px] sz:text-ink"
      />
      <button
        type="submit"
        aria-label={t('selectionToolbar.send')}
        disabled={!question.trim()}
        className="sz-send sz:w-[24px] sz:h-[24px]"
      >
        <Icon name="up" size={16} />
      </button>
    </form>
  );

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
        ...position,
      }}
      className="sz-float sz:flex sz:flex-col sz:p-0 sz:rounded-[12px] sz:box-border sz:font-sans sz:text-[14px] sz:leading-[1.5]"
    >
      <div className="sz:flex sz:items-center sz:gap-[6px] sz:py-[3px] sz:pr-[3px] sz:pl-[8px] sz:border-0 sz:border-b sz:border-solid sz:border-line sz:shrink-0">
        <div className="sz:flex-1 sz:min-w-0 sz:flex sz:items-center sz:gap-[6px] sz:text-[13px] sz:text-muted">
          <div className="sz:w-[35px] sz:h-[24px] sz:flex sz:items-center sz:justify-center sz:shrink-0">
            <CharacterPickToggle index={characterIndex} scale={1} />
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
                className="sz:appearance-none sz:bg-transparent sz:border-0 sz:p-0 sz:min-w-0 sz:max-w-[140px] sz:font-sans sz:text-[12px] sz:font-medium sz:text-ink sz:outline-none sz:cursor-pointer"
              >
                {languageOptions(t).map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <Icon name="down" size={12} width={2.25} />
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
            <span className="sz:text-[12px] sz:font-medium sz:text-muted">
              {t('selectionToolbar.fixCount', { count: fixes })}
            </span>
          )}
        </div>
        <IconButton label={t('selectionToolbar.close')} onClick={onClose} tipBelow>
          <Icon name="close" size={18} />
        </IconButton>
      </div>

      <div
        data-selectable
        className="sz:px-[12px] sz:pt-[8px] sz:pb-[4px] sz:text-[14px] sz:leading-[20px] sz:text-ink sz:overflow-y-auto sz:min-h-0"
      >
        {spec.task === 'ask' && (
          <div className="sz:text-[13px] sz:text-muted sz:mb-[6px] sz:line-clamp-3 sz:break-words">
            “{text}”
          </div>
        )}
        {asked && !replying && (
          <div className="sz:font-bold sz:mb-[4px] sz:break-words">{asked}</div>
        )}
        {body}
        {answer?.sentence && (
          <div className="sz:text-[13px] sz:leading-[19px] sz:text-muted sz:mt-[4px] sz:break-words">
            {answer.sentence}
          </div>
        )}
        {notes.map((note) => (
          <div key={note} className="sz:text-[12px] sz:font-medium sz:text-muted sz:mt-[6px]">
            {note}
          </div>
        ))}
      </div>

      {replying && questionForm}

      {spec.task === 'ask' && !asked ? (
        <>
          <div className="sz:flex sz:gap-[5px] sz:flex-wrap sz:px-[8px] sz:pb-[8px]">
            {(['simple', 'evidence', 'example'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => ask(t(`selectionToolbar.suggest.${key}`))}
                className="sz-quiet sz:min-h-[26px] sz:py-[2px] sz:px-[8px] sz:font-sans sz:text-[12px] sz:font-medium"
              >
                {t(`selectionToolbar.suggest.${key}`)}
              </button>
            ))}
          </div>
          {questionForm}
        </>
      ) : (
        <div className="sz:flex sz:items-center sz:gap-[2px] sz:pt-[4px] sz:px-[8px] sz:pb-[8px] sz:shrink-0">
          {writing ? (
            <>
              <IconButton
                label={t('selectionToolbar.copy')}
                onClick={copy}
                disabled={!answer?.text}
              >
                <Icon name="copy" size={18} />
              </IconButton>
              <IconButton
                label={t('selectionToolbar.retry')}
                onClick={() => run()}
                disabled={streaming || (nothingToAnswer && !asked)}
              >
                <Icon name="again" size={18} />
              </IconButton>
              {replying ? (
                // A field in another site's frame can't be written in from here.
                <button
                  type="button"
                  disabled={!result}
                  onClick={() => (edit ? put('caret') : copy())}
                  className="sz-filled sz:ml-auto sz:mr-[4px] sz:font-sans"
                >
                  {t(edit ? 'selectionToolbar.insert' : 'selectionToolbar.copy')}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={!result || !edit || unchanged}
                    onClick={() => put('below')}
                    className="sz-quiet sz:ml-auto sz:mr-[8px] sz:font-sans"
                  >
                    {t('selectionToolbar.insertBelow')}
                  </button>
                  <button
                    type="button"
                    disabled={!result || !edit || unchanged}
                    onClick={() => put('replace')}
                    className="sz-filled sz:mr-[4px] sz:font-sans"
                  >
                    {t('selectionToolbar.replace')}
                  </button>
                </>
              )}
            </>
          ) : (
            <>
              <IconButton
                label={t('selectionToolbar.copy')}
                onClick={copy}
                disabled={!answer?.text}
              >
                <Icon name="copy" size={18} />
              </IconButton>
              <IconButton
                label={t('selectionToolbar.retry')}
                onClick={() => run()}
                disabled={streaming}
              >
                <Icon name="again" size={18} />
              </IconButton>
              <IconButton
                label={t('selectionToolbar.saveMemo')}
                onClick={saveMemo}
                disabled={!answer?.done || !answer.text}
              >
                <Icon name="memo" size={18} />
              </IconButton>
            </>
          )}
          {notice && (
            <span className="sz:text-[12px] sz:font-medium sz:text-muted sz:ml-[4px] sz:truncate">
              {notice}
            </span>
          )}
          {chromeTranslation && (
            <button
              type="button"
              role="checkbox"
              aria-checked={chromeTranslation.on}
              onClick={() => chromeTranslation.onChange(!chromeTranslation.on)}
              className="sz:ml-auto sz:min-w-0 sz:min-h-[26px] sz:py-0 sz:px-[6px] sz:border-0 sz:rounded-[4px] sz:flex sz:items-center sz:gap-[6px] sz:bg-transparent sz:hover:bg-under sz:font-sans sz:text-[12px] sz:leading-[14px] sz:text-left sz:text-ink sz:cursor-pointer"
            >
              <span className="sz-tick">
                <Icon name="tick" size={12} width={2.5} />
              </span>
              {t('selectionToolbar.altChrome')}
            </button>
          )}
          {!writing && (
            <span className={chromeTranslation ? '' : 'sz:ml-auto'}>
              <IconButton
                label={t('selectionToolbar.continueInChat')}
                onClick={() => answer && onContinue(request(), answer.text)}
                disabled={!answer?.done || !answer.text}
              >
                <RabbitIcon className="sz:w-[14px] sz:h-[14px] sz:block" />
              </IconButton>
            </span>
          )}
        </div>
      )}
    </div>
  );
};

export default Card;
