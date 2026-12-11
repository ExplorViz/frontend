import { useTimestampPollingStore } from 'explorviz-frontend/src/stores/landscape/timestamp-polling';
import eventEmitter from 'explorviz-frontend/src/utils/event-emitter';
import {
  pollTimestamps,
  TIMESTAMP_POLLING_START_EVENT,
} from 'explorviz-frontend/src/utils/landscape/timestamp-polling';
import { useEffect } from 'react';

const POLL_INTERVAL_MS = 10 * 1000;

/**
 * Polls the Timestamps that the timestamp polling store asks for, immediately and then at a regular
 * interval, for as long as the component is mounted. Polls that are still in flight are aborted when
 * polling is stopped or started anew, and when the component unmounts.
 */
export default function useTimestampPolling() {
  const isPolling = useTimestampPollingStore((state) => state.isPolling);
  const run = useTimestampPollingStore((state) => state.pollingRun);

  useEffect(() => {
    const { polledCommits, pollingRun } = useTimestampPollingStore.getState();
    // The run may be over already when the effect runs; its successor then polls
    if (!isPolling || !polledCommits || pollingRun !== run) {
      return;
    }

    const lifetime = new AbortController();

    const poll = () => {
      eventEmitter.emit(TIMESTAMP_POLLING_START_EVENT);
      pollTimestamps(polledCommits, run, lifetime.signal).catch((error) => console.error(error));
    };

    poll();
    const timer = setInterval(poll, POLL_INTERVAL_MS);

    return () => {
      clearInterval(timer);
      lifetime.abort();
    };
  }, [isPolling, run]);
}
