import TopMenu from '@/components/Chat/TopRightMenu';
import Footer from '@/components/Footer';
import MemoListModalContent from '@/components/Memo/MemoListModalContent';
import Mark from '@/components/Parts/Mark';
import PanelPage from '@/components/Parts/PanelPage';
import SettingsModal from '@/components/Setting/SettingsModal';
import { switchThreadAtom } from '@/hooks/chat';
import { getI8NLanguage, useLanguage } from '@/hooks/language';
import { createMemo, listMemos, updateMemo, type Memo } from '@/lib/indexDB';
import { debugLog } from '@/logs';
import dayjs from 'dayjs';
import relativeTime from 'dayjs/plugin/relativeTime';
import { useSetAtom } from 'jotai';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

import localizedFormat from 'dayjs/plugin/localizedFormat';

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

const Memo = () => {
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMemoListOpen, setIsMemoListOpen] = useState(false);
  const [selectedMemo, setSelectedMemo] = useState<Memo | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [editingContent, setEditingContent] = useState('');
  const [saveTimeout, setSaveTimeout] = useState<NodeJS.Timeout | null>(null);
  const navigate = useNavigate();
  const { t } = useTranslation();
  const switchThread = useSetAtom(switchThreadAtom);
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

  // Cleanup timeout on unmount
  useEffect(() => {
    return () => {
      if (saveTimeout) {
        clearTimeout(saveTimeout);
      }
    };
  }, [saveTimeout]);

  // Load and select the most recent memo on mount
  useEffect(() => {
    const loadInitialMemo = async () => {
      try {
        const memos = await listMemos();
        if (memos.length > 0) {
          // Sort memos with pinned first, then by update time
          const sortedMemos = [...memos].sort((a, b) => {
            if (a.isPinned && !b.isPinned) return -1;
            if (!a.isPinned && b.isPinned) return 1;
            return b.updatedAt - a.updatedAt;
          });

          // Select the first memo (either pinned or most recent)
          const firstMemo = sortedMemos[0];
          handleSelectMemo(firstMemo);
        }
      } catch (error) {
        debugLog('Memo: Failed to load initial memo:', error);
      }
    };

    loadInitialMemo();
  }, []);

  const handleNavigateToChat = async () => {
    debugLog('Memo: Navigate to chat triggered');
    switchThread(undefined);
    setTimeout(() => {
      navigate('/');
    }, 100);
  };

  const handleTopMenuSettingsClick = () => {
    setIsSettingsOpen(true);
  };

  const closeSettings = () => {
    setIsSettingsOpen(false);
  };

  const handleOpenMemoList = () => {
    setIsMemoListOpen(true);
  };

  const handleCloseMemoList = () => {
    setIsMemoListOpen(false);
  };

  const handleCreateMemo = async () => {
    try {
      const newMemoId = await createMemo(t('memo.defaultTitle'));
      const newMemo: Memo = {
        id: newMemoId,
        title: t('memo.defaultTitle'),
        content: '',
        isPinned: false,
        createdAt: Date.now(),
        updatedAt: Date.now(),
      };

      setSelectedMemo(newMemo);
      setEditingTitle(newMemo.title);
      setEditingContent(newMemo.content);
    } catch (error) {
      debugLog('Memo: Failed to create memo:', error);
    }
  };

  const handleSelectMemo = (memo: Memo) => {
    setSelectedMemo(memo);
    setEditingTitle(memo.title);
    setEditingContent(memo.content);
  };

  const handleAutoSave = async (title: string, content: string) => {
    if (!selectedMemo) return;

    // Clear existing timeout
    if (saveTimeout) {
      clearTimeout(saveTimeout);
    }

    // Set new timeout for auto-save
    const timeout = setTimeout(async () => {
      try {
        await updateMemo(selectedMemo.id, {
          title: title || t('memo.defaultTitle'),
          content: content,
        });
        setSelectedMemo({
          ...selectedMemo,
          title: title || t('memo.defaultTitle'),
          content: content,
          updatedAt: Date.now(),
        });
      } catch (error) {
        debugLog('Memo: Failed to save memo:', error);
      }
    }, 500); // Auto-save after 500ms of no typing

    setSaveTimeout(timeout);
  };

  const handleTitleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newTitle = e.target.value;
    setEditingTitle(newTitle);
    handleAutoSave(newTitle, editingContent);
  };

  const handleContentChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newContent = e.target.value;
    setEditingContent(newContent);
    handleAutoSave(editingTitle, newContent);
  };

  const handleDeleteMemo = async (memoId: string) => {
    if (selectedMemo?.id === memoId) {
      // Load remaining memos and select the first one
      try {
        const memos = await listMemos();
        const remainingMemos = memos.filter((m) => m.id !== memoId);

        if (remainingMemos.length > 0) {
          // Sort memos with pinned first, then by update time
          const sortedMemos = [...remainingMemos].sort((a, b) => {
            if (a.isPinned && !b.isPinned) return -1;
            if (!a.isPinned && b.isPinned) return 1;
            return b.updatedAt - a.updatedAt;
          });

          // Select the first memo
          const firstMemo = sortedMemos[0];
          handleSelectMemo(firstMemo);
        } else {
          // No memos left, clear the selection
          setSelectedMemo(null);
          setEditingTitle('');
          setEditingContent('');
        }
      } catch (error) {
        debugLog('Memo: Failed to load memos after deletion:', error);
        setSelectedMemo(null);
        setEditingTitle('');
        setEditingContent('');
      }
    }
  };

  return (
    <div className="sz-sidepanel sz-paper sz:flex sz:flex-col sz:h-screen">
      <div className="sz-head sz-head-lined">
        <Mark label={t('home.title')} icon="home" placement="bottomLeft" onClick={handleNavigateToChat} />
        <Mark label={t('memo.memoList')} icon="list" placement="bottom" onClick={handleOpenMemoList} />
        <span className="sz:flex-1" />
        <Mark label={t('memo.newMemo')} icon="plus" placement="bottom" onClick={handleCreateMemo} />
        <TopMenu onSettingsClick={handleTopMenuSettingsClick} />
      </div>
      <div className="sz:flex-1 sz:min-h-0 sz:flex sz:flex-col sz:gap-[12px] sz:w-full sz:max-w-[640px] sz:mx-auto sz:p-[16px] sz:pb-0">
        {selectedMemo ? (
          <>
            <input
              value={editingTitle}
              onChange={handleTitleChange}
              aria-label={t('memo.memoTitlePlaceholder')}
              placeholder={t('memo.memoTitlePlaceholder')}
              className="sz-write sz-title sz:w-full sz:outline-none"
            />
            <textarea
              value={editingContent}
              onChange={handleContentChange}
              aria-label={t('memo.memoContentPlaceholder')}
              placeholder={t('memo.memoContentPlaceholder')}
              className="sz-write sz:flex-1 sz:min-h-0 sz:w-full sz:resize-none sz:outline-none sz:[scrollbar-width:thin]"
            />
            <div className="sz-small">{dayjs(selectedMemo.updatedAt).format('LLL')}</div>
          </>
        ) : (
          <>
            <p>{t('memo.selectMemoOr')}</p>
            <button type="button" className="sz-filled sz-wide" onClick={handleCreateMemo}>
              {t('memo.createNewMemo')}
            </button>
          </>
        )}
      </div>
      <div className="sz:py-[8px]">
        <Footer />
      </div>
      {isSettingsOpen && <SettingsModal onClose={closeSettings} />}
      {isMemoListOpen && (
        <PanelPage
          title={t('memo.memoList')}
          onBack={handleCloseMemoList}
          end={
            <button
              type="button"
              className="sz-quiet sz:mr-[8px]"
              onClick={() => {
                handleCreateMemo();
                handleCloseMemoList();
              }}
            >
              {t('memo.newMemo')}
            </button>
          }
        >
          <MemoListModalContent
            onClose={handleCloseMemoList}
            onSelectMemo={handleSelectMemo}
            onDeleteMemo={handleDeleteMemo}
            selectedMemoId={selectedMemo?.id}
          />
        </PanelPage>
      )}
    </div>
  );
};

export default Memo;
