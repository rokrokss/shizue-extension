import { Group, KeptRow, SwitchRow } from '@/components/Parts/Rows';
import { defaultToggleYPosition, toggleYPositionAtom, useShowToggle, useToggleHiddenSiteList } from '@/hooks/layout';
import { useSetAtom } from 'jotai';
import { useTranslation } from 'react-i18next';

// The button at the edge of every page: whether it is there, where it starts, and the sites it was
// taken off.
export default function MenuButtonSettings() {
  const { t } = useTranslation();
  const [shown, setShown] = useShowToggle();
  const setPosition = useSetAtom(toggleYPositionAtom);
  const [hiddenSites, setHiddenSites] = useToggleHiddenSiteList();

  return (
    <>
      <Group>
        <SwitchRow label={t('selectionToolbar.enabled')} checked={shown} onChange={setShown} />
      </Group>
      <div className="sz-ends">
        <button type="button" className="sz-quiet" onClick={() => setPosition(defaultToggleYPosition)}>
          {t('layout.resetPosition')}
        </button>
      </div>
      {hiddenSites.length > 0 ? (
        <Group label={t('layout.hiddenSites')}>
          {hiddenSites.map((site) => (
            <KeptRow
              key={site}
              action={t('layout.restore')}
              onAction={() => setHiddenSites(hiddenSites.filter((kept) => kept !== site))}
            >
              {site}
            </KeptRow>
          ))}
        </Group>
      ) : null}
    </>
  );
}
