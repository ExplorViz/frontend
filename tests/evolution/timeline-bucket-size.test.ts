import { describe, expect, it } from 'vitest';
import { DEFAULT_BUCKET_SIZE_MS, parseBucketSize } from 'explorviz-frontend/src/utils/timeline/timeline-bucket-size';

describe('parseBucketSize', () => {
  it('reads whole milliseconds', () => {
    expect(parseBucketSize(' 2500 ')).toBe(2500);
    expect(parseBucketSize('1500.6')).toBe(1501);
    expect(parseBucketSize('0.2')).toBe(1);
  });

  it('falls back to the default for anything that is not a number greater than 0', () => {
    for (const text of ['', 'abc', '0', '-5', 'Infinity']) {
      expect(parseBucketSize(text)).toBe(DEFAULT_BUCKET_SIZE_MS);
    }
  });
});
