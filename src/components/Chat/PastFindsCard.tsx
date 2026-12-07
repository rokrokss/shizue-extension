import Icon from '@/components/Parts/Icon';
import type { PastFinds } from '@/lib/chatLookup';
import { useTranslation } from 'react-i18next';

const hostOf = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
};

// Over the field, each time Search past chats and history found something for a question:
// what it found, which goes to the model with the question only if the user says so.
const PastFindsCard = ({
  finds,
  onSend,
  onSkip,
  onCancel,
}: {
  finds: PastFinds;
  onSend: () => void;
  // The question goes without them.
  onSkip: () => void;
  // Back to the chat box, with the question still in it.
  onCancel: () => void;
}) => {
  const { t, i18n } = useTranslation();
  const pages = finds.pages.length;
  const chats = finds.chats.length;
  const found = pages + chats > 0;
  const date = (time: number) =>
    new Date(time).toLocaleDateString(i18n.language.replace('_', '-'), {
      month: 'short',
      day: 'numeric',
    });

  return (
    <div role="dialog" aria-label={t('chat.searchPast')} className="sz-card sz-card-in sz:text-[13px] sz:leading-[18px]">
      <div className="sz:flex sz:items-start sz:gap-[8px]">
        <div className="sz:flex-1 sz:text-[15px] sz:leading-[22px]">
          {pages && chats
            ? t('chat.pastFindsFound', { pages, chats })
            : pages
              ? t('chat.pastFindsPagesOnly', { pages })
              : chats
                ? t('chat.pastFindsChatsOnly', { chats })
                : t('chat.pastFindsNone')}
        </div>
        <button
          type="button"
          aria-label={t('chat.pastFindsCancel')}
          title={t('chat.pastFindsCancel')}
          onClick={onCancel}
          className="sz-mark sz:-mt-[7px] sz:-mr-[10px] sz:text-muted"
        >
          <Icon name="close" size={18} />
        </button>
      </div>
      {found ? (
        <ul className="sz:max-h-[200px] sz:overflow-y-auto sz:flex sz:flex-col sz:gap-[8px] sz:[scrollbar-width:thin]">
          {finds.pages.map((page) => (
            <li key={page.url} className="sz:flex sz:items-start sz:gap-[8px] sz:min-w-0">
              <span className="sz:flex sz:pt-[1px] sz:text-muted">
                <Icon name="globe" size={16} />
              </span>
              <span className="sz:min-w-0">
                <span className="sz:block sz:truncate" title={page.url}>
                  {page.title || page.url}
                </span>
                <span className="sz:block sz:truncate sz:text-[12px] sz:leading-[16px] sz:text-muted">
                  {hostOf(page.url)} · {date(page.lastVisitTime)}
                </span>
              </span>
            </li>
          ))}
          {finds.chats.map((chat) => (
            <li key={chat.threadId} className="sz:flex sz:items-start sz:gap-[8px] sz:min-w-0">
              <span className="sz:flex sz:pt-[1px] sz:text-muted">
                <Icon name="chat" size={16} />
              </span>
              <span className="sz:min-w-0">
                <span className="sz:block sz:truncate" title={chat.snippet}>
                  {chat.title}
                </span>
                <span className="sz:block sz:text-[12px] sz:leading-[16px] sz:text-muted">{date(chat.at)}</span>
              </span>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="sz-ends">
        {found ? (
          <>
            <button type="button" className="sz-quiet" onClick={onSkip}>
              {t('chat.pastFindsSkip')}
            </button>
            <button type="button" className="sz-filled" onClick={onSend}>
              {t('chat.pastFindsSend')}
            </button>
          </>
        ) : (
          <button type="button" className="sz-filled" onClick={onSkip}>
            {t('chat.pastFindsAskAnyway')}
          </button>
        )}
      </div>
    </div>
  );
};

export default PastFindsCard;
