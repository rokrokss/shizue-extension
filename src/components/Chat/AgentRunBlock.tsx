import { MESSAGE_AGENT_STOP, STORAGE_AGENT_SITE_TIPS } from '@/config/constants';
import Beat from '@/components/Parts/Beat';
import { Fold, Turn } from '@/components/Chat/ThinkingBlock';
import { type AgentRun, type AgentSiteTips, type AgentStep, withSiteTip } from '@/lib/browserAgent';
import { db } from '@/lib/indexDB';
import type { TFunction } from 'i18next';
import { type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

const clip = (text: string | undefined, max: number) => {
  const value = (text ?? '').replace(/\s+/g, ' ').trim();
  return value.length > max ? `${value.slice(0, max - 1)}…` : value;
};

const hostOf = (url: string | undefined) => {
  try {
    return new URL(url ?? '').host;
  } catch {
    return url ?? '';
  }
};

// A step as a short sentence: "Clicked ‘Search’", "Typed “shoes” in ‘Search’".
export const agentStepLabel = (step: AgentStep, t: TFunction) => {
  const { action } = step;
  const target = clip(step.target, 40) || '…';
  const text = clip(action.text, 40);
  switch (action.kind) {
    case 'click':
      return t('agent.step.click', { target });
    case 'type':
      return t(action.submit ? 'agent.step.typeSubmit' : 'agent.step.type', { target, text });
    case 'select':
      return t('agent.step.select', { target, text });
    case 'scroll':
      return t(action.direction === 'up' ? 'agent.step.scrollUp' : 'agent.step.scrollDown');
    case 'navigate':
      return t('agent.step.navigate', { host: hostOf(action.url) });
    case 'back':
      return t('agent.step.back');
    case 'ask':
      return t('agent.step.ask', { text: clip(action.text, 80) });
    case 'steer':
      return t('agent.step.steer', { text: clip(action.text, 80) });
    case 'look':
      return t('agent.step.look');
    case 'click_at':
      return t('agent.step.clickAt');
    case 'open_tab':
      return t('agent.step.openTab', { host: hostOf(action.url) });
    case 'switch_tab':
      return t('agent.step.switchTab', { tab: action.tab });
    case 'tool':
      return t('agent.step.tool', { target });
    case 'press':
      return step.target
        ? t('agent.step.pressOn', { key: action.key === ' ' ? 'Space' : action.key, target })
        : t('agent.step.press', { key: action.key === ' ' ? 'Space' : action.key });
    case 'hover':
      return t('agent.step.hover', { target });
    case 'upload':
      return t('agent.step.upload', { target, file: action.file });
    case 'handoff':
      return t('agent.step.handoff', { text: clip(action.text, 80) });
    case 'point':
      return t('agent.step.point', { text: clip(action.text, 80) });
    case 'plan':
      return t('agent.step.plan');
    default:
      return action.text ? t('agent.step.waitFor', { text }) : t('agent.step.wait');
  }
};

// Shows the tab a run behind the user's works in; while it works, stops it first.
const showRunTab = async (tabId: number, live: boolean) => {
  if (live) await chrome.runtime.sendMessage({ action: MESSAGE_AGENT_STOP, tabId }).catch(() => {});
  const tab = await chrome.tabs.update(tabId, { active: true }).catch(() => null);
  if (tab?.windowId !== undefined) await chrome.windows.update(tab.windowId, { focused: true }).catch(() => {});
};

// What the agent waits for: what it is, what it would do, and the buttons that answer it.
const AskCard = ({
  id,
  role,
  title,
  hint,
  body,
  children,
}: {
  id: string;
  role: 'alertdialog' | 'status' | 'group';
  title: string;
  hint: string;
  body: string;
  children?: ReactNode;
}) => (
  <div
    role={role}
    aria-labelledby={id}
    className="sz-agent-card sz-card sz-card-in sz:mt-[10px] sz:w-full sz:animate-[sz-fade-in_0.25s_ease-out] sz:motion-reduce:animate-none"
  >
    <div>
      <div id={id} className="sz:font-semibold">
        {title}
      </div>
      <div className="sz-small">{hint}</div>
    </div>
    <div className="sz:text-[13px] sz:leading-[18px] sz:whitespace-pre-wrap">{body}</div>
    {children ? <div className="sz-ends">{children}</div> : null}
  </div>
);

// The browser agent's actions above its answer (lib/browserAgent.ts), like the model's thinking:
// open while it works, folded into "5 steps on example.com" once it is done. An action that sends,
// deletes or pays waits on a card here until the user allows or declines it, as do its plan and a
// site new to the run; on the user's turn a card says what to do. A tip it offers for the site
// waits under it to be kept or not.
const AgentRunBlock = ({
  run,
  messageId,
  live,
  onApproval,
}: {
  run: AgentRun;
  // Where the run is kept, to note the tip's answer.
  messageId?: string;
  // The agent is still working on this answer.
  live: boolean;
  onApproval: (stepId: string, approved: boolean | 'always') => void;
}) => {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  // The card answered, until the agent moves on.
  const [answered, setAnswered] = useState<string | null>(null);
  const waiting = live ? run.steps.find((step) => step.status === 'awaiting') : undefined;
  // A question is answered from the chat box; the user's turn ends with its card's button or on the
  // page; an approval gets the card's buttons.
  const question = waiting?.action.kind === 'ask' ? waiting : undefined;
  const turn = waiting?.action.kind === 'handoff' || waiting?.action.kind === 'point' ? waiting : undefined;
  const awaiting = question || turn ? undefined : waiting;
  // The tip as the user answered it here, before the message is read again.
  const [tipState, setTipState] = useState(run.tip?.state);
  useEffect(() => {
    if (!awaiting) setAnswered(null);
  }, [awaiting]);

  const host = run.host ?? '';
  const count = run.steps.length;
  const expanded = live || open;
  const label = live
    ? t('agent.working', { host })
    : count
    ? t('agent.stepsDone', { count, host })
    : t('agent.readPage', { host });
  const outcome = !live && run.outcome && run.outcome !== 'finished' ? run.outcome : null;

  // A step may ask twice: whether to act on a site new to the run, then whether to take the action.
  const cardOf = (step: AgentStep) => `${step.id}:${step.site ?? ''}`;
  const answer = (approved: boolean | 'always', step = awaiting ?? turn) => {
    if (!step) return;
    setAnswered(cardOf(step));
    onApproval(step.id, approved);
  };

  const answerTip = async (keep: boolean) => {
    const tip = run.tip;
    if (!tip) return;
    const state = keep ? 'saved' : 'dismissed';
    setTipState(state);
    if (keep) {
      const stored = await chrome.storage.local.get(STORAGE_AGENT_SITE_TIPS);
      const tips = (stored[STORAGE_AGENT_SITE_TIPS] ?? {}) as AgentSiteTips;
      await chrome.storage.local.set({ [STORAGE_AGENT_SITE_TIPS]: withSiteTip(tips, tip.host, tip.text) });
    }
    if (messageId) await db.messages.update(messageId, { agentRun: { ...run, tip: { ...tip, state } } }).catch(() => {});
  };
  const approvalId = awaiting ? `sz-agent-approval-${awaiting.id}` : '';
  const off = awaiting ? answered === cardOf(awaiting) : false;
  const stepNote = (step: AgentStep) =>
    [
      step.autoApproved ? t('agent.autoApproved') : '',
      step.alwaysAllowed ? t('agent.alwaysAllowedNote', { site: step.alwaysAllowed }) : '',
      step.reply ? t('agent.replied', { text: clip(step.reply, 120) }) : '',
      step.status === 'failed'
        ? t(`agent.error.${step.error ?? 'failed'}`)
        : step.status === 'denied'
          ? step.site
            ? t('agent.siteDenied', { site: step.site })
            : t('agent.denied')
          : (step.thought ?? ''),
    ].filter(Boolean);

  return (
    <div className="sz-agent-run sz:flex sz:flex-col sz:items-start sz:pb-[10px]">
      <div className="sz:flex sz:items-center sz:justify-between sz:gap-[8px] sz:w-full">
        <button
          type="button"
          aria-expanded={expanded}
          disabled={live || count === 0}
          onClick={() => setOpen((value) => !value)}
          className={`sz-did ${live ? 'sz-did-live' : count ? 'sz:cursor-pointer sz:hover:text-ink' : ''}`}
        >
          <span className="sz:truncate">{label}</span>
          {count && !live ? <Turn open={expanded} /> : null}
        </button>
        {run.tabId !== undefined ? (
          <button type="button" className="sz-quiet" onClick={() => void showRunTab(run.tabId!, live)}>
            {live ? t('agent.takeOver') : t('agent.showTab')}
          </button>
        ) : null}
      </div>
      {count ? (
        <Fold open={expanded}>
          <ol className="sz-steps sz:mt-[6px] sz:flex sz:flex-col sz:gap-[6px] sz:list-none">
            {run.steps.map((step) => (
              <li
                key={step.id}
                className="sz:text-[13px] sz:leading-[18px] sz:animate-[sz-fade-in_0.25s_ease-out] sz:motion-reduce:animate-none"
              >
                <div className={step.status === 'denied' ? 'sz:text-muted sz:line-through' : ''}>
                  {agentStepLabel(step, t)}
                  {step.status === 'running' ? (
                    <span className="sz:inline-flex sz:ml-[6px]">
                      <Beat />
                    </span>
                  ) : null}
                </div>
                {stepNote(step).map((note) => (
                  <div key={note} className="sz:text-[12px] sz:leading-[16px] sz:text-muted">
                    {note}
                  </div>
                ))}
              </li>
            ))}
          </ol>
        </Fold>
      ) : null}
      {awaiting?.action.kind === 'plan' ? (
        <AskCard
          id={approvalId}
          role="alertdialog"
          title={t('agent.planTitle')}
          hint={[
            awaiting.action.sites?.length ? t('agent.planSites', { sites: awaiting.action.sites.join(', ') }) : '',
            t('agent.planHint'),
          ]
            .filter(Boolean)
            .join(' · ')}
          body={awaiting.action.text ?? ''}
        >
          <button type="button" className="sz-quiet" disabled={off} onClick={() => answer(false)}>
            {t('agent.planCancel')}
          </button>
          <button type="button" className="sz-filled" disabled={off} onClick={() => answer(true)}>
            {t('agent.planStart')}
          </button>
        </AskCard>
      ) : awaiting?.site ? (
        <AskCard
          id={approvalId}
          role="alertdialog"
          title={t('agent.siteTitle', { site: awaiting.site })}
          hint={t('agent.siteHint')}
          body={agentStepLabel(awaiting, t)}
        >
          <button type="button" className="sz-quiet" disabled={off} onClick={() => answer(false)}>
            {t('agent.deny')}
          </button>
          <button type="button" className="sz-quiet" disabled={off} onClick={() => answer('always')}>
            {t('agent.allowAlways')}
          </button>
          <button type="button" className="sz-filled" disabled={off} onClick={() => answer(true)}>
            {t('agent.allowOnce')}
          </button>
        </AskCard>
      ) : awaiting ? (
        <AskCard
          id={approvalId}
          role="alertdialog"
          title={t('agent.approvalTitle')}
          hint={`${host ? `${host} · ` : ''}${t('agent.approvalHint')}`}
          body={agentStepLabel(awaiting, t)}
        >
          <button type="button" className="sz-quiet" disabled={off} onClick={() => answer(false)}>
            {t('agent.deny')}
          </button>
          <button type="button" className="sz-filled" disabled={off} onClick={() => answer(true)}>
            {t('agent.allow')}
          </button>
        </AskCard>
      ) : null}
      {turn ? (
        <AskCard
          id={`sz-agent-turn-${turn.id}`}
          role="status"
          title={t(turn.action.kind === 'point' ? 'agent.pointTitle' : 'agent.handoffTitle')}
          hint={t(turn.action.kind === 'point' ? 'agent.pointHint' : 'agent.handoffHint')}
          body={turn.action.text ?? ''}
        >
          <button type="button" className="sz-quiet" disabled={answered === cardOf(turn)} onClick={() => answer(false, turn)}>
            {t('agent.cancelTurn')}
          </button>
          {turn.action.kind === 'handoff' ? (
            <button type="button" className="sz-filled" disabled={answered === cardOf(turn)} onClick={() => answer(true, turn)}>
              {t('agent.resume')}
            </button>
          ) : null}
        </AskCard>
      ) : null}
      {question ? (
        <AskCard
          id={`sz-agent-question-${question.id}`}
          role="status"
          title={t('agent.questionTitle')}
          hint={t('agent.questionHint')}
          body={question.action.text ?? ''}
        />
      ) : null}
      {!live && run.tip && !tipState ? (
        <AskCard
          id={`sz-agent-tip-${messageId}`}
          role="group"
          title={t('agent.tipTitle', { site: run.tip.host })}
          hint={t('agent.tipHint')}
          body={run.tip.text}
        >
          <button type="button" className="sz-quiet" onClick={() => void answerTip(false)}>
            {t('agent.tipSkip')}
          </button>
          <button type="button" className="sz-filled" onClick={() => void answerTip(true)}>
            {t('agent.tipKeep')}
          </button>
        </AskCard>
      ) : !live && run.tip && tipState === 'saved' ? (
        <div className="sz-small sz:pt-[6px]">{t('agent.tipKept', { site: run.tip.host })}</div>
      ) : null}
      {outcome ? <div className="sz-small sz:pt-[6px]">{t(`agent.outcome.${outcome}`)}</div> : null}
    </div>
  );
};

export default AgentRunBlock;
