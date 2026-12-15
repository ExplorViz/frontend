import { AnimationDeltaWindow, AnimationSkeleton, AnimationWindow } from 'explorviz-frontend/src/schemes/animation';
import {
  fetchFromLandscapeService,
  landscapeResourceUrl,
} from 'explorviz-frontend/src/utils/evolution/evolution-requests';

/**
 * The animation replays the first-parent history of `branchName` (as `git log --first-parent`
 * lists it). Without a branch, the landscape service uses the branch with the most commits.
 */
export function fetchAnimationWindow(
  repositoryName: string,
  branchName: string | undefined,
  start?: number,
  count?: number,
  granularity?: number,
  groupBy?: string,
  bucketSize?: number
): Promise<AnimationWindow> {
  const base = landscapeResourceUrl('structure/evolution', repositoryName, 'animation');
  const params = branchParams(branchName);
  if (start !== undefined) params.set('start', String(start));
  if (count !== undefined) params.set('count', String(count));
  if (granularity !== undefined) params.set('granularity', String(granularity));
  if (groupBy !== undefined) params.set('groupBy', groupBy);
  if (bucketSize !== undefined) params.set('bucketSize', String(bucketSize));
  return fetchFromLandscapeService<AnimationWindow>(withQuery(base, params));
}

export function fetchAnimationDeltaWindow(
  repositoryName: string,
  branchName: string | undefined,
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
  const params = branchParams(branchName);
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
  branchName: string | undefined,
  rangeFrom?: number,
  rangeTo?: number
): Promise<AnimationSkeleton> {
  const base = landscapeResourceUrl('structure/evolution', repositoryName, 'animation', 'skeleton');
  const params = branchParams(branchName);
  if (rangeFrom !== undefined) params.set('rangeFrom', String(rangeFrom));
  if (rangeTo !== undefined) params.set('rangeTo', String(rangeTo));
  return fetchFromLandscapeService<AnimationSkeleton>(withQuery(base, params));
}

function branchParams(branchName: string | undefined): URLSearchParams {
  const params = new URLSearchParams();
  if (branchName) params.set('branch', branchName);
  return params;
}

function withQuery(url: string, params: URLSearchParams): string {
  const query = params.toString();
  return query ? `${url}?${query}` : url;
}
