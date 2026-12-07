import { useChatModel, useProviderModelPreferences, useTranslateModel } from '@/hooks/models';
import type { AIProvider } from '@/lib/modelPreferences';
import { type ApiKeyProvider, isChatGPTModel } from '@/lib/modelRegistry';

// In the order the settings and onboarding list them, with the name of each one's words.
export const PROVIDERS: { id: AIProvider; title: string }[] = [
  { id: 'chatgpt', title: 'chatgpt.providerTitle' },
  { id: 'openrouter-api-key', title: 'onboarding.selectProvider.openRouterApiKey.title' },
  { id: 'openai-api-key', title: 'onboarding.selectProvider.openaiApiKey.title' },
  { id: 'gemini-api-key', title: 'onboarding.selectProvider.geminiApiKey' },
  { id: 'anthropic-api-key', title: 'onboarding.selectProvider.anthropicApiKey' },
  { id: 'local', title: 'local.providerTitle' },
];

// The local one is said in the user's language (local.tag).
export const PROVIDER_NAMES: Record<Exclude<AIProvider, 'local'>, string> = {
  chatgpt: 'ChatGPT',
  'gemini-api-key': 'Gemini',
  'anthropic-api-key': 'Anthropic',
  'openrouter-api-key': 'OpenRouter',
  'openai-api-key': 'OpenAI API',
};

export const KEY_SHAPES: Record<ApiKeyProvider, string> = {
  'openrouter-api-key': 'sk-or-v1-XXX......',
  'openai-api-key': 'sk-proj-XXX......',
  'gemini-api-key': 'AQ.XXX......',
  'anthropic-api-key': 'sk-ant-api03-XXX......',
};

// The provider picked in the settings; from before it was remembered, the one the models are from.
export const useSelectedProvider = (): AIProvider => {
  const [{ provider }] = useProviderModelPreferences();
  const [chatModel] = useChatModel();
  const [translateModel] = useTranslateModel();
  return provider ?? (isChatGPTModel(chatModel) && isChatGPTModel(translateModel) ? 'chatgpt' : 'openrouter-api-key');
};
