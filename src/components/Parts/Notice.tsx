import Icon from '@/components/Parts/Icon';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

// Why something didn't work, said in words in a card, until it is closed.
const Notice = ({ children, onClose }: { children: ReactNode; onClose: () => void }) => {
  const { t } = useTranslation();
  return (
    <div role="alert" className="sz-card sz:flex sz:items-start sz:gap-[4px] sz:w-full sz:py-[4px] sz:pl-[16px] sz:pr-[4px] sz:text-[13px] sz:leading-[18px]">
      <div className="sz:flex-1 sz:min-w-0 sz:py-[9px]">{children}</div>
      <button type="button" aria-label={t('words.close')} className="sz-mark" onClick={onClose}>
        <Icon name="close" size={16} />
      </button>
    </div>
  );
};

export default Notice;
