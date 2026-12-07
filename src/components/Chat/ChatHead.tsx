import StudyMenu from '@/components/Chat/StudyMenu';
import TopMenu from '@/components/Chat/TopRightMenu';
import Mark from '@/components/Parts/Mark';
import { backToPage, isPanelTab } from '@/lib/panelHost';
import { useTranslation } from 'react-i18next';

// Over the chat: past chats at one end, and studying, a new chat and the settings at the other.
const ChatHead = ({
  onHistory,
  onTranslateMode,
  onNewChat,
  onSettings,
}: {
  onHistory: () => void;
  onTranslateMode: () => void;
  onNewChat: () => void;
  onSettings: () => void;
}) => {
  const { t } = useTranslation();
  return (
    <div className="sz-chat-head sz-head sz:w-full">
      {/* A panel tab (browsers without a side panel) hides the page it works on, so it offers the way back. */}
      {isPanelTab() ? (
        <Mark label={t('chat.backToPage')} icon="back" placement="bottomLeft" onClick={() => void backToPage()} />
      ) : null}
      <Mark label={t('chat.history')} icon="history" placement="bottomLeft" onClick={onHistory} />
      <span className="sz:flex-1" />
      <StudyMenu onTranslateMode={onTranslateMode} />
      <Mark label={t('chat.newChat')} icon="edit" placement="bottom" onClick={onNewChat} />
      <TopMenu onSettingsClick={onSettings} />
    </div>
  );
};

export default ChatHead;
