import { beforeEach, expect, it } from 'vitest';
import { useCommunicationStore } from 'explorviz-frontend/src/stores/landscape/communication-store';
import { communication } from 'explorviz-frontend/tests/fixtures/landscape';

beforeEach(() => {
  useCommunicationStore.setState(useCommunicationStore.getInitialState(), true);
});

it('replaces communication indices and metrics together, including reset', () => {
  const summary = {
    communications: [communication],
    fromUnixNano: 0n,
    toUnixNano: 100n,
    metrics: { count: { min: 3, max: 3 } },
  };
  useCommunicationStore.getState().setCommunications(summary);
  expect(useCommunicationStore.getState().communicationById.get('call')).toEqual(communication);
  expect(useCommunicationStore.getState().metrics).toEqual(summary.metrics);
  useCommunicationStore.getState().setCommunications({ ...summary, communications: [] });
  expect(useCommunicationStore.getState().communicationById.size).toBe(0);
  useCommunicationStore.getState().setCommunications(null);
  expect(useCommunicationStore.getState()).toEqual(useCommunicationStore.getInitialState());
});
