import { FlatLandscapeEntityType } from 'explorviz-frontend/src/schemes/flat-landscape';

/** The kind of a model entity: a City, District, Building or a communication between them. */
export type EntityType = FlatLandscapeEntityType | 'communication';
