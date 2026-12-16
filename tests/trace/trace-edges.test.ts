import { describe, expect, it } from 'vitest';
import AggregatedCommunication from 'explorviz-frontend/src/schemes/dynamic/aggregated-communication';
import { Building } from 'explorviz-frontend/src/schemes/flat-landscape';
import { findDirectedCommunication } from 'explorviz-frontend/src/utils/trace/trace-edges';

const entity = (id: string) => ({ id, name: id }) as unknown as Building;

const communication = (id: string, source: string, target: string) =>
  new AggregatedCommunication(id, entity(source), entity(target), 0n, 0n);

describe('findDirectedCommunication', () => {
  it('runs along a communication from the caller to the callee', () => {
    const ab = communication('ab', 'A', 'B');

    expect(findDirectedCommunication('A', 'B', [ab])).toEqual({ communication: ab, reverse: false });
  });

  it('runs against a communication from the callee to the caller', () => {
    const ba = communication('ba', 'B', 'A');

    expect(findDirectedCommunication('A', 'B', [ba])).toEqual({ communication: ba, reverse: true });
  });

  it('prefers the communication in the direction of the call', () => {
    const ba = communication('ba', 'B', 'A');
    const ab = communication('ab', 'A', 'B');

    expect(findDirectedCommunication('A', 'B', [ba, ab])?.communication).toBe(ab);
  });

  it('finds none within an entity', () => {
    expect(findDirectedCommunication('A', 'A', [communication('aa', 'A', 'A')])).toBeUndefined();
  });
});
