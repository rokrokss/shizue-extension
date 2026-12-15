import type { AgentStep } from '@/lib/browserAgent';
import type { TFunction } from 'i18next';

export const clip = (text: string | undefined, max: number) => {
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
