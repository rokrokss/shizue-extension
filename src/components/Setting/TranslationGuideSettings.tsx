import Info from '@/components/Parts/Info';
import { Group, KeptRow, PickRow } from '@/components/Parts/Rows';
import { useTranslateTargetLanguageValue, useTranslationGuides } from '@/hooks/language';
import {
  roleName,
  termsFor,
  TRANSLATION_ROLE_MAX_CHARS,
  TRANSLATION_ROLES,
  TRANSLATION_TERM_MAX_CHARS,
  type TranslationGuide,
  type TranslationRole,
  typedSite,
  withGuide,
  withTerm,
} from '@/lib/translationGuide';
import { Input } from 'antd';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

const onEnter = (run: () => void) => (e: KeyboardEvent) => {
  if (e.key === 'Enter' && !e.nativeEvent.isComposing) run();
};

// The role in the reader's own words. Typing saves after a 500 ms pause, and leaving the box or the
// screen saves at once.
const OwnRole = ({ saved, onSave }: { saved: string; onSave: (text: string) => void }) => {
  const { t } = useTranslation();
  const [text, setText] = useState(saved);
  const pending = useRef<string | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const latestSave = useRef(onSave);
  latestSave.current = onSave;

  const save = () => {
    clearTimeout(saveTimer.current);
    if (pending.current !== null) latestSave.current(pending.current);
    pending.current = null;
  };
  useEffect(() => save, []);

  return (
    <div>
      <Input.TextArea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          pending.current = e.target.value;
          clearTimeout(saveTimer.current);
          saveTimer.current = setTimeout(save, 500);
        }}
        onBlur={save}
        aria-label={t('settings.translationGuideRoleOwn')}
        placeholder={t('settings.translationGuideOwnPlaceholder')}
        maxLength={TRANSLATION_ROLE_MAX_CHARS}
        showCount
        autoSize={{ minRows: 4, maxRows: 12 }}
        // The count stands under the box.
        className="sz:mb-[22px]"
      />
    </div>
  );
};

const ALL_SITES = '';
const ADD_SITE = '+';

// Who page translation writes as and the words it always translates the same way, for all sites or
// for one, picked at the top. `startsAt` is the site picked from the start.
export default function TranslationGuideSettings({ startsAt }: { startsAt?: string }) {
  const { t } = useTranslation();
  const language = useTranslateTargetLanguageValue();
  const [guides, setGuides] = useTranslationGuides();
  const [site, setSite] = useState<string | null>(startsAt ?? null);
  // What is typed for a site to add, while its box is open.
  const [newSite, setNewSite] = useState<string | null>(null);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const fromBox = useRef<HTMLInputElement>(null);

  const kept = site === null ? undefined : guides.sites?.[site];
  const guide: TranslationGuide = (site === null ? guides.all : kept) ?? {};
  const terms = termsFor(guide, language);
  // A site opened from a page's menu has nothing kept for it yet.
  const sites = [...new Set([...Object.keys(guides.sites ?? {}), ...(site ? [site] : [])])].sort();

  const change = (changes: Partial<TranslationGuide>) =>
    void setGuides(withGuide(guides, site, { ...guide, ...changes }));

  const pickSite = (picked: string) => {
    setNewSite(picked === ADD_SITE ? '' : null);
    if (picked !== ADD_SITE) setSite(picked || null);
  };
  const addSite = () => {
    const added = typedSite(newSite ?? '');
    if (added) pickSite(added);
  };
  const addTerm = () => {
    if (!from.trim()) return;
    change({ terms: withTerm(guide.terms, from.trim(), to.trim(), language) });
    setFrom('');
    setTo('');
    fromBox.current?.focus();
  };

  return (
    <>
      <Group>
        <PickRow<string>
          label={t('settings.translationGuideWhere')}
          value={newSite === null ? (site ?? ALL_SITES) : ADD_SITE}
          options={[
            { value: ALL_SITES, label: t('settings.translationGuideAllSites') },
            ...sites.map((name) => ({ value: name, label: name })),
            { value: ADD_SITE, label: t('settings.translationGuideAddSite'), adds: true },
          ]}
          onChange={pickSite}
        />
        {newSite !== null ? (
          <div>
            <input
              autoFocus
              value={newSite}
              aria-label={t('settings.translationGuideAddSite')}
              placeholder="example.com"
              inputMode="url"
              className="sz-typed sz:flex-1 sz:min-w-0"
              onChange={(e) => setNewSite(e.target.value)}
              onKeyDown={onEnter(addSite)}
            />
            <button
              type="button"
              className="sz-quiet"
              disabled={!typedSite(newSite)}
              onClick={addSite}
            >
              {t('settings.translationGuideAdd')}
            </button>
          </div>
        ) : (
          <PickRow<TranslationRole | 'same'>
            label={t('settings.translationGuideRole')}
            info={t('settings.translationGuideRoleHint')}
            value={guide.role ?? (site === null ? 'none' : 'same')}
            options={[
              ...(site === null
                ? []
                : [{ value: 'same' as const, label: t('settings.translationGuideRoleSame') }]),
              ...TRANSLATION_ROLES.map((role) => ({ value: role, label: t(roleName(role)) })),
            ]}
            onChange={(role) =>
              change({
                role: role === 'same' || (role === 'none' && site === null) ? undefined : role,
              })
            }
          />
        )}
        {newSite === null && guide.role === 'own' ? (
          <OwnRole key={site} saved={guide.own ?? ''} onSave={(own) => change({ own })} />
        ) : null}
      </Group>
      {newSite === null ? (
        <>
          <Group
            label={
              <span className="sz:inline-flex sz:items-center sz:gap-[6px]">
                {t('settings.translationGuideTerms')}
                <Info text={t('settings.translationGuideTermsHint')} />
              </span>
            }
          >
            {terms.map((term) => (
              <KeptRow
                key={term.from}
                action={t('settings.autoMemoryDelete')}
                onAction={() => change({ terms: guide.terms?.filter((other) => other !== term) })}
              >
                <span className="sz:[overflow-wrap:anywhere]">
                  {term.from}
                  <span className="sz:mx-[8px] sz:text-muted">→</span>
                  {term.to ?? (
                    <span className="sz:text-muted">{t('settings.translationGuideTermKept')}</span>
                  )}
                </span>
              </KeptRow>
            ))}
            <div>
              <input
                ref={fromBox}
                value={from}
                aria-label={t('settings.translationGuideTermFrom')}
                placeholder={t('settings.translationGuideTermFrom')}
                maxLength={TRANSLATION_TERM_MAX_CHARS}
                className="sz-typed sz:flex-1 sz:min-w-0"
                onChange={(e) => setFrom(e.target.value)}
                onKeyDown={onEnter(addTerm)}
              />
              <input
                value={to}
                aria-label={t('settings.translationGuideTermTo')}
                placeholder={t('settings.translationGuideTermTo')}
                maxLength={TRANSLATION_TERM_MAX_CHARS}
                className="sz-typed sz:flex-1 sz:min-w-0"
                onChange={(e) => setTo(e.target.value)}
                onKeyDown={onEnter(addTerm)}
              />
              <button type="button" className="sz-quiet" disabled={!from.trim()} onClick={addTerm}>
                {t('settings.translationGuideAdd')}
              </button>
            </div>
          </Group>
          {site !== null && termsFor(guides.all, language).length > 0 ? (
            <p className="sz-small">{t('settings.translationGuideBoth')}</p>
          ) : null}
          {kept ? (
            <div className="sz-ends">
              <button
                type="button"
                className="sz-quiet"
                onClick={() => {
                  void setGuides(withGuide(guides, site, {}));
                  setSite(null);
                }}
              >
                {t('settings.translationGuideRemoveSite')}
              </button>
            </div>
          ) : null}
        </>
      ) : null}
    </>
  );
}
