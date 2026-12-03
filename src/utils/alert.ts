import { Alert as NativeAlert, Platform, type AlertButton, type AlertOptions } from 'react-native';
import { create } from 'zustand';

/** A question waiting to be shown by `AndroidDialogs`: an alert in the middle, or a menu at the bottom. */
export interface Dialog {
  kind: 'alert' | 'menu';
  title: string;
  message?: string;
  buttons: AlertButton[];
  options?: AlertOptions;
}

export const useDialogStore = create<{ waiting: Dialog[] }>(() => ({ waiting: [] }));

export function showDialog(dialog: Dialog) {
  useDialogStore.setState((s) => ({ waiting: [...s.waiting, dialog] }));
}

/**
 * Use this in place of React Native's `Alert`. iPhone shows the system's own alert; Android shows the app's drawing of
 * it, so both look alike and no buttons are lost (Android's own dialog keeps only three).
 */
export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions) {
    if (Platform.OS !== 'android') {
      NativeAlert.alert(title, message, buttons, options);
      return;
    }
    showDialog({ kind: 'alert', title, message, buttons: buttons?.length ? buttons : [{ text: 'OK' }], options });
  },
};
