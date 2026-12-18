// Where the app keeps the sign-in session: encrypted at rest (board D4, required before the App Store).
// On the web preview there is no keystore, so it falls back to ordinary storage there only.
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { getRandomBytes } from 'expo-crypto';
import { Platform } from 'react-native';
import { decryptWith, encryptWith, isLegacyPlain, keyToHex } from './sessionCrypto';

const keyName = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, '_') + '.key';   // keystore names allow only these

const encrypted = {
  async getItem(name: string): Promise<string | null> {
    const stored = await AsyncStorage.getItem(name);
    if (!stored) return null;
    const keyHex = await SecureStore.getItemAsync(keyName(name));
    if (!keyHex) {
      if (!isLegacyPlain(stored)) return null;             // encrypted but the key is gone: treat as signed out
      await encrypted.setItem(name, stored);                     // migrate a session saved before encryption
      return stored;
    }
    try { return decryptWith(keyHex, stored); } catch { return null; }
  },
  async setItem(name: string, value: string): Promise<void> {
    const key = getRandomBytes(32);
    const data = encryptWith(key, value);
    await SecureStore.setItemAsync(keyName(name), keyToHex(key));
    await AsyncStorage.setItem(name, data);
  },
  async removeItem(name: string): Promise<void> {
    await AsyncStorage.removeItem(name);
    await SecureStore.deleteItemAsync(keyName(name));
  },
};
export const secureSessionStorage = Platform.OS === 'web' ? AsyncStorage : encrypted;
