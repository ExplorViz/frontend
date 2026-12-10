import { InstancedMesh2 } from '@three.ez/instanced-mesh';
import { useEvolutionAnimationStore } from 'explorviz-frontend/src/components/visualization/page-setup/bottom-bar/animation/evolution-animation-store';
import { useEntityFilteringStore } from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { useLayoutStore } from 'explorviz-frontend/src/stores/landscape/layout-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useWebViewStore } from 'explorviz-frontend/src/stores/ui/web-view-store';
import {
  filterBuildingIdsForCity,
  filterDistrictIdsForCity,
} from 'explorviz-frontend/src/utils/city-rendering/district-tree';
import {
  filterVisibleBuildingIds,
  filterVisibleDistrictIds,
  isCityVisible,
} from 'explorviz-frontend/src/utils/city-rendering/entity-visibility';
import { useSharedEntityVisibilityContext } from 'explorviz-frontend/src/components/visualization/rendering/entity-visibility-context';
import CityDistrictLabel from 'explorviz-frontend/src/view-objects/3d/city/city-district-label';
import CityDistricts from 'explorviz-frontend/src/view-objects/3d/city/city-districts';
import CityFoundation from 'explorviz-frontend/src/view-objects/3d/city/city-foundation';
import CodeBuildingLabels from 'explorviz-frontend/src/view-objects/3d/city/code-building-labels';
import CodeBuildings from 'explorviz-frontend/src/view-objects/3d/city/code-buildings';
import EmbeddedBrowser from 'explorviz-frontend/src/view-objects/3d/city/embedded-browser';
import { chunkVisibleIds } from 'explorviz-frontend/src/utils/city-rendering/label-chunks';
import LabelChunkGroup from 'explorviz-frontend/src/view-objects/3d/city/label-chunk-group';
import gsap from 'gsap';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { useShallow } from 'zustand/react/shallow';

// Memoized: a city has many labels, so it must not re-render whenever the
// canvas wrapper does.
export default memo(CodeCity);

function CodeCity({ cityId }: { cityId: string }) {
  const city = useModelStore((state) => state.cities[cityId])!;
  const districtLayouts = useLayoutStore((state) => state.districtLayouts);
  const buildingLayouts = useLayoutStore((state) => state.buildingLayouts);
  const cityLayout = useLayoutStore((state) => state.cityLayouts.get(cityId));
  const visibilityContext = useSharedEntityVisibilityContext();
  const evolutionAnimation = useEvolutionAnimationStore(
    useShallow((state) => ({
      totalCount: state.totalCount,
      buildingVisualStates: state.buildingVisualStates,
    }))
  );

  const { animationDuration, enableAnimations, buildingLayoutAlgorithm } = useUserSettingsStore(
    useShallow((state) => ({
      animationDuration: state.visualizationSettings.animationDuration.value,
      enableAnimations: state.visualizationSettings.enableAnimations.value,
      buildingLayoutAlgorithm: state.visualizationSettings.buildingLayoutAlgorithm.value,
    }))
  );
  const isWebViewOpen = useWebViewStore((state) => state.openCityIds.has(cityId));

  const filterMode = useEntityFilteringStore((state) => state.filterMode);
  // A closed city is shown as its foundation alone, raised to a block
  const isClosed = visibilityContext.closedCityIds.has(cityId);

  const showDistricts = buildingLayoutAlgorithm === 'None';
  const cityBuildingIds = useMemo(
    () => filterBuildingIdsForCity(city.id, city.allContainedBuildingIds),
    [city.id, city.allContainedBuildingIds]
  );
  const cityDistrictIds = useMemo(
    () => filterDistrictIdsForCity(city.id, city.allContainedDistrictIds),
    [city.id, city.allContainedDistrictIds]
  );
  const visibleBuildingIds = useMemo(
    () => filterVisibleBuildingIds(cityBuildingIds, visibilityContext, evolutionAnimation),
    [cityBuildingIds, visibilityContext, evolutionAnimation]
  );
  const visibleDistrictIds = useMemo(
    () => (showDistricts ? filterVisibleDistrictIds(cityDistrictIds, visibilityContext, evolutionAnimation) : []),
    [cityDistrictIds, showDistricts, visibilityContext, evolutionAnimation]
  );
  const districtMeshIds = useMemo(
    () =>
      cityDistrictIds.filter(
        (districtId) =>
          !isClosed &&
          !visibilityContext.hiddenDistrictIds.has(districtId) &&
          !visibilityContext.removedDistrictIds.has(districtId)
      ),
    [cityDistrictIds, isClosed, visibilityContext.hiddenDistrictIds, visibilityContext.removedDistrictIds]
  );
  const districtRenderIds = useMemo(
    () => (filterMode === 'Hide' ? districtMeshIds : visibleDistrictIds),
    [filterMode, districtMeshIds, visibleDistrictIds]
  );

  // A building only gets a label once it has a layout. The buildings of a new
  // landscape are known before they are laid out, and labels that mount first
  // and render again when the layout arrives are worked out twice.
  const labelledBuildingIds = useMemo(
    () => visibleBuildingIds.filter((buildingId) => buildingLayouts.has(buildingId)),
    [visibleBuildingIds, buildingLayouts]
  );
  const districtLabelChunks = useMemo(
    () => chunkVisibleIds(cityDistrictIds, visibleDistrictIds),
    [cityDistrictIds, visibleDistrictIds]
  );

  const [cityPosition, setCityPosition] = useState<THREE.Vector3 | undefined>(cityLayout?.position);

  const componentInstanceMeshRef = useRef<InstancedMesh2>(null);

  useEffect(() => {
    const newPosition = cityLayout?.position;
    if (!newPosition) return;
    if (enableAnimations && cityPosition) {
      const gsapValues = {
        positionX: cityPosition.x,
        positionY: cityPosition.y,
        positionZ: cityPosition.z,
      };
      gsap.to(gsapValues, {
        positionX: newPosition.x,
        positionY: newPosition.y,
        positionZ: newPosition.z,
        duration: animationDuration,
        onUpdate: () => {
          setCityPosition(new THREE.Vector3(gsapValues.positionX, gsapValues.positionY, gsapValues.positionZ));
        },
      });
    } else {
      setCityPosition(newPosition);
    }
  }, [cityLayout]);

  if (!city) return null;
  if (visibilityContext.hideEmptyCities && !isCityVisible(cityId, visibilityContext, evolutionAnimation)) return null;

  return (
    <group position={cityPosition} userData={{ cityName: city.name }}>
      {isWebViewOpen && cityLayout && <EmbeddedBrowser city={city} layout={cityLayout} />}
      {cityLayout && <CityFoundation city={city} layout={cityLayout} isClosed={isClosed} />}
      <CodeBuildings buildingIds={visibleBuildingIds} city={city} />
      <CodeBuildingLabels cityBuildingIds={cityBuildingIds} labelledBuildingIds={labelledBuildingIds} />
      {showDistricts && districtRenderIds.length > 0 && (
        <CityDistricts
          districtIds={districtRenderIds}
          layoutMap={districtLayouts}
          ref={componentInstanceMeshRef}
          city={city}
        />
      )}
      {districtLabelChunks.map((chunk) => (
        <LabelChunkGroup key={'district-labels-' + chunk.key}>
          {chunk.ids.map((districtId) => {
            const district = useModelStore.getState().getDistrict(districtId);
            const layout = useLayoutStore.getState().getLayout(districtId);
            if (district && layout) {
              return <CityDistrictLabel key={districtId + '-label'} district={district} layout={layout} />;
            }
            return null;
          })}
        </LabelChunkGroup>
      ))}
    </group>
  );
}
