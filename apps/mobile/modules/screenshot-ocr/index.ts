import { requireOptionalNativeModule } from 'expo';
import type { OcrLine } from '@bankingbook/core';

interface ScreenshotOcrNative {
  recognize(uri: string): Promise<{ width: number; height: number; lines: OcrLine[] }>;
}

// Optional: missing in Expo Go, on web, and in builds made before this module existed.
const native = requireOptionalNativeModule<ScreenshotOcrNative>('ScreenshotOcr');

export const isScreenshotOcrAvailable = native != null;

/** Read the text in an image on the device (Apple Vision / ML Kit). */
export function recognizeText(uri: string) {
  if (!native) {
    throw new Error('Screenshot import needs the latest version of the app.');
  }
  return native.recognize(uri);
}
