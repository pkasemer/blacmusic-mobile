import { Modal, Platform, Pressable, ScrollView, StyleSheet, View, type AlertButton } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';
import { useDialogStore } from '@/utils/alert';
import { Text } from './Text';

const ROW = 52;

/** Alerts and menus on Android, drawn as iPhone draws them. Mount once, at the root. */
export function AndroidDialogs() {
  const dialog = useDialogStore((s) => s.waiting[0]);
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  if (Platform.OS !== 'android' || !dialog) return null;

  const close = () => useDialogStore.setState((s) => ({ waiting: s.waiting.slice(1) }));
  const press = (button?: AlertButton) => {
    close();
    button?.onPress?.();
  };
  const cancel = dialog.buttons.find((b) => b.style === 'cancel');
  const others = dialog.buttons.filter((b) => b !== cancel);
  const menu = dialog.kind === 'menu';

  /** The back button, or a tap outside a menu. */
  const back = () => {
    if (cancel) press(cancel);
    else if (dialog.options?.cancelable) {
      close();
      dialog.options.onDismiss?.();
    } else if (dialog.buttons.length === 1) press(dialog.buttons[0]);
  };

  const card = { backgroundColor: isDark ? '#2C2C2E' : '#F7F7F7', borderRadius: 14, overflow: 'hidden' as const };
  const line = { borderColor: colors.borderStrong };

  const row = (button: AlertButton, i: number, beside = false) => (
    <Pressable
      key={`${button.text}-${i}`}
      onPress={() => press(button)}
      accessibilityRole="button"
      style={({ pressed }) => ({
        flex: beside ? 1 : undefined,
        minHeight: ROW,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 12,
        paddingVertical: 8,
        ...line,
        borderTopWidth: StyleSheet.hairlineWidth,
        borderLeftWidth: beside && i > 0 ? StyleSheet.hairlineWidth : 0,
        backgroundColor: pressed ? colors.surfaceAlt : 'transparent',
      })}
    >
      <Text
        variant={button.style === 'cancel' ? 'headline' : 'body'}
        color={button.style === 'destructive' ? undefined : 'accent'}
        style={[{ fontSize: 17, textAlign: 'center' }, button.style === 'destructive' ? { color: '#FF453A' } : null]}
      >
        {button.text ?? 'OK'}
      </Text>
    </Pressable>
  );

  const heading =
    dialog.title || dialog.message ? (
      <View style={{ alignItems: 'center', gap: 4, paddingHorizontal: 16, paddingVertical: menu ? 14 : 20 }}>
        {dialog.title ? (
          <Text variant="headline" style={{ textAlign: 'center' }}>
            {dialog.title}
          </Text>
        ) : null}
        {dialog.message ? (
          <Text variant="caption" color={menu ? 'textSecondary' : 'text'} style={{ textAlign: 'center' }}>
            {dialog.message}
          </Text>
        ) : null}
      </View>
    ) : null;

  // Two buttons sit side by side with Cancel on the left; more are stacked with Cancel last.
  const pair = !menu && dialog.buttons.length === 2;

  return (
    <Modal visible transparent animationType={menu ? 'slide' : 'fade'} statusBarTranslucent navigationBarTranslucent onRequestClose={back}>
      <View
        style={{
          flex: 1,
          backgroundColor: 'rgba(0,0,0,0.45)',
          justifyContent: menu ? 'flex-end' : 'center',
          alignItems: menu ? 'stretch' : 'center',
          paddingHorizontal: menu ? 8 : 0,
          paddingTop: insets.top + 8,
          paddingBottom: insets.bottom + 8,
          gap: 8,
        }}
      >
        {menu ? <Pressable style={{ flex: 1 }} onPress={back} accessibilityRole="button" accessibilityLabel="Close" /> : null}
        <View style={[card, { width: menu ? undefined : 280, maxHeight: '75%' }]}>
          {heading}
          {pair ? (
            <View style={{ flexDirection: 'row' }}>{(cancel ? [cancel, ...others] : others).map((b, i) => row(b, i, true))}</View>
          ) : (
            <ScrollView style={{ flexGrow: 0 }}>
              {others.map((b, i) => row(b, i))}
              {!menu && cancel ? row(cancel, others.length) : null}
            </ScrollView>
          )}
        </View>
        {menu && cancel ? <View style={card}>{row(cancel, 0)}</View> : null}
      </View>
    </Modal>
  );
}
