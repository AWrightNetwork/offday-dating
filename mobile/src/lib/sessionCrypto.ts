// Pure helpers for the encrypted sign-in store (no React Native imports, so the unit tests can run them in Node).
// AES-256 in CTR mode with a fresh random key for every value written; the key lives in the phone's secure
// keystore (Keychain / Android Keystore), the encrypted value in ordinary app storage. This is the pattern Supabase
// documents for React Native, because the keystore can't hold a whole session on every phone.
import aesjs from 'aes-js';

export function encryptWith(key: Uint8Array, value: string): string {
  const ctr = new aesjs.ModeOfOperation.ctr(key, new aesjs.Counter(1));
  return aesjs.utils.hex.fromBytes(ctr.encrypt(aesjs.utils.utf8.toBytes(value)));
}
export function decryptWith(keyHex: string, encryptedHex: string): string {
  const ctr = new aesjs.ModeOfOperation.ctr(aesjs.utils.hex.toBytes(keyHex), new aesjs.Counter(1));
  return aesjs.utils.utf8.fromBytes(ctr.decrypt(aesjs.utils.hex.toBytes(encryptedHex)));
}
export const keyToHex = (key: Uint8Array) => aesjs.utils.hex.fromBytes(key);
/** A session saved before encryption was added: plain JSON. Read it once, then it is re-saved encrypted. */
export const isLegacyPlain = (stored: string) => stored.trimStart().startsWith('{');
