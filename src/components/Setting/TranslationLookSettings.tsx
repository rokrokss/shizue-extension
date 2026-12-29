import { FoldRow, Group, PickRow, Row } from '@/components/Parts/Rows';
import Pick, { type PickOption } from '@/components/Parts/Pick';
import { SANS } from '@/config/antdTheme';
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

// Behind "More": what is picked less often, a little or more of it than the page has.
const MORE = [
  { of: 'weight', label: 'Weight', picks: { Bolder: 100, Bold: 300 } },
  { of: 'lineHeight', label: 'LineHeight', picks: { Wider: 115, Wide: 130 } },
  { of: 'letterSpacing', label: 'LetterSpacing', picks: { Wider: 5, Wide: 10 } },
] as const;

type ColorChoice = 'page' | 'mint' | 'own';
const GENERIC = ['sans-serif', 'serif'];

// How translations on a page look, over a preview of it. A pick is saved at once; a color being
// chosen after a 500 ms pause, or when the row is folded.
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

  // The fonts on this computer. Firefox and Safari don't tell them.
  const [fonts, setFonts] = useState<PickOption<string>[]>([]);
  useEffect(() => {
    void chrome.fontSettings
      ?.getFontList()
      .then((list) =>
        setFonts(
          list
            .map(({ fontId, displayName }) => ({ value: fontId, label: displayName, desc: fontId }))
            .sort((a, b) => a.label.localeCompare(b.label))
        )
      );
  }, []);

  const change = (next: TranslationLook, later = false) => {
    setLook(next);
    pending.current = next;
    clearTimeout(saveTimer.current);
    if (later) saveTimer.current = setTimeout(saveNow, 500);
    else saveNow();
  };

  const {
    opacity = DEFAULT_TRANSLATION_OPACITY,
    size = 100,
    color,
    font,
    weight,
    lineHeight = 100,
    letterSpacing,
  } = look;
  const colorChoice: ColorChoice = !color ? 'page' : color === 'mint' ? 'mint' : 'own';
  const changed = Object.values(look).some((value) => value !== undefined);
  const { ink, surface } = VALUES[theme];

  return (
    <>
      {/* As on a page: a sentence in another language and its translation under it. */}
      <p>
        <span className="sz:block sz:px-[14px] sz:py-[12px] sz:border sz:border-line sz:rounded-[8px] sz:bg-surface">
          <span className="sz:block">{t('settings.translationLookOriginal')}</span>
          <span
            className="sz:block"
            style={{
              opacity: opacity / 100,
              fontSize: `${size}%`,
              lineHeight: (1.5 * lineHeight) / 100,
              color: color && readableColor(color, ink, surface),
              fontFamily: font && fontFamily(font, SANS),
              fontWeight: weight && 400 + weight,
              letterSpacing: letterSpacing && `${letterSpacing / 100}em`,
            }}
          >
            {t('settings.translationLookSample')}
          </span>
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
        <PickRow
          label={t('settings.translationLookFont')}
          value={font ?? 'page'}
          options={[
            { value: 'page', label: t('settings.translationLookPage') },
            { value: 'sans-serif', label: t('settings.translationLookFontSans') },
            { value: 'serif', label: t('settings.translationLookFontSerif') },
            ...fonts,
            // Picked on another computer, or not installed any more.
            ...(font && !GENERIC.includes(font) && !fonts.some(({ value }) => value === font)
              ? [{ value: font, label: font }]
              : []),
          ]}
          search={fonts.length > 0 ? t('settings.translationLookFontSearch') : undefined}
          onChange={(value) => change({ ...look, font: value === 'page' ? undefined : value })}
        />
        <FoldRow label={t('settings.translationLookMore')}>
          <Group>
            {MORE.map(({ of, label, picks }) => (
              <PickRow
                key={of}
                label={t(`settings.translationLook${label}`)}
                info={of === 'weight' ? t('settings.translationLookWeightHint') : undefined}
                value={String(look[of] ?? 'page')}
                options={[
                  { value: 'page', label: t('settings.translationLookPage') },
                  ...Object.entries(picks).map(([name, value]) => ({
                    value: String(value),
                    label: t(`settings.translationLook${name}`),
                  })),
                ]}
                onChange={(value) =>
                  change({ ...look, [of]: value === 'page' ? undefined : Number(value) })
                }
              />
            ))}
          </Group>
        </FoldRow>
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
