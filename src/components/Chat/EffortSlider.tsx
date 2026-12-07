import { BASE_REASONING_EFFORTS, type ReasoningEffort } from '@/lib/reasoning';
import { useTranslation } from 'react-i18next';

// How hard the model thinks: a dot for each of the model's efforts and a knob on the chosen one,
// which alone is named. For a model that takes none the base ones are shown, off.
const EffortSlider = ({
  effort,
  efforts,
  onEffort,
}: {
  effort: ReasoningEffort;
  efforts: ReasoningEffort[];
  onEffort: (effort: ReasoningEffort) => void;
}) => {
  const { t } = useTranslation();
  const supported = efforts.length > 0;
  const stops = supported ? efforts : BASE_REASONING_EFFORTS;
  const index = Math.max(0, stops.indexOf(effort));
  const at = (stop: number) => `${stops.length > 1 ? (stop / (stops.length - 1)) * 100 : 0}%`;
  // The stop nearest the pointer.
  const pickAt = (track: HTMLElement, clientX: number) => {
    const { left, width } = track.getBoundingClientRect();
    const nearest = Math.round(((clientX - left) / Math.max(1, width)) * (stops.length - 1));
    const next = stops[Math.min(stops.length - 1, Math.max(0, nearest))];
    if (next !== effort) onEffort(next);
  };

  return (
    <div className={`sz-effort sz:px-[10px] sz:pt-[6px] sz:pb-[8px] ${supported ? '' : 'sz:opacity-50'}`}>
      <div className="sz:flex sz:items-baseline sz:justify-between sz:gap-[8px]">
        <span className="sz:text-[12px] sz:leading-[16px] sz:font-medium sz:text-muted">{t('chat.reasoningEffort')}</span>
        {supported ? <span className="sz:text-action">{t(`chat.reasoningEffort_${effort}`)}</span> : null}
      </div>
      {supported ? null : <div className="sz-small">{t('chat.reasoningEffortNotSupported')}</div>}
      <div
        role="radiogroup"
        aria-label={t('chat.reasoningEffort')}
        onKeyDown={(e) => {
          const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key];
          if (!supported || !step) return;
          e.preventDefault();
          const next = stops[index + step];
          if (!next) return;
          onEffort(next);
          e.currentTarget.querySelectorAll('button')[index + step].focus();
        }}
        className={`sz-slide ${supported ? 'sz:cursor-pointer' : 'sz:cursor-not-allowed'}`}
        onPointerDown={(e) => supported && pickAt(e.currentTarget.firstElementChild as HTMLElement, e.clientX)}
        onPointerMove={(e) =>
          supported && e.buttons === 1 && pickAt(e.currentTarget.firstElementChild as HTMLElement, e.clientX)
        }
      >
        <div className="sz-slide-track">
          <span aria-hidden className="sz-slide-past" style={{ width: at(index) }} />
          {stops.map((stop, i) => (
            <button
              key={stop}
              type="button"
              role="radio"
              aria-checked={stop === effort}
              aria-label={t(`chat.reasoningEffort_${stop}`)}
              title={t(`chat.reasoningEffort_${stop}`)}
              disabled={!supported}
              onClick={() => onEffort(stop)}
              className={i < index ? 'sz-slide-done' : undefined}
              style={{ left: at(i) }}
            />
          ))}
          <span aria-hidden className="sz-slide-knob" style={{ left: at(index) }} />
        </div>
      </div>
    </div>
  );
};

export default EffortSlider;
