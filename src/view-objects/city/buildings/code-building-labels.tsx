import { useImmersiveViewStore } from 'explorviz-frontend/src/stores/interaction/immersive-view-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import {
  getBuildingIdsLabelledBy,
  groupBuildingsByParent,
} from 'explorviz-frontend/src/utils/city-rendering/building-label-candidates';
import { useHighlights } from 'explorviz-frontend/src/collaboration/highlights';
import { useLabelSource } from 'explorviz-frontend/src/semantic-zoom/labels';
import CodeBuildingLabel from 'explorviz-frontend/src/view-objects/city/buildings/code-building-label';
import { chunkVisibleIds } from 'explorviz-frontend/src/utils/city-rendering/label-chunks';
import LabelChunkGroup from 'explorviz-frontend/src/view-objects/city/label-chunk-group';
import { memo, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';

// Memoized: a re-rendering city (e.g. while its position animates) must not
// work out its labels again.
export default memo(CodeBuildingLabels);

/**
 * The Building labels of a City. Mounts a label only for the Buildings that
 * can show one right now; the label itself still decides whether it is shown.
 *
 * With semantic zoom, those are the ones semantic zoom shows or is fading out
 * (see semantic-zoom/labels), plus those of hovered and highlighted entities
 * right away, without waiting for its next tick. Without it, every Building
 * label when all are shown, else those of hovered and highlighted entities.
 *
 * `labelledBuildingIds` are the ones of `cityBuildingIds` that may have a
 * label at all (visible and laid out).
 */
function CodeBuildingLabels({
  cityBuildingIds,
  labelledBuildingIds,
}: {
  cityBuildingIds: readonly string[];
  labelledBuildingIds: readonly string[];
}) {
  const { showAllBuildingLabels, enableSemanticZoom } = useUserSettingsStore(
    useShallow((state) => ({
      showAllBuildingLabels: state.visualizationSettings.showAllBuildingLabels.value,
      enableSemanticZoom: state.visualizationSettings.enableSemanticZoom.value,
    }))
  );
  // Without semantic zoom and with all labels on, hovering and highlighting add nothing.
  const listensToHover = enableSemanticZoom || !showAllBuildingLabels;

  const zoomMountedIds = useLabelSource('building', labelledBuildingIds, enableSemanticZoom);

  const buildings = useModelStore((state) => (listensToHover ? state.buildings : undefined));
  const buildingsByParent = useMemo(
    () => (buildings ? groupBuildingsByParent(labelledBuildingIds, buildings) : undefined),
    [labelledBuildingIds, buildings]
  );
  const hoveredEntityId = useVisualizationStore((state) => (listensToHover ? state.hoveredEntityId : null));
  const highlightedEntityIds = useHighlights((ids) => ids);
  const immersiveLabelBuildingId = useImmersiveViewStore((state) => state.immersiveLabelBuildingId);

  const labelled = useMemo(() => new Set(labelledBuildingIds), [labelledBuildingIds]);
  const chunks = useMemo(() => {
    let candidateIds: Set<string>;
    if (!enableSemanticZoom && showAllBuildingLabels) {
      candidateIds = new Set(labelledBuildingIds);
    } else {
      candidateIds = buildingsByParent
        ? getBuildingIdsLabelledBy([hoveredEntityId, ...highlightedEntityIds], buildingsByParent)
        : new Set();
      zoomMountedIds.forEach((id) => candidateIds.add(id));
    }
    // Shown while immersive, whatever else holds.
    if (immersiveLabelBuildingId) candidateIds.add(immersiveLabelBuildingId);

    candidateIds.forEach((id) => {
      if (!labelled.has(id)) candidateIds.delete(id);
    });
    return chunkVisibleIds(cityBuildingIds, candidateIds);
  }, [
    enableSemanticZoom,
    showAllBuildingLabels,
    cityBuildingIds,
    labelledBuildingIds,
    labelled,
    zoomMountedIds,
    buildingsByParent,
    hoveredEntityId,
    highlightedEntityIds,
    immersiveLabelBuildingId,
  ]);

  return chunks.map((chunk) => (
    <LabelChunkGroup key={'building-labels-' + chunk.key}>
      {chunk.ids.map((buildingId) => (
        <CodeBuildingLabel key={buildingId + '-label'} buildingId={buildingId} />
      ))}
    </LabelChunkGroup>
  ));
}
