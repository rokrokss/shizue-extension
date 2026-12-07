import EffortSlider from '@/components/Chat/EffortSlider';
import Menu from '@/components/Parts/Menu';
import Value from '@/components/Parts/Value';
import type { ModelOption } from '@/hooks/models';
import type { ChatModel } from '@/lib/modelRegistry';
import type { ReasoningEffort } from '@/lib/reasoning';
import { useTranslation } from 'react-i18next';

// The chat model's name in the field, and the list it opens: the other models, and how hard the
// model thinks.
const ModelMenu = ({
  chatModel,
  chatModelOptions,
  onChatModel,
  reasoningEffort,
  reasoningEfforts,
  onReasoningEffort,
}: {
  chatModel: ChatModel;
  // The models usable now without changing the AI provider.
  chatModelOptions: ModelOption[];
  onChatModel: (model: ChatModel) => void;
  reasoningEffort: ReasoningEffort;
  // The chat model's efforts; none when it takes none.
  reasoningEfforts: ReasoningEffort[];
  onReasoningEffort: (effort: ReasoningEffort) => void;
}) => {
  const { t } = useTranslation();
  const current = chatModelOptions.find(({ value }) => value === chatModel);

  return (
    <Menu
      placement="topRight"
      className="sz-model-menu sz:w-[264px]"
      trigger={(open) => (
        <Value open={open} aria-label={`${t('settings.chatModel')}: ${current?.label ?? ''}`}>
          {current?.label ?? t('settings.chatModel')}
        </Value>
      )}
    >
      {(close) => (
        <>
          <div className="sz-label">{t('settings.chatModel')}</div>
          <div role="radiogroup" aria-label={t('settings.chatModel')} className="sz:max-h-[252px] sz:overflow-y-auto sz:[scrollbar-width:thin]">
            {chatModelOptions.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={value === chatModel}
                onClick={() => {
                  onChatModel(value);
                  close();
                }}
                className={`sz-item ${value === chatModel ? 'sz-item-picked' : ''}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="sz-apart" />
          <EffortSlider effort={reasoningEffort} efforts={reasoningEfforts} onEffort={onReasoningEffort} />
        </>
      )}
    </Menu>
  );
};

export default ModelMenu;
