import { useEntityFilteringStore } from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { useEvolutionDataFetchServiceStore } from 'explorviz-frontend/src/stores/evolution/evolution-data-fetch-service';
import { withFilteredCommitMetrics } from 'explorviz-frontend/src/utils/evolution-data-helpers';
import {
  FilteredCommitMetrics,
  RepoNameCommitTreeMap,
} from 'explorviz-frontend/src/utils/evolution-schemes/evolution-data';
import { useEffect, useMemo, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';

export type FilteredCommitMetricsState = {
  /**
   * The commit trees to display. With filtering, the selected repository's commits carry their metrics
   * over only the files the entity filter keeps, once these arrived.
   */
  repoNameCommitTreeMap: RepoNameCommitTreeMap;
  /** Whether metrics are filtered, i.e. filtering is asked for and an inclusion or exclusion is set. */
  isFiltering: boolean;
  /** Whether the filtered metrics for the current filter are still being fetched. */
  isLoading: boolean;
  error: string | null;
};

type FetchedMetrics = {
  requestKey: string;
  metricsByHash: Record<string, FilteredCommitMetrics>;
};

function nonBlankValues(options: readonly { value: string }[]): string[] {
  return options.map((option) => option.value).filter((value) => value.trim().length > 0);
}

/**
 * Applies the inclusion and exclusion expressions of the entity filter to the commit metrics of the
 * selected repository, which the landscape service sums for every commit over only the files the
 * expressions keep.
 */
export default function useFilteredCommitMetrics(
  repoNameCommitTreeMap: RepoNameCommitTreeMap,
  repoName: string,
  apply: boolean
): FilteredCommitMetricsState {
  const { inclusionExpressions, exclusionExpressions } = useEntityFilteringStore(
    useShallow((state) => ({
      inclusionExpressions: state.inclusionExpressions,
      exclusionExpressions: state.exclusionExpressions,
    }))
  );
  const inclusions = useMemo(() => nonBlankValues(inclusionExpressions), [inclusionExpressions]);
  const exclusions = useMemo(() => nonBlankValues(exclusionExpressions), [exclusionExpressions]);

  const commitTree = repoNameCommitTreeMap.get(repoName);
  const isFiltering = apply && commitTree !== undefined && (inclusions.length > 0 || exclusions.length > 0);
  const requestKey = JSON.stringify([repoName, inclusions, exclusions]);

  // Commits whose files finished being analyzed get metrics, so their number tells when to ask again.
  const accumulatedCommitCount = useMemo(
    () =>
      commitTree?.branches.reduce(
        (count, branch) => count + branch.commits.filter((commit) => commit.hasAccumulatedMetrics).length,
        0
      ) ?? 0,
    [commitTree]
  );

  const [fetched, setFetched] = useState<FetchedMetrics | null>(null);
  const [loadingKey, setLoadingKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isFiltering) {
      return;
    }

    let cancelled = false;
    setLoadingKey(requestKey);
    setError(null);
    useEvolutionDataFetchServiceStore
      .getState()
      .fetchFilteredCommitMetrics(repoName, {
        inclusionExpressions: inclusions,
        exclusionExpressions: exclusions,
      })
      .then((metricsByHash) => {
        if (!cancelled) {
          setFetched({ requestKey, metricsByHash });
        }
      })
      .catch((reason: unknown) => {
        if (!cancelled) {
          setError(reason instanceof Error ? reason.message : String(reason));
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingKey(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isFiltering, requestKey, accumulatedCommitCount]);

  const displayedMap = useMemo(() => {
    if (!isFiltering || !commitTree || fetched?.requestKey !== requestKey) {
      return repoNameCommitTreeMap;
    }
    const map: RepoNameCommitTreeMap = new Map(repoNameCommitTreeMap);
    map.set(repoName, withFilteredCommitMetrics(commitTree, fetched.metricsByHash));
    return map;
  }, [isFiltering, repoNameCommitTreeMap, commitTree, repoName, fetched, requestKey]);

  return {
    repoNameCommitTreeMap: displayedMap,
    isFiltering,
    isLoading: isFiltering && (loadingKey === requestKey || fetched?.requestKey !== requestKey) && error === null,
    error: isFiltering ? error : null,
  };
}
