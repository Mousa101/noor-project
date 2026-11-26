import * as Keychain from 'react-native-keychain';

const SERVICE = 'app.noor.mobile.session';

/**
 * The mobile refresh token lives in the Android Keystore-backed keychain (AUTHENTICATION §3).
 * Access tokens are never persisted; they are kept in memory only.
 */
export const secureStore = {
  async saveRefreshToken(userId: string, refreshToken: string): Promise<void> {
    await Keychain.setGenericPassword(userId, refreshToken, {
      service: SERVICE,
      accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
    });
  },

  async readRefreshToken(): Promise<{ userId: string; refreshToken: string } | null> {
    const credentials = await Keychain.getGenericPassword({ service: SERVICE });
    return credentials ? { userId: credentials.username, refreshToken: credentials.password } : null;
  },

  async clear(): Promise<void> {
    await Keychain.resetGenericPassword({ service: SERVICE });
  },
};
