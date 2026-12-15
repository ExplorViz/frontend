import { SocialMetricDto } from 'explorviz-frontend/src/utils/evolution/evolution-requests';
import { Building, FlatLandscape, MetricValue } from 'explorviz-frontend/src/schemes/flat-landscape';

export type SocialMetricInfo = {
  /** Name to show to users. */
  label: string;
  /** What the metric measures and what a high value means. */
  description: string;
  /** Whether the contributor selection changes the metric. */
  usesContributorSelection: boolean;
  /** Whether the time frame changes the metric. */
  usesTimeFrame: boolean;
  /** Why a selection does not change the metric, if one does not. */
  ignoredSelectionReason?: string;
};

/** The social metrics, in the order in which they are listed. */
export const SOCIAL_METRIC_INFO = {
  commitCount: {
    label: 'Commit Count',
    description: 'Number of commits that changed the file.',
    usesContributorSelection: true,
    usesTimeFrame: true,
  },
  commitActivity: {
    label: 'Commit Activity',
    description: 'Number of commits that changed the file, normalized across the files of the commit.',
    usesContributorSelection: true,
    usesTimeFrame: true,
  },
  coreContributorActivity: {
    label: 'Core Contributor Activity',
    description: 'Share of the commits to the file made by core contributors, from 0 to 1.',
    usesContributorSelection: false,
    usesTimeFrame: true,
    ignoredSelectionReason: 'It always uses the automatically detected core contributors.',
  },
  knowledgeSilo: {
    label: 'Knowledge Silo',
    description:
      'Share of the commits to the file made by its single most active contributor, from 0 to 1. Files with fewer than 5 commits score 0.',
    usesContributorSelection: false,
    usesTimeFrame: true,
    ignoredSelectionReason: 'It always looks at the single most active contributor of each file.',
  },
  issueActivity: {
    label: 'Issue Activity',
    description: 'Issues linked to the file per line of code.',
    usesContributorSelection: false,
    usesTimeFrame: false,
    ignoredSelectionReason: 'It is based on issues, not on commits.',
  },
  reviewFriction: {
    label: 'Review Friction',
    description:
      'How long the merged pull requests that changed the file stayed open and how much they were discussed, from 0 to 1.',
    usesContributorSelection: false,
    usesTimeFrame: false,
    ignoredSelectionReason: 'It is based on pull requests, not on commits.',
  },
  knowledgeStaleness: {
    label: 'Knowledge Staleness',
    description:
      'Time since the file was last changed, relative to the history of the repository: 0 for a recent change, 1 for none at all.',
    usesContributorSelection: true,
    usesTimeFrame: true,
  },
  abandonedKnowledgeSilo: {
    label: 'Abandoned Knowledge Silo',
    description:
      'Knowledge Silo times Knowledge Staleness: high for files that one person knows and nobody has changed in a long time.',
    usesContributorSelection: false,
    usesTimeFrame: true,
    ignoredSelectionReason: 'It builds on Knowledge Silo, which looks at all contributors by design.',
  },
} as const satisfies Record<string, SocialMetricInfo>;

export type SocialMetricName = keyof typeof SOCIAL_METRIC_INFO;

export const SOCIAL_METRIC_NAMES = Object.keys(SOCIAL_METRIC_INFO) as SocialMetricName[];

export const SOCIAL_METRICS: ReadonlySet<string> = new Set(SOCIAL_METRIC_NAMES);

export function isSocialMetric(name: string): name is SocialMetricName {
  return SOCIAL_METRICS.has(name);
}

export function getSocialMetricInfo(name: string): SocialMetricInfo | undefined {
  return isSocialMetric(name) ? SOCIAL_METRIC_INFO[name] : undefined;
}

export type TimeRange = { from: number; to: number };

export type SocialMetricsFilter = {
  selectedContributorCount: number;
  contributorCount: number;
  /** The selected time frame, `null` for all of the available history. */
  timeRange: TimeRange | null;
};

const formatDay = (epochMs: number) =>
  new Date(epochMs).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' });

export function formatTimeRange(range: TimeRange): string {
  return `${formatDay(range.from)} – ${formatDay(range.to)}`;
}

/**
 * Describes the parts of the filter that narrow the given metric, e.g. "3 of 12 contributors · Mar 3, 2025 –
 * Jun 1, 2025". Returns null if nothing narrows it, so there is nothing to point out.
 */
export function describeSocialMetricsFilter(metricName: string, filter: SocialMetricsFilter): string | null {
  const info = getSocialMetricInfo(metricName);
  if (!info) {
    return null;
  }

  const parts: string[] = [];
  if (info.usesContributorSelection && filter.selectedContributorCount < filter.contributorCount) {
    parts.push(`${filter.selectedContributorCount} of ${filter.contributorCount} contributors`);
  }
  if (info.usesTimeFrame && filter.timeRange) {
    parts.push(formatTimeRange(filter.timeRange));
  }
  return parts.length > 0 ? parts.join(' · ') : null;
}

export type ActivityBin = { from: number; to: number; count: number };

/** Counts the given points in time in `binCount` bins of equal width that span the range. */
export function binActivity(times: readonly number[], range: TimeRange, binCount: number): ActivityBin[] {
  const span = Math.max(range.to - range.from, 1);
  const width = span / binCount;
  const bins: ActivityBin[] = Array.from({ length: binCount }, (_, i) => ({
    from: range.from + i * width,
    to: range.from + (i + 1) * width,
    count: 0,
  }));
  for (const time of times) {
    if (time < range.from || time > range.to) {
      continue;
    }
    bins[Math.min(Math.floor((time - range.from) / width), binCount - 1)].count++;
  }
  return bins;
}

function buildDtoIndexes(dtos: SocialMetricDto[]) {
  const byId = new Map<string, SocialMetricDto>();
  const byFilePath = new Map<string, SocialMetricDto>();

  for (const dto of dtos) {
    if (dto.fileRevisionId !== null && dto.fileRevisionId !== undefined) {
      byId.set(String(dto.fileRevisionId), dto);
    }
    if (dto.filePath) {
      byFilePath.set(dto.filePath, dto);
    }
  }
  return { byId, byFilePath };
}

function findDtoForBuilding(
  building: Building,
  byId: Map<string, SocialMetricDto>,
  byFilePath: Map<string, SocialMetricDto>
): SocialMetricDto | undefined {
  const byIdSearch = byId.get(building.id);
  if (byIdSearch) {
    return byIdSearch;
  }

  if (!building.fqn) {
    return undefined;
  }

  const splits = building.fqn.split('/');
  for (let i = 0; i < splits.length; i++) {
    const hit = byFilePath.get(splits.slice(i).join('/'));
    if (hit) {
      return hit;
    }
  }
  return undefined;
}

function withoutSocialMetrics(metrics: Record<string, MetricValue> | undefined): Record<string, MetricValue> {
  const result: Record<string, MetricValue> = {};

  for (const [name, value] of Object.entries(metrics ?? {})) {
    if (!SOCIAL_METRICS.has(name)) {
      result[name] = value;
    }
  }
  return result;
}

export function mergeSocialMetricsIntoFlatLandscape(
  flatLandscape: FlatLandscape,
  dtos: SocialMetricDto[]
): FlatLandscape {
  const { byId, byFilePath } = buildDtoIndexes(dtos);
  const matchedDtos = new Set<SocialMetricDto>();
  const buildings: Record<string, Building> = {};

  for (const [buildingId, building] of Object.entries(flatLandscape.buildings)) {
    const metrics = withoutSocialMetrics(building.metrics);
    const dto = findDtoForBuilding(building, byId, byFilePath);

    if (dto) {
      matchedDtos.add(dto);
      for (const [name, score] of Object.entries(dto.metrics)) {
        if (!SOCIAL_METRICS.has(name)) {
          continue;
        }
        // The raw score: scaling it for display is up to the heatmap, as for every other metric.
        metrics[name] = { current: score?.raw ?? null };
      }
    }

    buildings[buildingId] = { ...building, metrics };
  }

  const unmatchedCount = dtos.length - matchedDtos.size;
  if (unmatchedCount > 0) {
    console.warn(`Social metrics: ${unmatchedCount} of ${dtos.length} DTOs matched no building.`);
  }

  return { ...flatLandscape, buildings };
}
