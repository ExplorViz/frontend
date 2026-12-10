import { describe, expect, it } from 'vitest';
import { formatDuration } from 'explorviz-frontend/src/utils/datetime/format-duration';

describe('formatDuration', () => {
  it('shows durations below a microsecond in whole nanoseconds', () => {
    expect(formatDuration(0n)).toBe('0 ns');
    expect(formatDuration(834n)).toBe('834 ns');
  });

  it('picks the largest unit that keeps the value at or above one', () => {
    expect(formatDuration(1_000n)).toBe('1.00 µs');
    expect(formatDuration(12_340n)).toBe('12.3 µs');
    expect(formatDuration(4_560_000n)).toBe('4.56 ms');
    expect(formatDuration(123_400_000n)).toBe('123 ms');
    expect(formatDuration(1_200_000_000n)).toBe('1.20 s');
    expect(formatDuration(75_000_000_000n)).toBe('75.0 s');
  });
});
