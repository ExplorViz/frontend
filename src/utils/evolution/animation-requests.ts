import { AnimationDeltaWindow, AnimationSkeleton, AnimationWindow } from 'explorviz-frontend/src/schemes/animation';
import {
  fetchFromLandscapeService,
  landscapeResourceUrl,
} from 'explorviz-frontend/src/utils/evolution/evolution-requests';

export function fetchAnimationWindow(
  repositoryName: string,
  start?: number,
  count?: number,
  granularity?: number,
  groupBy?: string,
  bucketSize?: number
): Promise<AnimationWindow> {
  const base = landscapeResourceUrl('structure/evolution', repositoryName, 'animation');
  const params = new URLSearchParams();
  if (start !== undefined) params.set('start', String(start));
  if (count !== undefined) params.set('count', String(count));
  if (granularity !== undefined) params.set('granularity', String(granularity));
  if (groupBy !== undefined) params.set('groupBy', groupBy);
  if (bucketSize !== undefined) params.set('bucketSize', String(bucketSize));
  return fetchFromLandscapeService<AnimationWindow>(withQuery(base, params));
}

export function fetchAnimationDeltaWindow(
  repositoryName: string,
  start?: number,
  count?: number,
  granularity?: number,
  groupBy?: string,
  bucketSize?: number,
  agingWindow?: number,
  rangeFrom?: number,
  rangeTo?: number
): Promise<AnimationDeltaWindow> {
  const base = landscapeResourceUrl('structure/evolution', repositoryName, 'animation', 'delta');
  const params = new URLSearchParams();
  if (start !== undefined) params.set('start', String(start));
  if (count !== undefined) params.set('count', String(count));
  if (granularity !== undefined) params.set('granularity', String(granularity));
  if (groupBy !== undefined) params.set('groupBy', groupBy);
  if (bucketSize !== undefined) params.set('bucketSize', String(bucketSize));
  if (agingWindow !== undefined) params.set('agingWindow', String(agingWindow));
  if (rangeFrom !== undefined) params.set('rangeFrom', String(rangeFrom));
  if (rangeTo !== undefined) params.set('rangeTo', String(rangeTo));
  return fetchFromLandscapeService<AnimationDeltaWindow>(withQuery(base, params));
}

export function fetchAnimationSkeleton(
  repositoryName: string,
  rangeFrom?: number,
  rangeTo?: number
): Promise<AnimationSkeleton> {
  const base = landscapeResourceUrl('structure/evolution', repositoryName, 'animation', 'skeleton');
  const params = new URLSearchParams();
  if (rangeFrom !== undefined) params.set('rangeFrom', String(rangeFrom));
  if (rangeTo !== undefined) params.set('rangeTo', String(rangeTo));
  return fetchFromLandscapeService<AnimationSkeleton>(withQuery(base, params));
}

function withQuery(url: string, params: URLSearchParams): string {
  const query = params.toString();
  return query ? `${url}?${query}` : url;
}
