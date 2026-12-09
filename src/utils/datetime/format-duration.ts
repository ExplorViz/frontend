const UNITS = [
  { name: 's', nanos: 1_000_000_000 },
  { name: 'ms', nanos: 1_000_000 },
  { name: 'µs', nanos: 1_000 },
] as const;

/**
 * Formats a duration given in nanoseconds with the largest unit that keeps the value at or above one,
 * e.g. `834 ns`, `12.3 µs`, `4.56 ms` or `1.20 s`.
 */
export function formatDuration(nanos: bigint): string {
  const value = Number(nanos);
  const unit = UNITS.find((u) => Math.abs(value) >= u.nanos);
  if (!unit) {
    return `${value} ns`;
  }

  const scaled = value / unit.nanos;
  const magnitude = Math.abs(scaled);
  const fractionDigits = magnitude < 10 ? 2 : magnitude < 100 ? 1 : 0;
  return `${scaled.toFixed(fractionDigits)} ${unit.name}`;
}
