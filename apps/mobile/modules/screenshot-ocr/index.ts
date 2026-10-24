import { requireNativeModule } from 'expo';
import type { OcrLine } from '@bankingbook/core';

interface ScreenshotOcrNative {
  recognize(uri: string): Promise<{ width: number; height: number; lines: OcrLine[] }>;
}

const native = requireNativeModule<ScreenshotOcrNative>('ScreenshotOcr');

/** Read the text in an image on the device (Apple Vision / ML Kit). */
export function recognizeText(uri: string) {
  return native.recognize(uri);
}
