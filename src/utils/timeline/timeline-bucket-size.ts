/** Bucket size in milliseconds that is applied if the entered one is not a number greater than 0. */
export const DEFAULT_BUCKET_SIZE_MS = 10000;

/** Bucket sizes that the runtime chart offers to choose from. Any other one can be entered in milliseconds. */
export const BUCKET_SIZE_PRESETS: readonly { label: string; milliseconds: number }[] = [
  { label: '1 s', milliseconds: 1_000 },
  { label: '10 s', milliseconds: 10_000 },
  { label: '30 s', milliseconds: 30_000 },
  { label: '1 min', milliseconds: 60_000 },
  { label: '5 min', milliseconds: 300_000 },
  { label: '15 min', milliseconds: 900_000 },
  { label: '1 h', milliseconds: 3_600_000 },
];

/**
 * Whole milliseconds, as the bucket size is converted to a BigInt when reloading.
 * The input is free text while typing, so that it is only validated when it is applied.
 */
export function parseBucketSize(text: string): number {
  const parsed = Number(text.trim());
  return Number.isFinite(parsed) && parsed > 0 ? Math.max(1, Math.round(parsed)) : DEFAULT_BUCKET_SIZE_MS;
}
