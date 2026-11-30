import type { TextStyle } from 'react-native';

/**
 * The app's font is DM Sans, one file for each weight. React Native cannot make a font of its own bolder reliably
 * (iPhone keeps the same file, Android fakes it), so a weight always means choosing the file for it.
 */
export const FONT_FAMILIES = {
  '400': 'DMSans-Regular',
  '500': 'DMSans-Medium',
  '600': 'DMSans-SemiBold',
  '700': 'DMSans-Bold',
  '800': 'DMSans-ExtraBold',
} as const;

export type FontWeight = keyof typeof FONT_FAMILIES;

/** The weight there is a file for, for any weight a style may ask. */
export function nearestWeight(weight: string | number): FontWeight {
  if (weight === 'bold') return '700';
  const n = Number(weight);
  if (!Number.isFinite(n) || n <= 400) return '400';
  return String(Math.min(800, Math.round(n / 100) * 100)) as FontWeight;
}

/** A text style with any `fontWeight` turned into the DM Sans file of that weight. */
export function withFontFile(style: TextStyle): TextStyle {
  if (style.fontWeight === undefined) return style;
  const { fontWeight, ...rest } = style;
  return { ...rest, fontFamily: FONT_FAMILIES[nearestWeight(fontWeight)] };
}
