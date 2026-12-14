import { Group, Row } from '@/components/Parts/Rows';
import { brainSettings, useBrainConnected } from '@/hooks/brain';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

// The Shizue app's brain (lib/brain.ts): connecting opens the app's connect page in a tab, where the
// user allows this browser in the app; once connected, the chat's tools offer Search my Shizue brain.
// Disconnecting ends the connection on the app's server too.
export default function BrainSettings() {
  const { t } = useTranslation();
  const connected = useBrainConnected();
  // The connect page is open and the app has not allowed it yet.
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    if (connected) setWaiting(false);
  }, [connected]);

  return (
    <>
      <p className="sz-small">{t('settings.brainDescription')}</p>
      {connected ? (
        <Group>
          <Row label={t('settings.brainConnected')}>
            <button
              type="button"
              className="sz-quiet"
              onClick={() => void brainSettings('disconnect')}
            >
              {t('settings.brainDisconnect')}
            </button>
          </Row>
        </Group>
      ) : (
        <div className="sz-ends">
          <button
            type="button"
            className="sz-filled sz-wide"
            onClick={() => {
              setWaiting(true);
              void brainSettings('connect');
            }}
          >
            {t('settings.brainConnect')}
          </button>
        </div>
      )}
      {waiting && !connected ? <p className="sz-small">{t('settings.brainWaiting')}</p> : null}
    </>
  );
}
