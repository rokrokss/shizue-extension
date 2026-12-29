import { VALUES } from '@/config/values';

// How translations on a page look (picked in components/Setting/TranslationLookSettings.tsx). What
// isn't picked stays as the page has it.
export type TranslationLook = {
  // In percent, beside the original. A translation shown alone is always full.
  opacity?: number;
  // In percent of the original's size.
  size?: number;
  // 'mint' or #rrggbb.
  color?: string;
  // 'sans-serif', 'serif' or the name of an installed font.
  font?: string;
  // Added to the original's weight, so a heading's translation stays heavier than a paragraph's.
  weight?: number;
  // In percent of the original's.
  lineHeight?: number;
  // Added to the original's, in hundredths of an em.
  letterSpacing?: number;
};

export const DEFAULT_TRANSLATION_OPACITY = 50;

// What a line height the page leaves to the browser counts as when lines are set further apart: it
// has no number, and fonts for Chinese, Japanese and Korean come to about this.
export const NORMAL_LINE_HEIGHT = 1.4;

type Rgb = [red: number, green: number, blue: number];

// Any CSS color as the browser draws it, with its alpha: pages write oklch() and color-mix() too.
let canvas: OffscreenCanvasRenderingContext2D | undefined;
const pixelOf = (color: string) => {
  canvas ??= new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!;
  canvas.clearRect(0, 0, 1, 1);
  canvas.fillStyle = color;
  canvas.fillRect(0, 0, 1, 1);
  const [red, green, blue, alpha] = canvas.getImageData(0, 0, 1, 1).data;
  return { rgb: [red, green, blue] as Rgb, alpha: alpha / 255 };
};

const luminance = (rgb: Rgb) => {
  const [red, green, blue] = rgb.map((channel) => {
    const part = channel / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
};

const contrast = (one: Rgb, other: Rgb) => {
  const [dark, light] = [luminance(one), luminance(other)].sort((a, b) => a - b);
  return (light + 0.05) / (dark + 0.05);
};

// WCAG's least for text.
const READABLE = 4.5;

// The picked color, moved toward the page's own text color as far as it takes to be read on what is
// behind it. Behind a picture that isn't known, and the text's color tells whether it is dark.
export const readableColor = (picked: string, text: string, behind?: string) => {
  const own = pixelOf(text).rgb;
  const ground: Rgb = behind
    ? pixelOf(behind).rgb
    : luminance(own) > 0.3
      ? [18, 18, 17]
      : [255, 255, 255];
  const mint = VALUES[luminance(ground) > 0.18 ? 'light' : 'dark'].action;
  const color = pixelOf(picked === 'mint' ? mint : picked).rgb;
  for (let share = 0; share < 1; share += 0.1) {
    const mixed = color.map((channel, i) =>
      Math.round(channel + (own[i] - channel) * share)
    ) as Rgb;
    if (contrast(mixed, ground) >= READABLE) return `rgb(${mixed.join(', ')})`;
  }
  return text;
};

// The color painted behind an element, unless a picture is.
export const colorBehind = (element: Element): string | undefined => {
  let at: Element | null = element;
  while (at) {
    const { backgroundColor, backgroundImage } = window.getComputedStyle(at);
    if (backgroundImage !== 'none') return undefined;
    if (pixelOf(backgroundColor).alpha > 0.5) return backgroundColor;
    const root: Node = at.getRootNode();
    at = at.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }
  return undefined;
};

// A font that isn't installed leaves the page's.
export const fontFamily = (font: string, pageFont: string) =>
  font === 'sans-serif' || font === 'serif' ? font : `"${font.replace(/["\\]/g, '')}", ${pageFont}`;
