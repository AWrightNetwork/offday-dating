// The photos kept on the phone (approved 20 Dec: expo-image memory and disk cache, so a photo seen once opens from the
// phone after a restart). They are other members' photos, seen while signed in, so they belong to that session:
// signing out or deleting the account removes them from the phone, and the next person to sign in starts empty.
import { Image } from 'expo-image';

/** Remove every cached photo from this phone (memory and disk). Best effort; never throws. */
export async function forgetPhotosOnPhone(): Promise<void> {
  await Promise.all([
    Image.clearMemoryCache().catch(() => false),
    Image.clearDiskCache().catch(() => false),
  ]);
}
