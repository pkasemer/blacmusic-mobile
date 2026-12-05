/** Telling someone their account is suspended, and where to read why and ask for it to be looked at again. */
import * as WebBrowser from 'expo-web-browser';
import { API_URL } from '@/api/blac/config';
import { useBanStore } from '@/store/banStore';
import { Alert } from '@/utils/alert';
import { appealUrlOf } from './sessionRules';

/** Without a link of the account's own, the Blac website, where a message can be sent to the team. */
const WEBSITE = API_URL ?? 'https://blacmusic.pkasemer.com';

export const appealLabel = (appealUrl: string | null) => (appealUrl ? 'See why and appeal' : 'Contact Blac');

export function openAppeal(appealUrl: string | null) {
  WebBrowser.openBrowserAsync(appealUrl ?? WEBSITE).catch(() => {});
}

/** `details` are the server's with its refusal. `signedOut`: the app had them signed in and has just ended that. */
export function announceBan(details: unknown, signedOut: boolean) {
  const appealUrl = appealUrlOf(details);
  useBanStore.getState().show(appealUrl);
  Alert.alert(
    'Account suspended',
    signedOut
      ? 'Your account has been suspended, so you have been signed out and your downloads removed from this phone.'
      : 'This account has been suspended.',
    [
      { text: 'Close', style: 'cancel' },
      { text: appealLabel(appealUrl), onPress: () => openAppeal(appealUrl) },
    ],
  );
}
