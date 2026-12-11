import React, { ReactNode, useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Form, Modal } from 'react-bootstrap';

import useLongPress, { type LongPressPosition } from 'explorviz-frontend/src/hooks/useLongPress';
import { getAnnotations } from 'explorviz-frontend/src/collaboration/annotations';
import { useCameraControlsStore } from 'explorviz-frontend/src/stores/interaction/camera-controls-store';
import { useLocalUserStore } from 'explorviz-frontend/src/stores/collaboration/local-user';
import { useConfigurationStore } from 'explorviz-frontend/src/stores/configuration';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { addPopup } from 'explorviz-frontend/src/collaboration/popups';
import { useRenderingServiceStore } from 'explorviz-frontend/src/stores/rendering-service';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { useWebViewStore } from 'explorviz-frontend/src/stores/ui/web-view-store';
import { isOwnHighlight } from 'explorviz-frontend/src/collaboration/highlights';
import { Position2D } from 'explorviz-frontend/src/types/pointer-types';
import {
  cityHasClosedDistricts,
  isCityClosed,
  isDistrictClosed,
} from 'explorviz-frontend/src/utils/city-rendering/district-close-state';
import * as EntityManipulation from 'explorviz-frontend/src/utils/city-rendering/entity-manipulation';
import {
  highlightById,
  removeAllHighlighting,
  unhighlightById,
} from 'explorviz-frontend/src/utils/city-rendering/highlighting';
import { subscribeContextMenuFromWorld } from 'explorviz-frontend/src/utils/context-menu/context-menu-bridge';
import {
  type ContextMenuHitEntity,
  contextMenuPickAt,
} from 'explorviz-frontend/src/utils/context-menu/context-menu-world-pick';
import { requestRenameCity } from 'explorviz-frontend/src/utils/landscape/landscape-requests';
import { pingByModelId } from 'explorviz-frontend/src/view-objects/3d/city/ping-animation';
import { useDistricts } from 'explorviz-frontend/src/collaboration/districts';
import { isOnlyZoomCollapsed, zoomIntoDistrict } from 'explorviz-frontend/src/semantic-zoom/zoom-into-district';
import { requestLayoutRecompute, useLayoutDecidedByHost } from 'explorviz-frontend/src/collaboration/layout';
import { useXrAllowed } from 'explorviz-frontend/src/collaboration/screen-wall-tile';

type ContextMenuItem = {
  id: string;
  title: string;
  action: () => void;
};

interface ContextMenuProps {
  children: ReactNode;
}

export default function ContextMenu({ children }: ContextMenuProps) {
  const [visible, setVisible] = useState<boolean>(false);
  const [position, setPosition] = useState<Position2D | null>(null);
  const [hitEntity, setHitEntity] = useState<ContextMenuHitEntity>({
    kind: 'empty',
  });
  const [renameCityId, setRenameCityId] = useState<string | null>(null);
  const [renameCityName, setRenameCityName] = useState('');
  const [isRenaming, setIsRenaming] = useState(false);

  const closedDistrictIds = useDistricts((districts) => districts.closedDistrictIds);
  const closedCityIds = useDistricts((districts) => districts.closedCityIds);
  const isCommRendered = useConfigurationStore((state) => state.isCommRendered);

  const hide = useCallback(() => {
    setVisible(false);
    setHitEntity({ kind: 'empty' });
  }, []);

  const reveal = () => setVisible(true);

  const openRenameCityDialog = useCallback((cityId: string) => {
    const city = useModelStore.getState().getCity(cityId);
    if (!city) {
      return;
    }
    setRenameCityId(cityId);
    setRenameCityName(city.name);
  }, []);

  const closeRenameCityDialog = useCallback(() => {
    if (isRenaming) {
      return;
    }
    setRenameCityId(null);
    setRenameCityName('');
  }, [isRenaming]);

  const confirmRenameCity = useCallback(async () => {
    if (!renameCityId) {
      return;
    }
    const trimmedName = renameCityName.trim();
    if (!trimmedName) {
      useToastHandlerStore.getState().showErrorToastMessage('City name cannot be empty.');
      return;
    }

    const currentName = useModelStore.getState().getCity(renameCityId)?.name;
    if (currentName === trimmedName) {
      setRenameCityId(null);
      setRenameCityName('');
      return;
    }

    setIsRenaming(true);
    try {
      const result = await requestRenameCity(renameCityId, trimmedName);
      useModelStore.getState().updateCityName(renameCityId, result.name);
      useRenderingServiceStore.getState().updateCityName(renameCityId, result.name);
      useToastHandlerStore.getState().showSuccessToastMessage('City renamed successfully.');
      setRenameCityId(null);
      setRenameCityName('');
    } catch {
      useToastHandlerStore.getState().showErrorToastMessage('Failed to rename city.');
    } finally {
      setIsRenaming(false);
    }
  }, [renameCityId, renameCityName]);

  const pingAnnotations = useCallback(() => {
    const { annotationData, minimizedAnnotations } = getAnnotations();
    const allAnnotations = [...annotationData, ...minimizedAnnotations];

    const annotatedEntityIds = new Set<string>();
    allAnnotations.forEach((annotation) => {
      if (annotation.entityId) {
        annotatedEntityIds.add(annotation.entityId);
      }
    });

    annotatedEntityIds.forEach((entityId) => {
      pingByModelId(entityId, true, {
        color: 0x00ff00,
        durationMs: 3000,
        replay: false,
        removeOldPings: false,
      });
    });
  }, []);

  const resetView = useCallback(async () => {
    useCameraControlsStore.getState().resetCamera();
  }, []);

  const setVisualizationMode = useLocalUserStore((state) => state.setVisualizationMode);
  const xrAllowed = useXrAllowed();
  const layoutDecidedByHost = useLayoutDecidedByHost();
  const isLayoutStable = useUserSettingsStore((state) => state.visualizationSettings.layoutEngine.value === 'maxrects');
  // In a Room only the Host recomputes the layout
  const canRecomputeLayout = isLayoutStable && !layoutDecidedByHost;

  const backgroundMenuItems: ContextMenuItem[] = useMemo(
    () => [
      { id: 'bg-reset-view', title: 'Reset View', action: resetView },
      ...(canRecomputeLayout
        ? [{ id: 'bg-recompute-layout', title: 'Recompute Layout', action: requestLayoutRecompute }]
        : []),
      {
        id: 'bg-open-close-all-districts',
        title: closedDistrictIds.size > 0 ? 'Open All Districts' : 'Close All Districts',
        action: () => {
          if (closedDistrictIds.size > 0) {
            EntityManipulation.openAllDistrictsInLandscape();
          } else {
            EntityManipulation.closeAllDistrictsInLandscape();
          }
        },
      },
      {
        id: 'bg-open-close-all-cities',
        title: closedCityIds.size > 0 ? 'Open All Cities' : 'Close All Cities',
        action: () => {
          if (closedCityIds.size > 0) {
            EntityManipulation.openAllCitiesInLandscape();
          } else {
            EntityManipulation.closeAllCitiesInLandscape();
          }
        },
      },
      {
        id: 'bg-hide-add-comm',
        title: isCommRendered ? 'Hide Communication' : 'Add Communication',
        action: () =>
          useConfigurationStore.getState().setIsCommRendered(!useConfigurationStore.getState().isCommRendered),
      },
      {
        id: 'bg-clear-highlight',
        title: 'Clear Highlighting',
        action: () => removeAllHighlighting(),
      },
      {
        id: 'bg-ping-annotations',
        title: 'Ping Annotations',
        action: pingAnnotations,
      },
      ...(xrAllowed
        ? [
            {
              id: 'bg-enter-vr',
              title: 'Enter VR',
              action: () => {
                setVisualizationMode('vr');
              },
            },
          ]
        : []),
    ],
    [
      closedDistrictIds,
      closedCityIds,
      resetView,
      canRecomputeLayout,
      isCommRendered,
      pingAnnotations,
      setVisualizationMode,
      xrAllowed,
    ]
  );

  const getFoundationMenuItems = (cityId: string) => {
    const city = useModelStore.getState().getCity(cityId);
    if (!city) {
      return backgroundMenuItems;
    }
    const cityHasClosedDistrict = cityHasClosedDistricts(cityId, closedDistrictIds);
    const cityIsClosed = isCityClosed(cityId, closedCityIds);
    const foundationIsHighlighted = isOwnHighlight(city.id);
    const isWebViewOpen = useWebViewStore.getState().openCityIds.has(cityId);
    return [
      {
        id: `city-rename-${cityId}`,
        title: 'Rename City',
        action: () => openRenameCityDialog(cityId),
      },
      {
        id: `city-open-close-${cityId}`,
        title: cityIsClosed ? 'Open City' : 'Close City',
        action: () => {
          if (cityIsClosed) {
            EntityManipulation.openCity(cityId);
          } else {
            EntityManipulation.closeCity(cityId);
          }
        },
      },
      // The districts of a closed city are not shown
      ...(cityIsClosed
        ? []
        : [
            {
              id: `city-open-close-districts-${cityId}`,
              title: cityHasClosedDistrict ? 'Open All Districts in City' : 'Close All Districts in City',
              action: () => {
                if (cityHasClosedDistrict) {
                  EntityManipulation.openAllDistrictsInCity(city);
                } else {
                  EntityManipulation.closeAllDistrictsInCity(city);
                }
              },
            },
          ]),
      {
        id: `city-highlight-foundation-${cityId}`,
        title: foundationIsHighlighted ? 'Unhighlight Foundation' : 'Highlight Foundation',
        action: () => {
          if (foundationIsHighlighted) {
            unhighlightById(city.id);
          } else {
            highlightById(city.id);
          }
        },
      },
      {
        id: `city-web-view-${cityId}`,
        title: isWebViewOpen ? 'Close Web View' : 'Open Web View',
        action: () => useWebViewStore.getState().toggleWebView(cityId),
      },
    ];
  };

  const getDistrictMenuItems = (districtId: string) => {
    const district = useModelStore.getState().getDistrict(districtId);
    if (!district) {
      return backgroundMenuItems;
    }
    const isClosed = isDistrictClosed(districtId, closedDistrictIds);
    // Collapsed only because it is small on screen: it is open already, so
    // opening it zooms in on it (read when the menu opens, as zooming does
    // not happen while it is shown).
    const isZoomCollapsed = isOnlyZoomCollapsed(districtId, closedDistrictIds);
    const districtIsHighlighted = isOwnHighlight(districtId);
    return [
      ...(isZoomCollapsed
        ? [
            {
              id: `district-open-close-${districtId}`,
              title: 'Open District',
              action: () => {
                zoomIntoDistrict(districtId);
              },
            },
            // Collapsing by zoom is this camera's view only; this closes it
            // for real (and for the Room), so it stays closed when zooming in.
            {
              id: `district-close-${districtId}`,
              title: 'Close District',
              action: () => {
                EntityManipulation.closeDistrict(districtId);
              },
            },
          ]
        : [
            {
              id: `district-open-close-${districtId}`,
              title: isClosed ? 'Open District' : 'Close District',
              action: () => {
                if (isClosed) {
                  EntityManipulation.openDistrict(districtId);
                } else {
                  EntityManipulation.closeDistrict(districtId);
                }
              },
            },
          ]),
      ...(isClosed && district.districtIds.length > 0
        ? [
            {
              id: `district-open-all-${districtId}`,
              title: 'Open All Districts',
              action: () => {
                EntityManipulation.openDistrictAndChildren(districtId);
              },
            },
          ]
        : []),
      {
        id: `district-highlight-${districtId}`,
        title: districtIsHighlighted ? 'Unhighlight District' : 'Highlight District',
        action: () => {
          if (districtIsHighlighted) {
            unhighlightById(districtId);
          } else {
            highlightById(districtId);
          }
        },
      },
    ];
  };

  const getBuildingMenuItems = (buildingId: string) => {
    const isBuildingHighlighted = isOwnHighlight(buildingId);
    return [
      {
        id: `building-show-info-${buildingId}`,
        title: 'Show Info',
        action: () => {
          addPopup({ entityId: buildingId });
        },
      },
      {
        id: `building-highlight-${buildingId}`,
        title: isBuildingHighlighted ? 'Unhighlight Building' : 'Highlight Building',
        action: () => {
          if (isBuildingHighlighted) {
            unhighlightById(buildingId);
          } else {
            highlightById(buildingId);
          }
        },
      },
    ];
  };

  const menuItems: ContextMenuItem[] = useMemo(() => {
    let menuItems: ContextMenuItem[] = [];
    if (hitEntity.kind === 'empty') {
      menuItems = backgroundMenuItems;
    } else if (hitEntity.kind === 'city') {
      menuItems = getFoundationMenuItems(hitEntity.cityId);
    } else if (hitEntity.kind === 'district') {
      menuItems = getDistrictMenuItems(hitEntity.districtId);
    } else if (hitEntity.kind === 'building') {
      menuItems = getBuildingMenuItems(hitEntity.buildingId);
    }

    return menuItems;
  }, [hitEntity, backgroundMenuItems, closedDistrictIds, closedCityIds, openRenameCityDialog]);

  const handleLongPress = (pos: LongPressPosition) => {
    setHitEntity(contextMenuPickAt(pos.clientX, pos.clientY));
    setPosition({ x: pos.x, y: pos.y });
    reveal();
  };

  const { onTouchStart, onTouchMove, onTouchEnd } = useLongPress(handleLongPress);

  const onContextMenu = (event: React.MouseEvent) => {
    event.preventDefault();
  };

  useEffect(() => {
    subscribeContextMenuFromWorld(({ hit, pointer }) => {
      setHitEntity(hit);
      setPosition({ x: pointer.pageX, y: pointer.pageY });
      reveal();
    });
    return () => subscribeContextMenuFromWorld(null);
  }, []);

  useEffect(() => {
    document.addEventListener('click', hide);
    return () => {
      document.removeEventListener('click', hide);
    };
  }, [hide]);

  return (
    <div
      onContextMenu={onContextMenu}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      style={{ width: '100%' }}
    >
      {visible && position && (
        <ul
          className="bg-white shadow border rounded-md w-40 select-none"
          style={{
            position: 'absolute',
            top: position.y,
            left: position.x,
            listStyle: 'none',
            padding: 0,
            zIndex: '2000',
          }}
        >
          {menuItems.map((item) => (
            <ContextMenuRow key={item.id} title={item.title} onSelect={item.action} />
          ))}
        </ul>
      )}
      <Modal show={renameCityId !== null} onHide={closeRenameCityDialog} centered>
        <Modal.Header closeButton>
          <Modal.Title>Rename City</Modal.Title>
        </Modal.Header>
        <Modal.Body>
          <Form
            onSubmit={(event) => {
              event.preventDefault();
              void confirmRenameCity();
            }}
          >
            <Form.Group controlId="rename-city-name">
              <Form.Label>Name</Form.Label>
              <Form.Control
                type="text"
                value={renameCityName}
                autoFocus
                disabled={isRenaming}
                onChange={(event) => setRenameCityName(event.target.value)}
              />
            </Form.Group>
          </Form>
        </Modal.Body>
        <Modal.Footer>
          <Button variant="secondary" onClick={closeRenameCityDialog} disabled={isRenaming}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void confirmRenameCity()}
            disabled={isRenaming || !renameCityName.trim()}
          >
            {isRenaming ? 'Saving…' : 'Rename'}
          </Button>
        </Modal.Footer>
      </Modal>
      {children}
    </div>
  );
}

interface ContextMenuRowProps {
  title: string;
  onSelect: () => void;
}

function ContextMenuRow({ title, onSelect }: ContextMenuRowProps) {
  return (
    <li className="context-menu-item select-none" style={{ cursor: 'pointer' }} onClick={onSelect}>
      {title}
    </li>
  );
}
