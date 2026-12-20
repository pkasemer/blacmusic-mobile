import { Platform, Share } from 'react-native';
import { API_URL } from '@/api/blac/config';

/**
 * A web address, not the app's own `blacmusic://` link: chat apps don't make those tappable, and they lead nowhere on
 * a phone without Blac. The backend serves a page at each of these paths, which opens the app.
 */
const SITE = API_URL ?? 'https://blacmusic.pkasemer.com';

/** The link to share for a page of the app, such as `/album/<id>`. */
export const webLink = (path: string) => `${SITE}${path}`;

/**
 * Opens the system share sheet with a message and its link, the link once. iPhone adds `url` after the message by
 * itself, so it must not be in the message too; Android ignores `url`, so there the message has to carry it.
 */
export async function shareLink(message: string, url: string): Promise<void> {
  try {
    await Share.share(Platform.OS === 'ios' ? { message, url } : { message: `${message}\n${url}` });
  } catch {
    // The share sheet failing to open is not worth an error.
  }
}
