import { VisualizationSettings } from 'explorviz-frontend/src/utils/settings/settings-schemas';

export type SerializedRoom = {
  landscape: SerializedLandscape;
  highlightedEntities: SerializedHighlightedEntity[];
  closedComponentIds: string[];
  /** The closed Cities; missing in Snapshots saved before Cities could be closed. */
  closedCityIds?: string[];
  popups: SerializedPopup[];
  annotations?: SerializedAnnotation[];
  visualizationSettings?: VisualizationSettings;
};

export type SerializedLandscape = {
  landscapeToken: string | undefined;
  timestamp: bigint;
};

type SerializedHighlightedEntity = {
  userId: string;
  entityId: string;
};

export type SerializedPopup = {
  userId: string | null;
  entityId: string;
  menuId: string | null | undefined;
  mouseX?: number;
  mouseY?: number;
};

export type SerializedAnnotation = {
  objectId: string | null;
  annotationId: number;
  userId: string;
  entityId: string | undefined;
  menuId: string | null | undefined;
  annotationText: string;
  annotationTitle: string;
  owner: string;
  shared: boolean;
  inEdit: boolean;
  lastEditor: string;
  mouseX?: number;
  mouseY?: number;
  wasMoved?: boolean;
  hidden?: boolean;
  minimized?: boolean;
};
