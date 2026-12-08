import { Waiting } from '@/components/Parts/Beat';
import PanelPage from '@/components/Parts/PanelPage';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

type SettingsModule = typeof import('./SettingsModalContent');

let loadedContent: SettingsModule['default'] | undefined;
let loading: Promise<SettingsModule> | undefined;

function loadSettings() {
  return loading ??= import('./SettingsModalContent').then((module) => {
    loadedContent = module.default;
    return module;
  }).catch((error) => {
    loading = undefined;
    throw error;
  });
}

// Preparing the module does not mount it or start connection checks/polling.
export function preloadSettings() {
  void loadSettings().catch(() => { /* Opening settings can retry a failed preload. */ });
}

// atProvider: starts at the AI provider, unfolded.
export default function SettingsModal({ onClose, atProvider }: { onClose: () => void; atProvider?: boolean }) {
  const { t } = useTranslation();
  const [Content, setContent] = useState(() => loadedContent);
  const [error, setError] = useState<unknown>();
  useEffect(() => {
    if (Content) return;
    let active = true;
    loadSettings().then((module) => {
      if (active) setContent(() => module.default);
    }, (reason) => {
      if (active) setError(reason);
    });
    return () => { active = false; };
  }, [Content]);
  if (error) throw error;

  // Render as soon as the import resolves, including an early click before
  // preload. React.lazy would add a Suspense fallback delay to this code load.
  return Content ? (
    <Content onClose={onClose} atProvider={atProvider} />
  ) : (
    <PanelPage title={t('settings.title')} onBack={onClose}>
      <Waiting />
    </PanelPage>
  );
}
