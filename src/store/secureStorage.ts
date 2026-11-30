import AsyncStorage from '@react-native-async-storage/async-storage';
import { requireOptionalNativeModule } from 'expo';
import { createJSONStorage, type StateStorage } from 'zustand/middleware';

/**
 * Storage for sign-in tokens: the system keychain (iOS) or keystore (Android) through `expo-secure-store`.
 *
 * `expo-secure-store` has a native part. It is loaded inside a try/catch so a development build that
 * was made before it was added keeps working: tokens then fall back to ordinary storage until the app
 * is rebuilt.
 */
type SecureStoreModule = typeof import('expo-secure-store');

// Asked whether the build has it, not tried out: a read that fails (a locked iPhone, say) must not move the app to the
// other storage, where there is no session to find and the listener looks signed out.
const SecureStore: SecureStoreModule | null = requireOptionalNativeModule('ExpoSecureStore')
  ? // eslint-disable-next-line @typescript-eslint/no-require-imports
    (require('expo-secure-store') as SecureStoreModule)
  : null;

/** Readable after the first unlock, so the app can be woken in the background while the phone is locked. */
const options = () => (SecureStore ? { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK } : undefined);
const RETRY_AFTER_MS = 400;

const secureState: StateStorage = {
  getItem: async (name) => {
    if (!SecureStore) return AsyncStorage.getItem(name);
    try {
      return await SecureStore.getItemAsync(name, options());
    } catch {
      // Tried once more; if it still cannot be read, the app opens signed out rather than staying on the splash.
      await new Promise((done) => setTimeout(done, RETRY_AFTER_MS));
      return SecureStore.getItemAsync(name, options()).catch(() => null);
    }
  },
  setItem: async (name, value) => {
    if (SecureStore) await SecureStore.setItemAsync(name, value, options());
    else await AsyncStorage.setItem(name, value);
  },
  removeItem: async (name) => {
    if (SecureStore) await SecureStore.deleteItemAsync(name, options());
    else await AsyncStorage.removeItem(name);
  },
};

export const secureStorage = createJSONStorage(() => secureState);
