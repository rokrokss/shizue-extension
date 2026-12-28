import { Group, PickRow, Row } from '@/components/Parts/Rows';
import Pick from '@/components/Parts/Pick';
import { VALUES } from '@/config/values';
import { useThemeValue, useTranslationLook } from '@/hooks/layout';
import {
  DEFAULT_TRANSLATION_OPACITY,
  fontFamily,
  readableColor,
  type TranslationLook,
} from '@/lib/translationLook';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

const percents = (values: number[]) =>
  values.map((value) => ({ value: String(value), label: `${value}%` }));
const OPACITIES = percents([50, 60, 70, 80, 90, 100]);
const SIZES = percents([80, 90, 100, 110, 120, 130, 150]);

type ColorChoice = 'page' | 'mint' | 'own';
type FontChoice = 'page' | 'sans-serif' | 'serif' | 'named';

// How translations on a page look, over a preview of it. A pick is saved at once; a color being
// chosen and a font's name being typed after a 500 ms pause, or when the row is folded.
export default function TranslationLookSettings() {
  const { t } = useTranslation();
  const theme = useThemeValue();
  const [saved, save] = useTranslationLook();
  const [look, setLook] = useState(saved);
  const pending = useRef<TranslationLook | null>(null);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const saveNow = () => {
    clearTimeout(saveTimer.current);
    if (pending.current) void save(pending.current);
    pending.current = null;
  };
  useEffect(() => saveNow, []);

  const change = (next: TranslationLook, later = false) => {
    setLook(next);
    pending.current = next;
    clearTimeout(saveTimer.current);
    if (later) saveTimer.current = setTimeout(saveNow, 500);
    else saveNow();
  };

  const { opacity = DEFAULT_TRANSLATION_OPACITY, size = 100, color, font } = look;
  const colorChoice: ColorChoice = !color ? 'page' : color === 'mint' ? 'mint' : 'own';
  const fontChoice: FontChoice =
    font === undefined ? 'page' : font === 'sans-serif' || font === 'serif' ? font : 'named';
  const changed = Object.values(look).some((value) => value !== undefined);
  const { ink, surface } = VALUES[theme];

  return (
    <>
      <p>
        <span className="sz:block">{t('settings.translationLookOriginal')}</span>
        <span
          className="sz:block"
          style={{
            opacity: opacity / 100,
            fontSize: `${size}%`,
            lineHeight: 1.5,
            color: color && readableColor(color, ink, surface),
            fontFamily: font && fontFamily(font, 'inherit'),
          }}
        >
          {t('settings.translationLookSample')}
        </span>
      </p>
      <Group>
        <PickRow
          label={t('settings.translationLookOpacity')}
          info={t('settings.translationLookOpacityHint')}
          value={String(opacity)}
          options={OPACITIES}
          onChange={(value) =>
            change({
              ...look,
              opacity: Number(value) === DEFAULT_TRANSLATION_OPACITY ? undefined : Number(value),
            })
          }
        />
        <PickRow
          label={t('settings.translationLookSize')}
          value={String(size)}
          options={SIZES}
          onChange={(value) =>
            change({ ...look, size: value === '100' ? undefined : Number(value) })
          }
        />
        <Row
          label={t('settings.translationLookColor')}
          info={t('settings.translationLookColorHint')}
          first
        >
          <span className="sz:flex sz:items-center sz:gap-[8px]">
            {colorChoice === 'own' ? (
              <input
                type="color"
                value={color}
                aria-label={t('settings.translationLookColorOwn')}
                onChange={(e) => change({ ...look, color: e.target.value }, true)}
                onBlur={saveNow}
                className="sz:w-[24px] sz:h-[24px] sz:p-0 sz:rounded-[4px] sz:border sz:border-edge sz:bg-surface sz:overflow-hidden sz:cursor-pointer sz:[&::-webkit-color-swatch-wrapper]:p-0 sz:[&::-webkit-color-swatch]:border-0"
              />
            ) : null}
            <Pick<ColorChoice>
              label={t('settings.translationLookColor')}
              value={colorChoice}
              options={[
                { value: 'page', label: t('settings.translationLookPage') },
                { value: 'mint', label: t('settings.translationLookColorMint') },
                { value: 'own', label: t('settings.translationLookColorOwn') },
              ]}
              onChange={(value) =>
                change({
                  ...look,
                  color:
                    value === 'page' ? undefined : value === 'mint' ? 'mint' : VALUES.light.action,
                })
              }
            />
          </span>
        </Row>
        <PickRow<FontChoice>
          label={t('settings.translationLookFont')}
          value={fontChoice}
          options={[
            { value: 'page', label: t('settings.translationLookPage') },
            { value: 'sans-serif', label: t('settings.translationLookFontSans') },
            { value: 'serif', label: t('settings.translationLookFontSerif') },
            { value: 'named', label: t('settings.translationLookFontNamed') },
          ]}
          onChange={(value) =>
            change({ ...look, font: value === 'page' ? undefined : value === 'named' ? '' : value })
          }
        />
        {fontChoice === 'named' ? (
          <div>
            <input
              value={font}
              aria-label={t('settings.translationLookFontName')}
              placeholder={t('settings.translationLookFontName')}
              onChange={(e) => change({ ...look, font: e.target.value }, true)}
              onBlur={saveNow}
              className="sz-typed"
            />
          </div>
        ) : null}
      </Group>
      {changed ? (
        <div className="sz-ends">
          <button type="button" className="sz-quiet" onClick={() => change({})}>
            {t('settings.translationLookReset')}
          </button>
        </div>
      ) : null}
    </>
  );
}
