import { useClusterStore } from 'explorviz-frontend/src/stores/landscape/cluster-store';
import { useImmersiveViewStore } from 'explorviz-frontend/src/stores/interaction/immersive-view-store';
import { useLayoutStore } from 'explorviz-frontend/src/stores/landscape/layout-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import {
  getBuildingIdsLabelledBy,
  getBuildingIdsOfClusters,
  getNearClusterKey,
  groupBuildingsByCluster,
  groupBuildingsByParent,
} from 'explorviz-frontend/src/utils/city-rendering/building-label-candidates';
import { useHighlights } from 'explorviz-frontend/src/utils/collaboration/highlights';
import CodeBuildingLabel from 'explorviz-frontend/src/view-objects/3d/city/code-building-label';
import { chunkVisibleIds } from 'explorviz-frontend/src/utils/city-rendering/label-chunks';
import LabelChunkGroup from 'explorviz-frontend/src/view-objects/3d/city/label-chunk-group';
import { memo, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';

const NO_GROUPS = new Map<number, never>();

// Memoized: a re-rendering city (e.g. while its position animates) must not
// work out its labels again.
export default memo(CodeBuildingLabels);

/**
 * The building labels of a city. Mounts a label only for the buildings that
 * can show one right now (see building-label-candidates); the label itself
 * still decides whether it is shown.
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
  const { showAllBuildingLabels, labelDistanceThreshold, enableClustering } = useUserSettingsStore(
    useShallow((state) => ({
      showAllBuildingLabels: state.visualizationSettings.showAllBuildingLabels.value,
      labelDistanceThreshold: state.visualizationSettings.labelDistanceThreshold.value,
      enableClustering: state.visualizationSettings.enableClustering.value,
    }))
  );
  const buildingLayouts = useLayoutStore((state) => state.buildingLayouts);
  const buildings = useModelStore((state) => (showAllBuildingLabels ? undefined : state.buildings));
  const entityIdToCluster = useClusterStore((state) => state.entityIdToCluster);

  // With all labels on, those near the camera are shown; hovering and highlighting add nothing.
  const clusterGroups = useMemo(
    () =>
      showAllBuildingLabels
        ? groupBuildingsByCluster(labelledBuildingIds, entityIdToCluster, buildingLayouts, labelDistanceThreshold)
        : NO_GROUPS,
    [showAllBuildingLabels, labelledBuildingIds, entityIdToCluster, buildingLayouts, labelDistanceThreshold]
  );
  // A string, so the distances that change with every camera movement only
  // re-render this when a cluster comes into or goes out of reach.
  const nearClusterKey = useClusterStore((state) =>
    getNearClusterKey(clusterGroups, state.centroidDistances, !enableClustering)
  );

  // Otherwise the labels of what is hovered or highlighted are shown.
  const buildingsByParent = useMemo(
    () => (buildings ? groupBuildingsByParent(labelledBuildingIds, buildings) : undefined),
    [labelledBuildingIds, buildings]
  );
  const hoveredEntityId = useVisualizationStore((state) => (showAllBuildingLabels ? null : state.hoveredEntityId));
  const highlightedEntityIds = useHighlights((ids) => ids);
  const immersiveLabelBuildingId = useImmersiveViewStore((state) => state.immersiveLabelBuildingId);

  const labelled = useMemo(() => new Set(labelledBuildingIds), [labelledBuildingIds]);
  const chunks = useMemo(() => {
    const candidateIds = buildingsByParent
      ? getBuildingIdsLabelledBy([hoveredEntityId, ...highlightedEntityIds], buildingsByParent)
      : getBuildingIdsOfClusters(clusterGroups, nearClusterKey);
    // Shown while immersive, whatever else holds.
    if (immersiveLabelBuildingId) candidateIds.add(immersiveLabelBuildingId);

    candidateIds.forEach((id) => {
      if (!labelled.has(id)) candidateIds.delete(id);
    });
    return chunkVisibleIds(cityBuildingIds, candidateIds);
  }, [
    cityBuildingIds,
    labelled,
    clusterGroups,
    nearClusterKey,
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
