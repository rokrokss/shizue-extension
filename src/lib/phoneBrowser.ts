// What the Shizue app asks for in this browser, and how it is told the work stands. The browser agent
// works as it does for the side panel (services/background/browserAgentHandler.ts); the phone takes
// the panel's place: it shows the steps and gives the go-ahead. The app's side is
// `core/src/browser.rs` in its repository. Both are sealed with the code the user typed to connect
// the two (lib/tabCopy.ts), so the server between them reads none and makes up none.
//
// Pure, for the background (services/background/phoneBrowser.ts) and the tests.

import { agentStepLabel, clip } from './agentStepLabel.ts';
import type { AgentLabels, AgentRun, AgentStep } from './browserAgent.ts';
import type { TFunction } from 'i18next';

export type PhoneLanguage = 'ko' | 'en';

export type PhoneOrder = {
  id: string;
  // The work it is of.
  run: string;
  // When it was given, in milliseconds.
  at: number;
} & (
  | { do: 'start'; task: string; lang: string }
  | { do: 'answer'; card: string; how: 'yes' | 'no' | 'always' }
  | { do: 'say'; text: string }
  | { do: 'stop' }
);

export interface PhoneCard {
  id: string;
  kind: 'allow' | 'ask' | 'turn';
  text: string;
  site?: string;
}

export interface PhoneState {
  run: string;
  seq: number;
  at: number;
  working: boolean;
  steps: string[];
  card?: PhoneCard;
  // Once it works no more: its answer, or why there is none.
  said?: string;
}

// An order is taken for this long after it was given, by this computer's clock: the two clocks may
// differ some.
export const ORDER_LASTS_MS = 10 * 60 * 1000;
const MOST_STEPS = 30;

// The orders taken lately, by id with when they were given. One handed on twice is taken once.
export type TakenOrders = Record<string, number>;

export const readOrder = (value: unknown): PhoneOrder | null => {
  const order = value as Partial<Record<string, unknown>> | null;
  if (!order || typeof order.id !== 'string' || typeof order.run !== 'string' || typeof order.at !== 'number') return null;
  const whole =
    order.do === 'start'
      ? typeof order.task === 'string' && order.task.trim() !== '' && typeof order.lang === 'string'
      : order.do === 'answer'
        ? typeof order.card === 'string' && ['yes', 'no', 'always'].includes(order.how as string)
        : order.do === 'say'
          ? typeof order.text === 'string'
          : order.do === 'stop';
  return whole ? (order as PhoneOrder) : null;
};

// Whether an order is taken now: `taken` with it, or why not.
export const takeOrder = (order: PhoneOrder, taken: TakenOrders, now: number): TakenOrders | 'again' | 'late' => {
  if (order.id in taken) return 'again';
  if (Math.abs(now - order.at) > ORDER_LASTS_MS) return 'late';
  // One is remembered until it is too late for it anyway.
  const kept = Object.entries(taken).filter(([, at]) => now - at <= ORDER_LASTS_MS);
  return Object.fromEntries([...kept, [order.id, order.at]]);
};

// The app is in Korean and English, and is told in the one it is in, whatever this browser's is.
const WORDS = {
  ko: {
    late: '폰과 컴퓨터의 시계가 많이 달라 시작하지 않았습니다. 두 시계를 맞춘 뒤 다시 시켜 주세요.',
    cut: '크롬이 닫히거나 컴퓨터가 잠자서 일이 중간에 끊겼습니다.',
    signIn: '익스텐션의 ChatGPT 로그인이 끝났습니다. 컴퓨터에서 익스텐션에 다시 로그인해 주세요.',
    model: '익스텐션에서 고른 모델이 답하지 못했습니다.',
    atComputer: '컴퓨터의 크롬에 열어 둔 탭에서 해 주세요.',
    waiting: '폰에서 답을 기다리고 있습니다',
  },
  en: {
    late: 'Not started: the clocks of your phone and your computer are too far apart. Set them right and ask again.',
    cut: 'The work was cut off: the browser was closed or the computer went to sleep.',
    signIn: 'The extension’s ChatGPT sign-in has ended. Sign in again in the extension on your computer.',
    model: 'The model chosen in the extension could not answer.',
    atComputer: 'Do it in the tab open in the browser on your computer.',
    waiting: 'Waiting for your answer on your phone',
  },
};

export const phoneLanguage = (lang: string): PhoneLanguage => (lang === 'ko' ? 'ko' : 'en');
export const phoneWords = (lang: PhoneLanguage) => WORDS[lang];

// The panel's words (the `agent` part of a locale), read as i18next reads them.
export const agentWords = (agent: object): TFunction =>
  ((key: string, values: Record<string, unknown> = {}) => {
    const found = key
      .split('.')
      .slice(1)
      .reduce<unknown>((part, name) => (part as Record<string, unknown> | undefined)?.[name], agent);
    return typeof found === 'string'
      ? found.replace(/\{\{(\w+)\}\}/g, (_, name: string) => String(values[name] ?? ''))
      : key;
  }) as unknown as TFunction;

export const phoneLabels = (t: TFunction, lang: PhoneLanguage): AgentLabels => ({
  working: t('agent.overlayWorking'),
  waiting: WORDS[lang].waiting,
  asking: WORDS[lang].waiting,
  stop: t('agent.overlayStop'),
  handoff: t('agent.overlayHandoff'),
  point: t('agent.overlayPoint'),
  resume: t('agent.overlayResume'),
  group: t('agent.groupTitle'),
});

// A step may ask twice, about the site and then the action: an answer to the one isn't the other's.
const cardOf = (step: AgentStep) => `${step.id}:${step.site ?? ''}`;

const lines = (...parts: (string | undefined | false)[]) => parts.filter(Boolean).join('\n');

const awaited = (run: AgentRun) => run.steps.find((step) => step.status === 'awaiting');

const phoneCard = (step: AgentStep, run: AgentRun, t: TFunction, lang: PhoneLanguage): PhoneCard => {
  const id = cardOf(step);
  const text = clip(step.action.text, 1000);
  if (step.action.kind === 'ask') return { id, kind: 'ask', text };
  if (step.action.kind === 'handoff' || step.action.kind === 'point') {
    return { id, kind: 'turn', text: lines(text, WORDS[lang].atComputer) };
  }
  if (step.action.kind === 'plan') {
    const sites = step.action.sites ?? [];
    return {
      id,
      kind: 'allow',
      text: lines(
        t('agent.planTitle'),
        text,
        sites.length > 0 && t('agent.planSites', { sites: sites.join(', ') }),
        t('agent.planHint')
      ),
    };
  }
  if (step.site) {
    return {
      id,
      kind: 'allow',
      text: lines(t('agent.siteTitle', { site: step.site }), agentStepLabel(step, t)),
      site: step.site,
    };
  }
  return {
    id,
    kind: 'allow',
    text: lines(agentStepLabel(step, t), `${run.host ? `${run.host} · ` : ''}${t('agent.approvalHint')}`),
  };
};

// How the work stands, for the phone.
export const phoneState = (
  run: AgentRun,
  t: TFunction,
  lang: PhoneLanguage
): Pick<PhoneState, 'steps' | 'card'> => {
  const step = run.outcome ? undefined : awaited(run);
  return {
    steps: run.steps.slice(-MOST_STEPS).map((one) =>
      one.status === 'failed'
        ? `${agentStepLabel(one, t)} (${t(`agent.error.${one.error ?? 'failed'}`)})`
        : one.status === 'denied'
          ? `${agentStepLabel(one, t)} (${t('agent.denied')})`
          : agentStepLabel(one, t)
    ),
    ...(step ? { card: phoneCard(step, run, t, lang) } : {}),
  };
};

// The step a card of the phone's is of, while it still waits with that card.
export const answeredStep = (run: AgentRun, card: string) => {
  const step = awaited(run);
  return step && cardOf(step) === card ? step : undefined;
};
