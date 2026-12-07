import MarkdownMessage from '@/components/Chat/MarkdownMessage';
import Beat from '@/components/Parts/Beat';
import Icon from '@/components/Parts/Icon';
import { thinkingSeconds } from '@/lib/reasoning';
import type { WebSearchStep } from '@/lib/webSources';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

const hostOf = (url: string) => (URL.canParse(url) ? new URL(url).host.replace(/^www\./, '') : url);

// The thinking cut where each web search came, with the search between the pieces.
const thoughtsAndSearches = (reasoning: string, searches: WebSearchStep[]) => {
  const parts: ({ text: string } | { step: WebSearchStep })[] = [];
  let from = 0;
  for (const step of [...searches].sort((a, b) => a.at - b.at)) {
    const at = Math.min(Math.max(step.at, from), reasoning.length);
    if (reasoning.slice(from, at).trim()) parts.push({ text: reasoning.slice(from, at) });
    parts.push({ step });
    from = at;
  }
  if (reasoning.slice(from).trim()) parts.push({ text: reasoning.slice(from) });
  return parts;
};

// An arrow to the right, turned down while what it opens is open.
export const Turn = ({ open }: { open: boolean }) => (
  <span
    aria-hidden
    className={`sz:flex sz:shrink-0 sz:transition-transform sz:duration-200 sz:motion-reduce:transition-none ${open ? 'sz:rotate-90' : ''}`}
  >
    <Icon name="next" size={12} width={2.25} />
  </span>
);

// What comes under a line: folded to nothing or open, sliding between the two.
export const Fold = ({ open, children }: { open: boolean; children: ReactNode }) => (
  <div
    className={`sz:grid sz:w-full sz:transition-[grid-template-rows,opacity] sz:duration-300 sz:ease-out sz:motion-reduce:transition-none ${
      open ? 'sz:grid-rows-[1fr] sz:opacity-100' : 'sz:grid-rows-[0fr] sz:opacity-0'
    }`}
  >
    <div className="sz:overflow-hidden">{children}</div>
  </div>
);

const linkProps = { target: '_blank', rel: 'noopener noreferrer' } as const;

// One web search among the thoughts: what it looked for, or the page it opened, with how many pages
// it found on the right. A click lists those pages, each opening in a new tab.
const SearchStep = ({ step }: { step: WebSearchStep }) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const sources = step.sources ?? [];
  const page = !step.query && step.url && /^https?:\/\//.test(step.url) ? step.url : undefined;
  const icon = (
    <span className="sz:grid sz:place-items-center sz:w-[14px] sz:shrink-0">
      {step.done ? <Icon name="globe" size={14} /> : <Beat />}
    </span>
  );
  const count =
    step.results !== undefined ? (
      <span className="sz:shrink-0">{t('chat.searchResults', { count: step.results })}</span>
    ) : null;
  const row = 'sz:flex sz:items-center sz:gap-[6px] sz:w-full sz:min-w-0';

  if (!sources.length) {
    return (
      <div className={`${row} sz:py-[2px]`}>
        {icon}
        {page ? (
          <a href={page} {...linkProps} title={page} className="sz:truncate sz:underline sz:underline-offset-2 sz:hover:text-ink">
            {hostOf(page)}
          </a>
        ) : (
          <span className="sz:truncate">{step.query ?? (step.url ? hostOf(step.url) : t('chat.webSearch'))}</span>
        )}
        {count ? <span className="sz:ml-auto sz:pl-[8px] sz:flex">{count}</span> : null}
      </div>
    );
  }
  return (
    <div className="sz:py-[2px]">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className={`${row} sz:text-left sz:cursor-pointer sz:hover:text-ink`}
      >
        {icon}
        <span className="sz:truncate">{step.query ?? t('chat.webSearch')}</span>
        <span className="sz:ml-auto sz:pl-[8px] sz:flex sz:items-center sz:gap-[4px] sz:shrink-0">
          {count}
          <Turn open={open} />
        </span>
      </button>
      {open ? (
        <div className="sz:flex sz:flex-col sz:pl-[20px] sz:pt-[2px]">
          {sources.map((source) => (
            <a
              key={source.url}
              href={source.url}
              {...linkProps}
              title={source.url}
              className={`${row} sz:py-px sz:hover:text-ink`}
            >
              <span className="sz:flex sz:shrink-0">
                <Icon name="link" size={12} />
              </span>
              <span className="sz:truncate">{source.title}</span>
              {source.title.replace(/^www\./, '') !== hostOf(source.url) ? (
                <span className="sz:ml-auto sz:pl-[8px] sz:shrink-0 sz:max-w-[40%] sz:truncate">
                  {hostOf(source.url)}
                </span>
              ) : null}
            </a>
          ))}
        </div>
      ) : null}
    </div>
  );
};

// What the model showed of its thinking and the web searches it ran, above its answer, in the
// order they came. Open while it works, saying what it searches for or the seconds it has thought;
// it folds into "Thought for 12s · Web searches: 2" once the answer starts. A click opens or closes
// it, also while it works, and that choice then stays.
const ThinkingBlock = ({
  reasoning,
  searches,
  thinkingMs,
  thinking,
}: {
  reasoning: string;
  searches: WebSearchStep[];
  thinkingMs?: number;
  // The model is still at work, thinking or searching: no answer yet.
  thinking: boolean;
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState<boolean | null>(null);
  const [startedAt] = useState(() => Date.now());
  const [now, setNow] = useState(() => Date.now());
  const body = useRef<HTMLDivElement>(null);
  // Whether the body keeps the newest line in view: until the user scrolls up from the bottom.
  const follow = useRef(true);
  // Whether lines are hidden above, which fades the top edge.
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    if (!thinking) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [thinking]);

  useEffect(() => {
    if (thinking && follow.current && body.current) body.current.scrollTop = body.current.scrollHeight;
  }, [reasoning, searches, thinking]);

  const onScroll = () => {
    const el = body.current;
    if (!el) return;
    follow.current = el.scrollHeight - el.scrollTop - el.clientHeight < 8;
    setScrolled(el.scrollTop > 0);
  };

  const expanded = open ?? thinking;
  const seconds = thinkingSeconds(thinking ? now - startedAt : thinkingMs ?? 0);
  const running = [...searches].reverse().find((step) => !step.done);
  const thought = reasoning.trim()
    ? thinkingMs !== undefined
      ? t('chat.thoughtFor', { seconds })
      : t('chat.thought')
    : null;
  const searched = searches.length > 0 ? t('chat.webSearchCount', { count: searches.length }) : null;
  const label = !thinking
    ? [thought, searched].filter(Boolean).join(' · ')
    : running?.query
    ? t('chat.searchingWebFor', { query: running.query })
    : running?.url
    ? t('chat.openingPage', { host: hostOf(running.url) })
    : running
    ? t('chat.searchingWeb')
    : t('chat.thinking', { seconds });

  return (
    <div className="sz-thinking sz:flex sz:flex-col sz:items-start sz:pb-[10px]">
      <button
        type="button"
        aria-expanded={expanded}
        onClick={() => setOpen(!expanded)}
        className={`sz-did sz:cursor-pointer sz:hover:text-ink ${thinking ? 'sz-did-live' : ''}`}
      >
        <span className="sz-thinking-label sz:truncate">{label}</span>
        <Turn open={expanded} />
      </button>
      <Fold open={expanded}>
        <div
          ref={body}
          onScroll={onScroll}
          className="sz-thinking-body sz-steps sz:mt-[4px] sz:max-h-[224px] sz:overflow-y-auto sz:text-[13px] sz:leading-[18px] sz:text-muted sz:[scrollbar-width:thin]"
          style={scrolled ? { maskImage: 'linear-gradient(to bottom, transparent, black 32px)' } : undefined}
        >
          {thoughtsAndSearches(reasoning, searches).map((part, i) =>
            'text' in part ? (
              <MarkdownMessage key={i} content={part.text} />
            ) : (
              <SearchStep key={part.step.id} step={part.step} />
            )
          )}
        </div>
      </Fold>
    </div>
  );
};

export default ThinkingBlock;
