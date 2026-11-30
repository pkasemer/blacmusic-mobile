import { useContext } from 'react';
import { StyleSheet, Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';
import { fontStyle, withFontFile } from '@/theme/fonts';
import { useTheme, type Colors } from '@/theme';
import { InkContext } from '@/theme/ink';

/** The type scale. Large titles are set a little tighter, as DM Sans asks at size; small capitals a little looser. */
const variants = {
  display: { ...fontStyle('700'), fontSize: 32, lineHeight: 40, letterSpacing: -0.6 },
  title: { ...fontStyle('700'), fontSize: 22, lineHeight: 29, letterSpacing: -0.3 },
  headline: { ...fontStyle('600'), fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  body: { ...fontStyle('400'), fontSize: 15, lineHeight: 22 },
  bodyStrong: { ...fontStyle('600'), fontSize: 15, lineHeight: 22 },
  caption: { ...fontStyle('500'), fontSize: 12.5, lineHeight: 17 },
  label: {
    ...fontStyle('700'),
    fontSize: 11,
    lineHeight: 15,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
} satisfies Record<string, TextStyle>;

export type TextVariant = keyof typeof variants;

interface Props extends RNTextProps {
  variant?: TextVariant;
  color?: keyof Colors;
}

export function Text({ variant = 'body', color = 'text', style, ...rest }: Props) {
  const { colors } = useTheme();
  const ink = useContext(InkContext);
  // On a coloured backdrop, swap the theme greys for ink that has enough contrast there.
  const resolved =
    ink && color === 'text'
      ? ink.primary
      : ink && color === 'textSecondary'
        ? ink.secondary
        : ink && color === 'textTertiary'
          ? ink.tertiary
          : ink && color === 'accent'
            ? ink.accent
            : colors[color];
  // A `fontWeight` asked for anywhere becomes the DM Sans file of that weight.
  return <RNText {...rest} style={withFontFile(StyleSheet.flatten([variants[variant], { color: resolved }, style]) as TextStyle)} />;
}
