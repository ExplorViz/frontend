import { useLayoutStore } from 'explorviz-frontend/src/stores/landscape/layout-store';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { isCityClosed, isDistrictClosed } from 'explorviz-frontend/src/utils/city-rendering/district-close-state';
import AggregatedCommunication from 'explorviz-frontend/src/schemes/dynamic/aggregated-communication';
import { isBuilding, isCity, isDistrict } from 'explorviz-frontend/src/schemes/flat-landscape';
import * as THREE from 'three';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';
import CommunicationLayout from 'explorviz-frontend/src/utils/layout/communication-layout';
import { getRenderedDistricts } from 'explorviz-frontend/src/semantic-zoom/rendered-districts';

/** How much higher than its foundation a closed city is: as high as a closed district on it would be. */
function getClosedCityExtraHeight() {
  return useUserSettingsStore.getState().visualizationSettings.closedDistrictHeight.value;
}

export function calculateLineThickness(communication: AggregatedCommunication, commLineThickness: number) {
  const normalizedRequestCount = THREE.MathUtils.clamp(communication.metrics.normalizedRequestCount, 0.25, 2.0);

  // Apply line thickness depending on request count
  return normalizedRequestCount * commLineThickness;
}

/**
 * The entity that is shown for the given one: the entity itself, or the
 * outermost closed District or the closed City that stands in for it.
 * "Closed" as drawn: a District that semantic zoom collapses stands in for
 * what it holds just like one the user closed, so communication ends there.
 */
export function findFirstEntityWithOpenedParent(entityId: string) {
  const entity = useModelStore.getState().getModel(entityId);
  if (isCity(entity)) {
    return entityId;
  }

  if (!isDistrict(entity) && !isBuilding(entity)) {
    console.error(`Provided entity with ID ${entityId} has unexpected type:`, entity);
    return entityId;
  }
  // A closed city stands in for everything in it
  if (isCityClosed(entity.parentCityId, getRenderedDistricts().closedCityIds)) {
    return entity.parentCityId;
  }
  const parentId = entity.parentDistrictId ?? entity.parentCityId;
  if (!parentId) {
    console.error('Provided entity has no parent.');
    return entityId;
  }
  const parent = useModelStore.getState().getModel(parentId);
  // Entity is already most outer entity
  if (isCity(parent)) {
    return entityId;
  }
  if (!isDistrict(parent)) {
    console.error('Provided entity has unexpected parent type:', entity);
    return entityId;
  }

  const parentDistrict = useModelStore.getState().getDistrict(parentId);
  if (parentDistrict && isDistrictClosed(parentId, getRenderedDistricts().closedDistrictIds)) {
    // Parent is closed, inspect parent entity
    return findFirstEntityWithOpenedParent(parentId);
  } else {
    // Found entity with opened parent
    return entityId;
  }
}

/** Where communication of a city itself starts and ends: its center, on top of the block if the city is closed. */
function getCityCommunicationPoint(cityId: string, cityLayout: BoxLayout) {
  const point = cityLayout.center.clone();
  if (isCityClosed(cityId, getRenderedDistricts().closedCityIds)) {
    point.y += cityLayout.height / 2 + getClosedCityExtraHeight();
  }
  return point;
}

export function computeCommunicationLayout(communication: AggregatedCommunication, layoutMap: Map<string, BoxLayout>) {
  const sourceEntityId = findFirstEntityWithOpenedParent(communication.sourceEntity.id);
  const targetEntityId = findFirstEntityWithOpenedParent(communication.targetEntity.id);
  if (!sourceEntityId || !targetEntityId) {
    console.error('Could not find source or target entity for communication.');
    return;
  }

  const sourceEntityLayout = useLayoutStore.getState().getLayout(sourceEntityId);
  const targetEntityLayout = useLayoutStore.getState().getLayout(targetEntityId);
  if (!sourceEntityLayout || !targetEntityLayout) {
    console.error('Could not find source or target layout for communication.');
    return;
  }

  const sourceCity = useModelStore.getState().getCityForModel(sourceEntityId);
  const targetCity = useModelStore.getState().getCityForModel(targetEntityId);

  if (!sourceCity || !targetCity) {
    console.error('Could not find source or target city for communication.');
    return;
  }

  const sourceCityLayout = layoutMap.get(sourceCity.id);
  const targetCityLayout = layoutMap.get(targetCity.id);
  if (!sourceCityLayout || !targetCityLayout) {
    console.error('Could not find source or target city layout for communication.');
    return;
  }

  const startPosition =
    sourceEntityId !== sourceCity.id
      ? sourceCityLayout.position.clone().add(sourceEntityLayout.center)
      : getCityCommunicationPoint(sourceCity.id, sourceCityLayout);

  const endPosition =
    targetEntityId !== targetCity.id
      ? targetCityLayout.position.clone().add(targetEntityLayout.center)
      : getCityCommunicationPoint(targetCity.id, targetCityLayout);

  const commLayout = new CommunicationLayout(communication);
  commLayout.startPoint = startPosition;
  commLayout.endPoint = endPosition;
  commLayout.lineThickness = calculateLineThickness(
    communication,
    useUserSettingsStore.getState().visualizationSettings.commThickness.value
  );

  // Place recursive communication slightly above class
  if (sourceEntityId === targetEntityId) {
    commLayout.startY += 4.0;
    commLayout.endY += 4.0;
  }

  return commLayout;
}
