/**
 * The look of the app's bottom-sheet menus, the same on iPhone and Android: rows of one height in rounded groups, every
 * icon in one column and every name in the next, with a short value or an arrow at the end.
 */
import { type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type TextStyle } from 'react-native';
import { Check, ChevronRight } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { Text } from './Text';

const ROW = 52;
const PAD = 16;
const ICON = 24;
const GAP = 14;

/** Android pads text unevenly above and below, which throws names off the middle of their row. */
export const CENTRED: TextStyle = { includeFontPadding: false, textAlignVertical: 'center' };

/** Rows that belong together, with a hairline between them. */
export function MenuGroup({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ marginHorizontal: PAD, borderRadius: 14, borderCurve: 'continuous', overflow: 'hidden', backgroundColor: colors.surfaceAlt }}>
      {/* Every row draws a line above itself; the first one's is moved out of sight. */}
      <View style={{ marginTop: -StyleSheet.hairlineWidth }}>{children}</View>
    </View>
  );
}

export function MenuRow({
  icon,
  label,
  value,
  onPress,
  disabled,
  danger,
  opens,
  hint,
  selected,
  ticked,
}: {
  /** Ends the row in a tick: this is the choice in force. */
  ticked?: boolean;
  icon: ReactNode;
  label: string;
  /** A few words at the end of the row, such as the album's name. */
  value?: string;
  onPress: () => void;
  disabled?: boolean;
  danger?: boolean;
  /** The row leads to another page or sheet: it ends in an arrow. */
  opens?: boolean;
  /** Said by screen readers instead of the label and value. */
  hint?: string;
  selected?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={hint ?? (value ? `${label}. ${value}` : label)}
      accessibilityState={{ disabled: !!disabled, selected: !!selected }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        gap: GAP,
        height: ROW,
        paddingHorizontal: PAD,
        backgroundColor: pressed ? colors.border : 'transparent',
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: PAD + ICON + GAP, right: 0, height: StyleSheet.hairlineWidth, backgroundColor: colors.borderStrong }} />
      <View style={{ width: ICON, height: ICON, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <Text variant="body" numberOfLines={1} style={{ ...CENTRED, flexShrink: 0, maxWidth: '75%', fontSize: 16, color: danger ? colors.danger : colors.text }}>
        {label}
      </Text>
      <Text variant="caption" color="textSecondary" numberOfLines={1} style={{ ...CENTRED, flex: 1, textAlign: 'right', fontSize: 13.5 }}>
        {value ?? ''}
      </Text>
      {ticked ? <Check size={18} color={colors.accent} strokeWidth={2.8} /> : null}
      {opens ? <ChevronRight size={18} color={colors.textTertiary} style={{ marginLeft: -6, marginRight: -4 }} /> : null}
    </Pressable>
  );
}

/** The things done most, side by side above the rows: an icon over one word. */
export function QuickAction({ icon, label, hint, onPress, disabled, active }: { icon: ReactNode; label: string; hint: string; onPress: () => void; disabled?: boolean; active?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={hint}
      accessibilityState={{ disabled: !!disabled, selected: !!active }}
      style={({ pressed }) => ({
        flex: 1,
        height: 68,
        borderRadius: 14,
        borderCurve: 'continuous',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        backgroundColor: pressed ? colors.border : colors.surfaceAlt,
        opacity: disabled ? 0.4 : 1,
      })}
    >
      <View style={{ height: 22, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>
      <Text variant="caption" color={active ? 'accent' : 'text'} numberOfLines={1} style={{ ...CENTRED, paddingHorizontal: 4 }}>
        {label}
      </Text>
    </Pressable>
  );
}
