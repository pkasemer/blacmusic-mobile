/**
 * DM Sans (Colophon Foundry and others, SIL Open Font License), the same on iPhone and Android. Only the weights the
 * app uses are bundled.
 */
import { DMSans_400Regular } from '@expo-google-fonts/dm-sans/400Regular';
import { DMSans_500Medium } from '@expo-google-fonts/dm-sans/500Medium';
import { DMSans_600SemiBold } from '@expo-google-fonts/dm-sans/600SemiBold';
import { DMSans_700Bold } from '@expo-google-fonts/dm-sans/700Bold';
import { DMSans_800ExtraBold } from '@expo-google-fonts/dm-sans/800ExtraBold';
import type { TextStyle } from 'react-native';
import { FONT_FAMILIES, type FontWeight } from './fontWeights';

export { FONT_FAMILIES, withFontFile, type FontWeight } from './fontWeights';

/** Feed this to `useFonts`. */
export const fontSources = {
  [FONT_FAMILIES['400']]: DMSans_400Regular,
  [FONT_FAMILIES['500']]: DMSans_500Medium,
  [FONT_FAMILIES['600']]: DMSans_600SemiBold,
  [FONT_FAMILIES['700']]: DMSans_700Bold,
  [FONT_FAMILIES['800']]: DMSans_800ExtraBold,
};

/** The style for text of a weight, for text boxes and anything else that is not the app's `Text`. */
export const fontStyle = (weight: FontWeight): Pick<TextStyle, 'fontFamily'> => ({ fontFamily: FONT_FAMILIES[weight] });

/** For the titles of the system's own navigation headers. */
export const HEADER_TITLE_STYLE = { fontFamily: FONT_FAMILIES['600'] } as const;
