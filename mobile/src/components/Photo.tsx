// Every member photo in the app (performance audit, 20 Dec). Kept on the phone between launches, named by its file
// rather than its signed link, so a photo already seen opens straight from the phone after a restart. Same look as
// before: fills its frame and crops the same way ('cover' unless told otherwise), no fade.
import { Image, type ImageLoadEventData, type ImageStyle } from 'expo-image';
import type { StyleProp } from 'react-native';
import { photoCacheKey } from '../../../lib/photoKey';
import { imageTimer } from '../lib/perf';

type Props = {
  uri: string;
  style?: StyleProp<ImageStyle>;
  resizeMode?: 'cover' | 'contain';
  accessibilityLabel?: string;
  perfLabel?: string;   // test build only: logs load time and whether it came from the phone
  onLoad?: (e: ImageLoadEventData) => void;
  onError?: () => void; // the photo couldn't be shown (expired link, removed file, no signal and not on the phone)
};

export default function Photo({ uri, style, resizeMode = 'cover', accessibilityLabel, perfLabel, onLoad, onError }: Props) {
  const timer = perfLabel ? imageTimer(perfLabel) : undefined;
  return (
    <Image source={{ uri, cacheKey: photoCacheKey(uri) }} cachePolicy="memory-disk" contentFit={resizeMode} transition={0}
      style={style} accessible={!!accessibilityLabel} accessibilityLabel={accessibilityLabel}
      onLoadStart={timer?.onLoadStart}
      onLoad={(e) => { timer?.onLoad?.(e); onLoad?.(e); }} onError={onError ? () => onError() : undefined} />
  );
}

/** A photo's width ÷ height, read through the same phone cache (so measuring a photo also stores it for showing,
 *  instead of a second download). Decoded small to save memory; the shape is the same. 0 if it can't be read. */
export function photoShape(uri: string): Promise<number> {
  return Image.loadAsync({ uri, cacheKey: photoCacheKey(uri) }, { maxWidth: 320, maxHeight: 320 })
    .then((r) => (r.width && r.height ? r.width / r.height : 0), () => 0);
}
