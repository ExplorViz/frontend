import { PauseIcon, PlayIcon } from '@primer/octicons-react';
import { useRenderingServiceStore } from 'explorviz-frontend/src/stores/rendering-service';
import { Button } from 'react-bootstrap';

/**
 * Tells that the visualization is paused, which it is as soon as a Timestamp or a time range is selected:
 * it then no longer shows new runtime data. Shown above the landscape until the visualization is resumed.
 */
export default function PausedIndicator() {
  const isPaused = useRenderingServiceStore((state) => state._visualizationPaused);
  // Without runtime data there is nothing that pausing would hold back
  const showsRuntimeData = useRenderingServiceStore(
    (state) => state._analysisMode === 'runtime' || state._analysisMode === 'evolution+runtime'
  );
  const resume = useRenderingServiceStore((state) => state.resumeVisualizationAtNewestTimestamps);

  if (!isPaused || !showsRuntimeData) {
    return null;
  }

  return (
    <div className="paused-indicator" role="status">
      <PauseIcon size="small" />
      <span className="paused-indicator-text">Paused – new runtime data is not shown</span>
      <Button variant="light" size="sm" onClick={resume} title="Show the newest Timestamp and each new one">
        <PlayIcon size="small" /> Resume
      </Button>
    </div>
  );
}
