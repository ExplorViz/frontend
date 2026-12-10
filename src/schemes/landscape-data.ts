import { CommSummary } from 'explorviz-frontend/src/schemes/dynamic/communication';
import { DynamicLandscapeData } from 'explorviz-frontend/src/schemes/telemetry/traces';

import { FlatLandscape } from 'explorviz-frontend/src/schemes/flat-landscape';

export interface LandscapeData {
  dynamicLandscapeData: DynamicLandscapeData;
  aggregatedFileCommunication: CommSummary;
  flatLandscapeData: FlatLandscape;
}
