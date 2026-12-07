import Icon from '@/components/Parts/Icon';
import Look from '@/components/Parts/Look';
import PanelPage from '@/components/Parts/PanelPage';
import { getI8NLanguage, useLanguage } from '@/hooks/language';
import {
  deleteMemo,
  listMemos,
  toggleMemoPinned,
  type Memo
} from '@/lib/indexDB';
import { debugLog } from '@/logs';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { useEffect, useMemo, useState } from 'react';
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

interface MemoListModalContentProps {
  onClose: () => void;
  onSelectMemo: (memo: Memo) => void;
  onCreateMemo: () => void;
  onDeleteMemo?: (memoId: string) => void;
  selectedMemoId?: string;
}

const MemoListModalContent = ({ 
  onClose, 
  onSelectMemo, 
  onCreateMemo,
  onDeleteMemo,
  selectedMemoId 
}: MemoListModalContentProps) => {
  const [memos, setMemos] = useState<Memo[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  // Starts true so the empty message doesn't show before the first load.
  const [isLoading, setIsLoading] = useState(true);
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

  useEffect(() => {
    loadMemos();
  }, []);

  const loadMemos = async () => {
    setIsLoading(true);
    try {
      const loadedMemos = await listMemos();
      setMemos(loadedMemos);
    } catch (error) {
      debugLog('Memo: Failed to load memos:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDeleteMemo = async (id: string) => {
    try {
      await deleteMemo(id);
      await loadMemos();
      // Call parent's delete handler if provided
      if (onDeleteMemo) {
        onDeleteMemo(id);
      }
    } catch (error) {
      debugLog('Memo: Failed to delete memo:', error);
    }
  };

  const handleTogglePin = async (id: string) => {
    try {
      await toggleMemoPinned(id);
      await loadMemos();
    } catch (error) {
      debugLog('Memo: Failed to toggle pin:', error);
    }
  };

  const handleSelectMemo = (memo: Memo) => {
    onSelectMemo(memo);
    onClose();
  };

  const filteredMemos = useMemo(() => {
    if (!searchTerm) return memos;
    
    const lowerSearchTerm = searchTerm.toLowerCase();
    return memos.filter(memo => 
      memo.title.toLowerCase().includes(lowerSearchTerm) ||
      memo.content.toLowerCase().includes(lowerSearchTerm)
    );
  }, [memos, searchTerm]);

  const sortedMemos = useMemo(() => {
    return [...filteredMemos].sort((a, b) => {
      if (a.isPinned && !b.isPinned) return -1;
      if (!a.isPinned && b.isPinned) return 1;
      return b.updatedAt - a.updatedAt;
    });
  }, [filteredMemos]);

  return (
    <PanelPage
      title={t('memo.memoList')}
      onBack={onClose}
      end={
        <button
          type="button"
          className="sz-quiet sz:mr-[8px]"
          onClick={() => {
            onCreateMemo();
            onClose();
          }}
        >
          {t('memo.newMemo')}
        </button>
      }
    >
      <Look placeholder={t('memo.searchMemo')} value={searchTerm} onChange={setSearchTerm} />
      {/* A reload (e.g. after a delete) keeps the current list until the new one replaces it. */}
      {sortedMemos.length > 0 ? (
        <div className="sz-card sz-rows">
          {sortedMemos.map((memo) => {
            const isSelected = memo.id === selectedMemoId;
            const muted = isSelected ? '' : 'sz:text-muted';
            const shown = 'sz:opacity-0 sz:group-hover:opacity-100 sz:focus-visible:opacity-100';
            const mark = 'sz-mark sz:w-[32px] sz:h-[32px]';
            return (
              // The bin and the pin lie over the row's end, under the time, while the pointer is on the
              // row; a pinned memo's pin stays.
              <div key={memo.id} className={`sz:group sz:relative sz:p-0 ${isSelected ? 'sz-item-picked' : ''}`}>
                <button
                  type="button"
                  aria-current={isSelected}
                  onClick={() => handleSelectMemo(memo)}
                  className="sz-row-press"
                >
                  <span className="sz:flex sz:items-baseline sz:gap-[8px]">
                    <span className="sz:flex-1 sz:min-w-0 sz:truncate">{memo.title}</span>
                    <span className={`sz:shrink-0 sz:text-[13px] ${muted}`}>{dayjs(memo.updatedAt).fromNow()}</span>
                  </span>
                  <span className={`sz:block sz:truncate sz:pr-[64px] sz:text-[13px] sz:leading-[18px] ${muted}`}>
                    {memo.content || t('memo.noContent')}
                  </span>
                </button>
                <span className="sz:absolute sz:right-[8px] sz:bottom-[1px] sz:flex">
                  <button
                    type="button"
                    aria-label={`${t('memo.delete')}: ${memo.title}`}
                    title={t('memo.delete')}
                    onClick={() => handleDeleteMemo(memo.id)}
                    className={`${mark} ${isSelected ? '' : shown}`}
                  >
                    <Icon name="bin" size={18} />
                  </button>
                  <button
                    type="button"
                    aria-label={`${t(memo.isPinned ? 'memo.unpin' : 'memo.pin')}: ${memo.title}`}
                    title={t(memo.isPinned ? 'memo.unpin' : 'memo.pin')}
                    onClick={() => handleTogglePin(memo.id)}
                    className={`${mark} ${memo.isPinned ? 'sz:text-action' : isSelected ? '' : shown}`}
                  >
                    <Icon name="pin" size={18} />
                  </button>
                </span>
              </div>
            );
          })}
        </div>
      ) : isLoading ? null : (
        <div className="sz:text-muted">{searchTerm ? t('memo.noSearchResults') : t('memo.noMemos')}</div>
      )}
    </PanelPage>
  );
};

export default MemoListModalContent;