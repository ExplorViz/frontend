import { useTimestampPollingStore } from 'explorviz-frontend/src/stores/landscape/timestamp-polling';
import eventEmitter from 'explorviz-frontend/src/utils/event-emitter';
import {
  pollIntervalMs,
  pollTimestamps,
  TIMESTAMP_POLLING_START_EVENT,
} from 'explorviz-frontend/src/utils/landscape/timestamp-polling';
import { useEffect } from 'react';

/**
 * Polls the Timestamps that the timestamp polling store asks for, immediately and then at an interval
 * that follows the bucket size, for as long as the component is mounted. A poll is skipped while the
 * previous one is unanswered. Polls that are still in flight are aborted when polling is stopped or
 * started anew, and when the component unmounts.
 */
export default function useTimestampPolling() {
  const isPolling = useTimestampPollingStore((state) => state.isPolling);
  const run = useTimestampPollingStore((state) => state.pollingRun);
  const bucketSize = useTimestampPollingStore((state) => state.bucketSize);

  useEffect(() => {
    const { polledCommits, pollingRun } = useTimestampPollingStore.getState();
    // The run may be over already when the effect runs; its successor then polls
    if (!isPolling || !polledCommits || pollingRun !== run) {
      return;
    }

    const lifetime = new AbortController();

    let isAwaitingAnswer = false;

    const poll = () => {
      // With short intervals the service may answer slower than is polled; asking again meanwhile
      // would request the same Timestamps twice
      if (isAwaitingAnswer) {
        return;
      }
      isAwaitingAnswer = true;
      eventEmitter.emit(TIMESTAMP_POLLING_START_EVENT);
      pollTimestamps(polledCommits, run, lifetime.signal)
        .catch((error) => console.error(error))
        .finally(() => {
          isAwaitingAnswer = false;
        });
    };

    poll();
    const timer = setInterval(poll, pollIntervalMs(bucketSize));

    return () => {
      clearInterval(timer);
      lifetime.abort();
    };
  }, [isPolling, run, bucketSize]);
}
