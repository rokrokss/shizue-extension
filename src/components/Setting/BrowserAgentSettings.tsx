import { Group, KeptRow } from '@/components/Parts/Rows';
import { useAgentAllowedSites, useAgentSiteTips } from '@/hooks/browserAgent';
import { useTranslation } from 'react-i18next';

// What the browser agent keeps between runs: the sites the user allowed for good on its cards, and
// the tips the user kept for a site after a run. Each can be removed here, or all at once. Both fill
// from the run's cards and not from here, so the settings list this screen only once one has.
export const useBrowserAgentKept = () => {
  const [sites] = useAgentAllowedSites();
  const [tips] = useAgentSiteTips();
  return sites.length > 0 || Object.values(tips).some((texts) => texts.length > 0);
};

export default function BrowserAgentSettings() {
  const { t } = useTranslation();
  const [sites, setSites] = useAgentAllowedSites();
  const [tips, setTips] = useAgentSiteTips();
  const tipRows = Object.entries(tips).flatMap(([site, texts]) => texts.map((text) => ({ site, text })));

  const removeTip = (site: string, text: string) => {
    const left = (tips[site] ?? []).filter((tip) => tip !== text);
    const next = { ...tips };
    if (left.length) next[site] = left;
    else delete next[site];
    void setTips(next);
  };

  return (
    <>
      <p className="sz-small">{t('settings.browserAgentDescription')}</p>
      {sites.length ? (
        <>
          <Group label={t('settings.agentAllowedSites')}>
            {sites.map((site) => (
              <KeptRow
                key={site}
                action={t('settings.autoMemoryDelete')}
                onAction={() => void setSites(sites.filter((kept) => kept !== site))}
              >
                {site}
              </KeptRow>
            ))}
          </Group>
          <div className="sz-ends">
            <button type="button" className="sz-quiet" onClick={() => void setSites([])}>
              {t('settings.agentClearSites')}
            </button>
          </div>
        </>
      ) : null}
      {tipRows.length ? (
        <>
          <Group label={t('settings.agentSiteTips')}>
            {tipRows.map(({ site, text }) => (
              <KeptRow
                key={`${site} ${text}`}
                under={text}
                action={t('settings.autoMemoryDelete')}
                onAction={() => removeTip(site, text)}
              >
                {site}
              </KeptRow>
            ))}
          </Group>
          <div className="sz-ends">
            <button type="button" className="sz-quiet" onClick={() => void setTips({})}>
              {t('settings.agentClearTips')}
            </button>
          </div>
        </>
      ) : null}
    </>
  );
}
