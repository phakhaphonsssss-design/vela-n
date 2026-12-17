// Adaptive JPEG compression ladder (sync-v2 Fix-4). Pure: the canvas encode is passed in.
// Photos over CLOUD_LIMITS.MAX_PHOTO_DATA_URL_LENGTH (250,000) are dropped by the sanitizer and
// firestore.rules (260,000), so every saved photo must fit PHOTO_TARGET_DATA_URL_LENGTH.

export const PHOTO_TARGET_DATA_URL_LENGTH = 245_000;

/** Tried in order until the result fits: lower quality first, then a smaller long edge, then a last resort. */
export const PHOTO_COMPRESSION_STEPS: ReadonlyArray<{ maxDim: number; quality: number }> = [
  { maxDim: 960, quality: 0.76 },
  { maxDim: 960, quality: 0.62 },
  { maxDim: 960, quality: 0.48 },
  { maxDim: 768, quality: 0.62 },
  { maxDim: 768, quality: 0.48 },
  { maxDim: 640, quality: 0.62 },
  { maxDim: 640, quality: 0.48 },
  { maxDim: 480, quality: 0.42 },
];

/** Fits the image's long edge into maxDim, keeping the aspect ratio (never upscales). */
export function fitWithin(width: number, height: number, maxDim: number): { w: number; h: number } {
  if (width <= maxDim && height <= maxDim) return { w: width, h: height };
  if (width > height) return { w: maxDim, h: Math.max(1, Math.round((height * maxDim) / width)) };
  return { w: Math.max(1, Math.round((width * maxDim) / height)), h: maxDim };
}

/**
 * Runs the ladder with `encode` and returns the first data URL within `limit`, or null if even the
 * last step is too big (the caller must say so instead of saving a photo the cloud would drop).
 */
export function compressToLimit(
  encode: (maxDim: number, quality: number) => string,
  limit: number = PHOTO_TARGET_DATA_URL_LENGTH
): string | null {
  for (const step of PHOTO_COMPRESSION_STEPS) {
    const dataUrl = encode(step.maxDim, step.quality);
    if (dataUrl.length <= limit) return dataUrl;
  }
  return null;
}
