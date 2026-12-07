import Mark from '@/components/Parts/Mark';
import { preloadSettings } from '@/components/Setting/SettingsModal';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';

// The settings button at the end of a screen's head.
const TopMenu = ({ onSettingsClick }: { onSettingsClick: () => void }) => {
  const { t } = useTranslation();

  useEffect(() => {
    // Let the chat paint first, then prepare only this frequently used screen.
    let idle: number | undefined;
    const timer = window.setTimeout(() => {
      if ('requestIdleCallback' in window) idle = window.requestIdleCallback(preloadSettings);
      else preloadSettings();
    }, 250);
    return () => {
      window.clearTimeout(timer);
      if (idle !== undefined) window.cancelIdleCallback(idle);
    };
  }, []);

  return (
    <Mark
      label={t('settings.title')}
      icon="gear"
      placement="bottomRight"
      onClick={onSettingsClick}
      onPointerEnter={preloadSettings}
      onFocus={preloadSettings}
    />
  );
};

export default TopMenu;
