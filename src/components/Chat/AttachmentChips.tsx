import Beat from '@/components/Parts/Beat';
import Hint from '@/components/Parts/Hint';
import Icon, { type IconName } from '@/components/Parts/Icon';
import type { ReasoningEffort } from '@/lib/reasoning';
import type { PageReadError, PageText } from '@/lib/tabText';
import { formatVideoTime, videoKey } from '@/lib/videoTranscript';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

// A tab, read when the message is sent; a PDF or text file, read when it was picked; or long
// pasted text.
export interface AttachedItem {
  key: string;
  tabId?: number;
  page?: PageText;
  title: string;
  url: string;
  // The tab's own icon.
  favicon?: string;
  pdf?: boolean;
  file?: boolean;
  pasted?: boolean;
  // The whole of a conversation the Shizue app wrote down (lib/brain.ts), read when it was picked.
  conversation?: boolean;
  // A YouTube or Netflix video tab. Its captions are read when it is attached: `page` holds them,
  // read from `videoId` (a videoKey), and `captions` says whether there were any once the reading
  // is done.
  video?: boolean;
  captions?: boolean;
  videoId?: string | null;
  // A picked file, a video's captions or a conversation, still being read.
  loading?: boolean;
  // Why the tab or file couldn't be read.
  error?: PageReadError;
}

// Shown once a chat fills this much of the model's context.
const CONTEXT_USAGE_SHOWN = 0.5;
// From here older turns are folded into a summary (lib/chatCompaction.ts).
const CONTEXT_USAGE_FULL = 0.7;

// A small ring filled to `value` (0–1), in the text's color.
const UsageRing = ({ value }: { value: number }) => {
  const r = 5;
  const length = 2 * Math.PI * r;
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden className="sz:-rotate-90 sz:shrink-0">
      <circle cx="7" cy="7" r={r} fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="2" />
      <circle
        cx="7"
        cy="7"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeDasharray={`${length * Math.min(1, value)} ${length}`}
        className="sz:transition-[stroke-dasharray] sz:duration-500 sz:motion-reduce:transition-none"
      />
    </svg>
  );
};

// One thing the next question goes with, and the × that takes it off.
const Chip = ({
  icon,
  favicon,
  loading = false,
  title,
  onOff,
  children,
}: {
  icon: IconName;
  favicon?: string;
  loading?: boolean;
  title?: string;
  onOff?: () => void;
  children: ReactNode;
}) => {
  const { t } = useTranslation();
  return (
    <span className="sz-clip" title={title}>
      {loading ? (
        <Beat />
      ) : favicon ? (
        <img src={favicon} alt="" className="sz:w-[16px] sz:h-[16px] sz:shrink-0" />
      ) : (
        <Icon name={icon} size={16} />
      )}
      {children}
      {onOff ? (
        <button type="button" aria-label={t('words.close')} onClick={onOff}>
          <Icon name="close" size={14} />
        </button>
      ) : null}
    </span>
  );
};

// At the top of the field: the browser agent while it is on, a thinking effort other than the default, how
// full a long chat has made the model's context, the tabs, files and pasted text attached to the
// next message, and the current tab offered as a dashed chip until it is attached.
const AttachmentChips = ({
  attached,
  suggestion,
  browserAgent,
  autoApprove,
  onBrowserAgentOff,
  findTabs,
  onFindTabsOff,
  searchPast,
  onSearchPastOff,
  brain,
  onBrainOff,
  looking,
  reasoningEffort,
  onReasoningEffortReset,
  videoMoment,
  onVideoMoment,
  contextUsage,
  onAttach,
  onRemove,
}: {
  attached: AttachedItem[];
  suggestion?: chrome.tabs.Tab;
  browserAgent: boolean;
  // The browser agent doesn't ask before it sends, deletes or pays: the chip warns of it.
  autoApprove: boolean;
  onBrowserAgentOff: () => void;
  // Find in open tabs and Search past chats and history, while on, with a beating square while they
  // look for the question going out.
  findTabs: boolean;
  onFindTabsOff: () => void;
  searchPast: boolean;
  onSearchPastOff: () => void;
  // Search my Shizue brain, the same way.
  brain: boolean;
  onBrainOff: () => void;
  looking: 'tabs' | 'links' | 'past' | null;
  // Shown when it isn't 'medium' and the model takes one.
  reasoningEffort?: ReasoningEffort;
  onReasoningEffortReset: () => void;
  // The chat's video: asking about the moment it is at, while `on`, and where it is now.
  videoMoment?: { on: boolean; seconds: number | null };
  onVideoMoment: (on: boolean) => void;
  // How full the model's context was for the latest answer (0–1), if known.
  contextUsage?: number | null;
  onAttach: (tab: chrome.tabs.Tab) => void;
  onRemove: (key: string) => void;
}) => {
  const { t } = useTranslation();

  const effortChip = reasoningEffort && reasoningEffort !== 'medium';
  const usage = contextUsage != null && contextUsage >= CONTEXT_USAGE_SHOWN ? contextUsage : null;
  if (
    attached.length === 0 &&
    !suggestion &&
    !browserAgent &&
    !findTabs &&
    looking !== 'links' &&
    !searchPast &&
    !brain &&
    !effortChip &&
    !videoMoment &&
    usage === null
  )
    return null;
  const percent = usage === null ? 0 : Math.round(usage * 100);
  const attachLabel = t(videoKey(suggestion?.url) ? 'chat.attachVideo' : 'chat.attachPage');

  return (
    <div className="sz-chips sz:flex sz:flex-wrap sz:shrink-0 sz:gap-[6px] sz:pt-[6px] sz:px-[8px]">
      {browserAgent ? (
        <Hint title={autoApprove ? t('chat.autoApproveHint') : t('chat.browserAgentHint')}>
          <span className="sz:inline-flex sz:min-w-0 sz:max-w-full">
            <Chip icon={autoApprove ? 'bolt' : 'press'} onOff={onBrowserAgentOff}>
              <span className="sz-clip-cut">
                {autoApprove ? t('chat.browserAgentAutoApprove') : t('chat.browserAgent')}
              </span>
            </Chip>
          </span>
        </Hint>
      ) : null}
      {findTabs ? (
        <Chip icon="tab" loading={looking === 'tabs'} onOff={looking === 'tabs' ? undefined : onFindTabsOff}>
          <span className="sz-clip-cut">{looking === 'tabs' ? t('chat.findingInTabs') : t('chat.findInTabs')}</span>
        </Chip>
      ) : null}
      {looking === 'links' ? (
        <Chip icon="link" loading>
          <span className="sz-clip-cut">{t('chat.readingLinks')}</span>
        </Chip>
      ) : null}
      {searchPast ? (
        <Chip icon="history" loading={looking === 'past'} onOff={looking === 'past' ? undefined : onSearchPastOff}>
          <span className="sz-clip-cut">{looking === 'past' ? t('chat.searchingPast') : t('chat.searchPast')}</span>
        </Chip>
      ) : null}
      {brain ? (
        <Chip icon="shizue" onOff={onBrainOff}>
          <span className="sz-clip-cut">{t('chat.searchBrain')}</span>
        </Chip>
      ) : null}
      {effortChip ? (
        <Chip icon="bulb" onOff={onReasoningEffortReset}>
          <span className="sz-clip-cut">
            {t('chat.reasoningEffortChip', { level: t(`chat.reasoningEffort_${reasoningEffort}`) })}
          </span>
        </Chip>
      ) : null}
      {videoMoment?.on ? (
        <Chip icon="clock" onOff={() => onVideoMoment(false)}>
          <span className="sz-clip-cut sz:tabular-nums">
            {t('chat.videoMoment')}
            {videoMoment.seconds !== null ? ` · ${formatVideoTime(videoMoment.seconds)}` : ''}
          </span>
        </Chip>
      ) : videoMoment ? (
        <Hint title={t('chat.videoMomentHint')}>
          <button type="button" className="sz-clip sz-clip-offer" onClick={() => onVideoMoment(true)}>
            <Icon name="clock" size={16} />
            <span className="sz-clip-cut">{t('chat.videoMoment')}</span>
          </button>
        </Hint>
      ) : null}
      {usage !== null ? (
        <Hint title={t('chat.contextUsageHint', { percent })}>
          <span className={`sz-clip sz:cursor-default ${usage >= CONTEXT_USAGE_FULL ? 'sz:font-semibold' : ''}`}>
            <UsageRing value={usage} />
            <span className="sz-clip-cut sz:tabular-nums">{t('chat.contextUsage', { percent })}</span>
          </span>
        </Hint>
      ) : null}
      {attached.map((item) => {
        const note = [
          (item.pasted || item.conversation) && item.page ? t('chat.pastedChars', { count: item.page.text.length.toLocaleString() }) : '',
          // Not known for a video the tab went to after it was attached, until it is sent.
          item.video && item.captions !== undefined && !item.loading && !item.error
            ? t(item.captions ? 'chat.withCaptions' : 'chat.withoutCaptions')
            : '',
          item.error
            ? t(
                item.error === 'empty'
                  ? 'chat.attachmentEmpty'
                  : item.error === 'hwp'
                    ? 'chat.attachmentOldHwp'
                    : 'chat.attachmentUnreadable'
              )
            : '',
        ].filter(Boolean);
        return (
          <Chip
            key={item.key}
            icon={
              item.video
                ? 'play'
                : item.pdf || item.file
                  ? 'file'
                  : item.pasted
                    ? 'memo'
                    : item.conversation
                      ? 'shizue'
                      : 'tab'
            }
            favicon={item.favicon}
            loading={item.loading}
            title={item.url || item.title}
            onOff={() => onRemove(item.key)}
          >
            <span className="sz-clip-cut sz:max-w-[160px]">{item.title || item.url}</span>
            {note.length ? <span className="sz-clip-cut sz:shrink-[0.2] sz:text-muted">· {note.join(' · ')}</span> : null}
          </Chip>
        );
      })}
      {suggestion ? (
        <Hint title={attachLabel}>
          <button
            type="button"
            className="sz-clip sz-clip-offer"
            aria-label={`${attachLabel}: ${suggestion.title || suggestion.url}`}
            onClick={() => onAttach(suggestion)}
          >
            <Icon name="plus" size={14} />
            <span className="sz-clip-cut sz:max-w-[200px]">{suggestion.title || suggestion.url}</span>
          </button>
        </Hint>
      ) : null}
    </div>
  );
};

export default AttachmentChips;
