import Icon from '@/components/Parts/Icon';
import Look from '@/components/Parts/Look';
import { isSelectionActionType } from '@/config/constants';
import { initialMessagesForAllThreadsAtom, switchThreadAtom } from '@/hooks/chat';
import { threadIdAtom } from '@/hooks/global';
import { getI8NLanguage, useLanguage } from '@/hooks/language';
import {
  deleteThread,
  searchThreads,
  shownText,
  ThreadSearchHit,
  ThreadWithInitialMessages,
} from '@/lib/indexDB';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import localizedFormat from 'dayjs/plugin/localizedFormat';
import { useAtomValue, useSetAtom } from 'jotai';
import { useState, useEffect, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

// Import common locales
import 'dayjs/locale/ar';
import 'dayjs/locale/de';
import 'dayjs/locale/en';
import 'dayjs/locale/es';
import 'dayjs/locale/fr';
import 'dayjs/locale/ja';
import 'dayjs/locale/ko';
import 'dayjs/locale/pt';
import 'dayjs/locale/ru';
import 'dayjs/locale/zh';

dayjs.extend(relativeTime);
dayjs.extend(localizedFormat);

// A line of the matching message from a little before the match, with the match marked.
const SearchSnippet = ({ hit, length }: { hit: ThreadSearchHit; length: number }) => {
  const start = Math.max(0, hit.index - 10);
  const line = (text: string) => text.replace(/\s+/g, ' ');
  return (
    <>
      {start > 0 ? '…' : ''}
      {line(hit.text.slice(start, hit.index))}
      <mark className="sz:bg-mint sz:text-button">{line(hit.text.slice(hit.index, hit.index + length))}</mark>
      {line(hit.text.slice(hit.index + length))}
    </>
  );
};

const ThreadListModal = ({ onClose }: { onClose: () => void }) => {
  const threadId = useAtomValue(threadIdAtom);
  const switchThread = useSetAtom(switchThreadAtom);
  const threadsWithMessages = useAtomValue(initialMessagesForAllThreadsAtom);
  const [query, setQuery] = useState('');
  // The threads matching the query, by id, once the search for it is done.
  const [hits, setHits] = useState<Map<string, ThreadSearchHit> | null>(null);
  const searched = query.trim();
  const shownThreads = hits
    ? threadsWithMessages?.filter((thread) => hits.has(thread.threadId))
    : threadsWithMessages;
  // Each chat's second line, made once per change of the chats rather than at every key typed.
  const previews = useMemo(
    () =>
      new Map(
        threadsWithMessages?.map((thread) => [
          thread.threadId,
          thread.secondMessage && shownText(thread.secondMessage),
        ])
      ),
    [threadsWithMessages]
  );

  const { t } = useTranslation();
  const { lang } = useLanguage();

  // Update dayjs locale when language changes
  useEffect(() => {
    const i18nLang = getI8NLanguage(lang);
    // Map i18n language codes to dayjs locale codes
    const dayjsLocale = i18nLang.replace('_', '-').toLowerCase();
    try {
      dayjs.locale(dayjsLocale);
    } catch (e) {
      // Fallback to primary language code if full locale not available
      const primaryLang = dayjsLocale.split('-')[0];
      try {
        dayjs.locale(primaryLang);
      } catch (e2) {
        dayjs.locale('en');
      }
    }
  }, [lang]);

  // Searches every message once typing pauses; a later query's result replaces an earlier one's.
  useEffect(() => {
    if (!searched) {
      setHits(null);
      return;
    }
    let current = true;
    const timer = setTimeout(async () => {
      const result = await searchThreads(searched);
      if (current) setHits(result);
    }, 150);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [searched, threadsWithMessages]);

  const handleDeleteThread = (id: string) => {
    if (id === threadId) {
      switchThread(undefined);
      deleteThread(id);
      onClose();
      return;
    }
    deleteThread(id);
  };

  const handleClickThread = (id: string) => {
    switchThread(id);
    onClose();
  };

  const getThreadTitle = (thread: ThreadWithInitialMessages) => {
    if (thread.firstMessage?.actionType === 'askForSummary') {
      const label = thread.firstMessage.summaryVideo
        ? t('overlayMenu.summarizeVideo')
        : thread.firstMessage.summaryPdf
          ? t('overlayMenu.summarizePdf')
          : t('overlayMenu.summarizePage');
      return label + ': ' + thread.firstMessage.summaryTitle;
    } else if (thread.firstMessage && isSelectionActionType(thread.firstMessage.actionType)) {
      return (
        t(`overlayMenu.${thread.firstMessage.actionType}`) + ': ' + thread.firstMessage.selectionText
      );
    } else if (thread.firstMessage?.translateMode) {
      return t('chat.activateTranslateMode');
    }
    return thread.firstMessage?.content;
  };

  return (
    <>
      <Look placeholder={t('chat.searchChats')} value={query} onChange={setQuery} />
      {shownThreads && shownThreads.length > 0 ? (
        <div className="sz-rows sz-read">
          {shownThreads.map((thread) => {
            const hit = hits?.get(thread.threadId);
            const isSelected = thread.threadId === threadId;
            const title = getThreadTitle(thread);
            return (
              // The bin lies over the row's end beside its button, under the time, while the pointer is
              // on the row; the open chat's stays.
              <div key={thread.threadId} className={`sz-thread sz:group sz:relative sz:p-0 ${isSelected ? 'sz-item-picked' : ''}`}>
                <button
                  type="button"
                  aria-current={isSelected}
                  onClick={() => handleClickThread(thread.threadId)}
                  className="sz-row-press"
                >
                  <span className="sz:flex sz:items-baseline sz:gap-[8px]">
                    <span className="sz:flex-1 sz:min-w-0 sz:truncate">{title}</span>
                    <span className={`sz:shrink-0 sz:text-[13px] ${isSelected ? '' : 'sz:text-muted'}`}>
                      {dayjs(thread.updatedAt).fromNow()}
                    </span>
                  </span>
                  <span className={`sz:block sz:truncate sz:min-h-[19px] sz:pr-[32px] sz:text-[13px] sz:leading-[19px] ${isSelected ? '' : 'sz:text-muted'}`}>
                    {hit ? (
                      <SearchSnippet hit={hit} length={searched.length} />
                    ) : (
                      previews.get(thread.threadId)
                    )}
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`${t('memo.delete')}: ${title}`}
                  title={t('memo.delete')}
                  onClick={() => handleDeleteThread(thread.threadId)}
                  className={`sz-mark sz:absolute sz:right-[8px] sz:bottom-[1px] sz:w-[32px] sz:h-[32px] ${isSelected ? '' : 'sz-late'}`}
                >
                  <Icon name="bin" size={18} />
                </button>
              </div>
            );
          })}
        </div>
      ) : shownThreads ? (
        <div className="sz:text-muted">{hits ? t('memo.noSearchResults') : t('chat.empty')}</div>
      ) : null}
    </>
  );
};

export default ThreadListModal;
