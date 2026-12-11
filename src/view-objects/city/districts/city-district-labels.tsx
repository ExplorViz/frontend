import { useHighlights } from 'explorviz-frontend/src/collaboration/highlights';
import { useLabelSource } from 'explorviz-frontend/src/semantic-zoom/labels';
import { useLayoutStore } from 'explorviz-frontend/src/stores/landscape/layout-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { chunkVisibleIds } from 'explorviz-frontend/src/utils/city-rendering/label-chunks';
import CityDistrictLabel from 'explorviz-frontend/src/view-objects/city/districts/city-district-label';
import LabelChunkGroup from 'explorviz-frontend/src/view-objects/city/label-chunk-group';
import { memo, useMemo } from 'react';

// Memoized: a re-rendering City (e.g. while its position animates) must not
// work out its labels again.
export default memo(CityDistrictLabels);

/**
 * The District labels of a City. Without semantic zoom every visible District
 * has its label. With it, only the labels semantic zoom shows or is fading
 * out are mounted (see semantic-zoom/labels), plus those of hovered and
 * highlighted Districts right away.
 */
function CityDistrictLabels({
  cityDistrictIds,
  visibleDistrictIds,
}: {
  cityDistrictIds: readonly string[];
  visibleDistrictIds: readonly string[];
}) {
  const enableSemanticZoom = useUserSettingsStore((state) => state.visualizationSettings.enableSemanticZoom.value);
  const zoomMountedIds = useLabelSource('district', visibleDistrictIds, enableSemanticZoom);
  const hoveredEntityId = useVisualizationStore((state) => (enableSemanticZoom ? state.hoveredEntityId : null));
  const highlightedEntityIds = useHighlights((ids) => (enableSemanticZoom ? ids : undefined));
  const districtLayouts = useLayoutStore((state) => state.districtLayouts);
  const districts = useModelStore((state) => state.districts);

  const chunks = useMemo(() => {
    if (!enableSemanticZoom) return chunkVisibleIds(cityDistrictIds, visibleDistrictIds);
    const visible = new Set(visibleDistrictIds);
    const mounted = new Set<string>();
    const add = (id: string | null) => {
      if (id && visible.has(id)) mounted.add(id);
    };
    zoomMountedIds.forEach(add);
    add(hoveredEntityId);
    highlightedEntityIds?.forEach(add);
    return chunkVisibleIds(cityDistrictIds, mounted);
  }, [enableSemanticZoom, cityDistrictIds, visibleDistrictIds, zoomMountedIds, hoveredEntityId, highlightedEntityIds]);

  return chunks.map((chunk) => (
    <LabelChunkGroup key={'district-labels-' + chunk.key}>
      {chunk.ids.map((districtId) => {
        const district = districts[districtId];
        const layout = districtLayouts.get(districtId);
        return district && layout ? (
          <CityDistrictLabel key={districtId + '-label'} district={district} layout={layout} />
        ) : null;
      })}
    </LabelChunkGroup>
  ));
}
