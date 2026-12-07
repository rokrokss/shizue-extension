import Icon from '@/components/Parts/Icon';
import { Group, KeptRow } from '@/components/Parts/Rows';
import { STORAGE_BRIDGE_LOG, STORAGE_BRIDGE_PAUSED_TABS } from '@/config/constants';
import type { BridgeLogEntry } from '@/services/background/nativeBridge';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

type StoppedTab = { id: number; title: string };

export const isBridgeBuild = () =>
  chrome.runtime.getManifest().permissions?.includes('nativeMessaging') ?? false;

// Only in the bridge build (`pnpm build:bridge`): which tabs an agent such as Claude Code or Codex
// reaches, the tabs whose pill the user stopped it in, with a way to let it back in, and what it
// did lately. The background (services/background/nativeBridge.ts) keeps the log in session
// storage and the stopped tabs in local storage, so the stopped ones stay stopped when the
// extension reloads; both go when the browser closes.
export default function BridgeSettings() {
  const { t } = useTranslation();
  const [log, setLog] = useState<BridgeLogEntry[]>([]);
  const [stopped, setStopped] = useState<StoppedTab[]>([]);

  useEffect(() => {
    const load = async () => {
      const stored = {
        ...(await chrome.storage.session.get(STORAGE_BRIDGE_LOG)),
        ...(await chrome.storage.local.get(STORAGE_BRIDGE_PAUSED_TABS)),
      };
      setLog(
        ((stored[STORAGE_BRIDGE_LOG] as BridgeLogEntry[] | undefined) ?? []).slice().reverse()
      );
      const ids = (stored[STORAGE_BRIDGE_PAUSED_TABS] as number[] | undefined) ?? [];
      const tabs = await Promise.all(ids.map((id) => chrome.tabs.get(id).catch(() => null)));
      setStopped(
        tabs.flatMap((tab) =>
          tab?.id !== undefined ? [{ id: tab.id, title: tab.title ?? tab.url ?? '' }] : []
        )
      );
    };
    void load();
    const onChanged = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (STORAGE_BRIDGE_LOG in changes || STORAGE_BRIDGE_PAUSED_TABS in changes) void load();
    };
    chrome.storage.session.onChanged.addListener(onChanged);
    chrome.storage.local.onChanged.addListener(onChanged);
    return () => {
      chrome.storage.session.onChanged.removeListener(onChanged);
      chrome.storage.local.onChanged.removeListener(onChanged);
    };
  }, []);

  const letBackIn = async (tabId: number) => {
    const stored = await chrome.storage.local.get(STORAGE_BRIDGE_PAUSED_TABS);
    const ids = (stored[STORAGE_BRIDGE_PAUSED_TABS] as number[] | undefined) ?? [];
    await chrome.storage.local.set({
      [STORAGE_BRIDGE_PAUSED_TABS]: ids.filter((id) => id !== tabId),
    });
  };

  const noteOf = (entry: BridgeLogEntry) =>
    entry.note === 'declined'
      ? t('agent.denied')
      : entry.note === 'paused'
        ? t('bridge.refusedStopped')
        : entry.note;

  return (
    <>
      <p className="sz-small">{t('bridge.description')}</p>
      {stopped.length > 0 && (
        <Group label={t('bridge.stopped')}>
          {stopped.map((tab) => (
            <KeptRow key={tab.id} action={t('bridge.resume')} onAction={() => void letBackIn(tab.id)}>
              <span className="sz:block sz:truncate">{tab.title}</span>
            </KeptRow>
          ))}
        </Group>
      )}
      {log.length > 0 ? (
        <>
          <Group label={t('bridge.log')}>
            {log.map((entry, index) => (
              <div key={`${entry.at} ${index}`} className="sz:items-start">
                <span className={`sz:flex sz:mt-[5px] ${entry.ok ? 'sz:text-action' : 'sz:text-muted'}`}>
                  <Icon name={entry.ok ? 'tick' : 'close'} size={16} />
                </span>
                <span className="sz:flex-1 sz:min-w-0 sz:py-[4px] sz:text-[13px] sz:leading-[18px]">
                  <span className="sz:flex sz:gap-[8px] sz:text-muted">
                    <span className="sz:shrink-0">{new Date(entry.at).toLocaleTimeString()}</span>
                    {entry.agent && <span className="sz:shrink-0">{entry.agent}</span>}
                    {entry.host && <span className="sz:truncate">{entry.host}</span>}
                  </span>
                  <span className="sz:block">
                    {entry.tool}
                    {entry.target ? ` · ${entry.target}` : ''}
                  </span>
                  {noteOf(entry) && <span className="sz:line-clamp-2 sz:text-muted">{noteOf(entry)}</span>}
                </span>
              </div>
            ))}
          </Group>
          <div className="sz-ends">
            <button
              type="button"
              className="sz-quiet"
              onClick={() => void chrome.storage.session.set({ [STORAGE_BRIDGE_LOG]: [] })}
            >
              {t('bridge.clearLog')}
            </button>
          </div>
        </>
      ) : (
        <section className="sz-group">
          <h2 className="sz-label">{t('bridge.log')}</h2>
          <p className="sz-small sz:mx-[16px]">{t('bridge.logEmpty')}</p>
        </section>
      )}
    </>
  );
}
