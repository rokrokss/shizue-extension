import { Group, KeptRow, SwitchRow } from '@/components/Parts/Rows';
import { useAutoMemory } from '@/hooks/autoMemory';
import { useTranslation } from 'react-i18next';

// Off until the user turns it on. While on, the background picks lasting facts about the user out
// of each chat they leave and sends them with every chat request; each one can be deleted here.
// Turning it off keeps the facts but stops both.
export default function AutoMemorySettings() {
  const { t } = useTranslation();
  const [memory, setMemory] = useAutoMemory();

  return (
    <>
      <p className="sz-small">{t('settings.autoMemoryDescription')}</p>
      <Group>
        <SwitchRow
          label={t('settings.autoMemoryEnable')}
          checked={memory.enabled}
          onChange={(enabled) => void setMemory({ ...memory, enabled })}
        />
      </Group>
      {memory.facts.length > 0 ? (
        <>
          <Group>
            {memory.facts.map(({ id, text }) => (
              <KeptRow
                key={id}
                action={t('settings.autoMemoryDelete')}
                onAction={() => void setMemory({ ...memory, facts: memory.facts.filter((fact) => fact.id !== id) })}
              >
                {text}
              </KeptRow>
            ))}
          </Group>
          <div className="sz-ends">
            <button type="button" className="sz-quiet" onClick={() => void setMemory({ ...memory, facts: [] })}>
              {t('settings.autoMemoryClear')}
            </button>
          </div>
        </>
      ) : memory.enabled ? (
        <p className="sz-small">{t('settings.autoMemoryEmpty')}</p>
      ) : null}
    </>
  );
}
