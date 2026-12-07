import { isWebTab, TabSummary } from '@/components/Chat/AttachMenu';
import Beat from '@/components/Parts/Beat';
import Icon from '@/components/Parts/Icon';
import type { FormField, FormFillProposal } from '@/lib/formFill';
import { isWebStorePage } from '@/lib/webStore';
import { fillForm, proposeValues, readForm, type FillOutcome } from '@/services/formFill';
import { Input, Select } from 'antd';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

type Form = { fields: FormField[]; title: string; url: string };

type Step =
  | { kind: 'reading' }
  | { kind: 'error'; message: string }
  | { kind: 'pick'; form: Form; tabs: chrome.tabs.Tab[] }
  | { kind: 'proposing'; form: Form; source: chrome.tabs.Tab }
  | { kind: 'review'; form: Form; source: string; rows: Row[] }
  | { kind: 'filling' }
  | { kind: 'done'; filled: number; skipped: { label: string; outcome: FillOutcome }[] };

type Row = FormFillProposal & { checked: boolean };

// Filling the right-clicked form from another open tab (lib/formFill.ts): the user picks the tab,
// the chat model proposes a value for each field it answers, and the user checks and edits them
// before anything is typed. The form is never submitted.
const FormFillCard = ({
  request,
  onClose,
}: {
  request: { tabId: number; frameId: number };
  onClose: () => void;
}) => {
  const { t } = useTranslation();
  const [step, setStep] = useState<Step>({ kind: 'reading' });

  const listTabs = async (form: Form) => {
    const tabs = (await chrome.tabs.query({ currentWindow: true })).filter(
      (tab) =>
        isWebTab(tab) && tab.id !== request.tabId && !tab.discarded && !isWebStorePage(tab.url)
    );
    setStep({ kind: 'pick', form, tabs });
  };

  useEffect(() => {
    void readForm(request.tabId, request.frameId).then((read) =>
      read.success
        ? listTabs({ fields: read.fields, title: read.title, url: read.url })
        : setStep({ kind: 'error', message: t(`formFill.error.${read.error}`) })
    );
  }, []);

  const propose = async (form: Form, source: chrome.tabs.Tab) => {
    setStep({ kind: 'proposing', form, source });
    const result = await proposeValues(form.fields, { title: form.title, url: form.url }, source.id!);
    if (!result.success) {
      const message =
        result.error === 'failed' ? t('formFill.error.failed') : t(`formFill.error.source_${result.error}`);
      setStep({ kind: 'error', message: result.message ? `${message} (${result.message})` : message });
      return;
    }
    setStep({
      kind: 'review',
      form,
      source: result.sourceTitle || source.title || '',
      rows: result.proposals.map((proposal) => ({ ...proposal, checked: true })),
    });
  };

  const fill = async (form: Form, rows: Row[]) => {
    const fills = rows.filter((row) => row.checked && row.value.trim());
    setStep({ kind: 'filling' });
    const outcomes = await fillForm(request.tabId, request.frameId, form.fields, fills);
    if (outcomes === 'agent_running') {
      setStep({ kind: 'error', message: t('formFill.error.agent_running') });
      return;
    }
    const labelOf = (ref: number) => form.fields.find((field) => field.ref === ref)?.label ?? '';
    setStep({
      kind: 'done',
      filled: fills.filter(({ ref }) => outcomes[ref] === 'filled').length,
      skipped: fills
        .filter(({ ref }) => outcomes[ref] !== 'filled')
        .map(({ ref }) => ({ label: labelOf(ref), outcome: outcomes[ref] ?? 'failed' })),
    });
  };

  const busy = (text: string) => (
    <div className="sz:flex sz:items-start sz:gap-[8px]" aria-busy="true">
      <span className="sz:flex sz:pt-[7px]">
        <Beat />
      </span>
      {text}
    </div>
  );
  const close = (
    <button type="button" className="sz-quiet sz-wide" onClick={onClose}>
      {t('formFill.close')}
    </button>
  );

  return (
    <>
      {step.kind === 'reading' && busy(t('formFill.reading'))}

      {step.kind === 'error' && (
        <>
          <div>{step.message}</div>
          {close}
        </>
      )}

      {step.kind === 'pick' && (
        <>
          <div className="sz-small">{t('formFill.fieldsFound', { count: step.form.fields.length })}</div>
          <div>{t('formFill.pickSource')}</div>
          {step.tabs.length ? (
            <div className="sz-card sz-rows">
              {step.tabs.map((tab) => (
                <button key={tab.id} type="button" onClick={() => void propose(step.form, tab)}>
                  <TabSummary tab={tab} />
                </button>
              ))}
            </div>
          ) : (
            <div className="sz-small">{t('formFill.noTabs')}</div>
          )}
        </>
      )}

      {step.kind === 'proposing' && busy(t('formFill.proposing', { title: step.source.title ?? '' }))}

      {step.kind === 'review' && (
        <>
          <div className="sz-small">{t('formFill.reviewSource', { title: step.source })}</div>
          {step.rows.length ? (
            <>
              <div>{t('formFill.reviewHint')}</div>
              <div className="sz-card sz-rows">
                {step.rows.map((row, index) => {
                  const field = step.form.fields.find((candidate) => candidate.ref === row.ref)!;
                  const update = (change: Partial<Row>) =>
                    setStep({
                      ...step,
                      rows: step.rows.map((other, i) => (i === index ? { ...other, ...change } : other)),
                    });
                  return (
                    <div key={row.ref}>
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={row.checked}
                        aria-label={field.label}
                        onClick={() => update({ checked: !row.checked })}
                        className="sz:flex sz:shrink-0 sz:cursor-pointer"
                      >
                        <span className="sz-tick">
                          <Icon name="tick" size={12} width={2.5} />
                        </span>
                      </button>
                      <div className="sz:min-w-0 sz:flex-1 sz:py-[4px]">
                        <div className="sz-small sz:truncate sz:pb-[4px]">{field.label}</div>
                        {field.kind === 'select' ? (
                          <Select
                            className="sz:w-full"
                            value={row.value}
                            disabled={!row.checked}
                            options={field.options!.map((option) => ({ value: option, label: option }))}
                            onChange={(value) => update({ value })}
                          />
                        ) : field.type === 'textarea' ? (
                          <Input.TextArea
                            autoSize={{ minRows: 1, maxRows: 5 }}
                            value={row.value}
                            disabled={!row.checked}
                            onChange={(event) => update({ value: event.target.value })}
                          />
                        ) : (
                          <Input
                            value={row.value}
                            disabled={!row.checked}
                            onChange={(event) => update({ value: event.target.value })}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="sz-small">{t('formFill.noSubmit')}</div>
            </>
          ) : (
            <div>{t('formFill.nothingFound')}</div>
          )}
          <div className="sz:flex sz:flex-col sz:gap-[8px]">
            {step.rows.length > 0 && (
              <button
                type="button"
                className="sz-filled sz-wide"
                disabled={!step.rows.some((row) => row.checked && row.value.trim())}
                onClick={() => void fill(step.form, step.rows)}
              >
                {t('formFill.fill', { count: step.rows.filter((row) => row.checked && row.value.trim()).length })}
              </button>
            )}
            <button type="button" className="sz-quiet sz-wide" onClick={() => void listTabs(step.form)}>
              {t('formFill.otherTab')}
            </button>
          </div>
        </>
      )}

      {step.kind === 'filling' && busy(t('formFill.filling'))}

      {step.kind === 'done' && (
        <>
          <div>{t('formFill.filled', { count: step.filled })}</div>
          {step.skipped.length > 0 && (
            <ul className="sz-small sz:list-disc sz:pl-[16px]">
              {step.skipped.map((skipped, index) => (
                <li key={index}>
                  {skipped.label} · {t(`formFill.skipped.${skipped.outcome}`)}
                </li>
              ))}
            </ul>
          )}
          <div className="sz-small">{t('formFill.noSubmit')}</div>
          {close}
        </>
      )}
    </>
  );
};

export default FormFillCard;
