import HeadMark from '@/components/Parts/HeadMark';
import Icon from '@/components/Parts/Icon';
import Menu from '@/components/Parts/Menu';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';

// The study button: translate mode in this chat, the memo, and the word list, each acting at once.
const StudyMenu = ({ onTranslateMode }: { onTranslateMode: () => void }) => {
  const { t } = useTranslation();
  const navigate = useNavigate();

  return (
    <Menu
      placement="bottomRight"
      className="sz-study-menu sz:min-w-[176px]"
      trigger={(open) => (
        <HeadMark label={t('chat.study')} icon="book" aria-haspopup="true" aria-expanded={open} />
      )}
    >
      {(close) => {
        const pick = (action: () => void) => () => {
          close();
          action();
        };
        return (
          <>
            <button type="button" className="sz-item" onClick={pick(onTranslateMode)}>
              <Icon name="translate" size={18} />
              {t('chat.translateMode')}
            </button>
            <button type="button" className="sz-item" onClick={pick(() => navigate('/shizue-memo'))}>
              <Icon name="memo" size={18} />
              {t('memo.memo')}
            </button>
            <button type="button" className="sz-item" onClick={pick(() => navigate('/shizue-words'))}>
              <Icon name="book" size={18} />
              {t('words.title')}
            </button>
          </>
        );
      }}
    </Menu>
  );
};

export default StudyMenu;
