import IgnoredSelectionBadge from 'explorviz-frontend/src/components/bottom-bar/social-metrics/ignored-selection-badge';
import useHeatmapSocialMetric from 'explorviz-frontend/src/components/bottom-bar/social-metrics/use-heatmap-social-metric';
import HelpTooltip from 'explorviz-frontend/src/components/ui/help-tooltip';
import { ContributorDto } from 'explorviz-frontend/src/utils/evolution/evolution-requests';
import { useSocialMetricsStore } from 'explorviz-frontend/src/stores/evolution/social-metrics';
import { useState } from 'react';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import { useShallow } from 'zustand/react/shallow';

const displayName = (c: ContributorDto): string => c.githubLogin || c.gitUsername || c.email || `#${c.contributorId}`;

const isBot = (c: ContributorDto): boolean => displayName(c).toLowerCase().includes('[bot]');

type Preset = 'all' | 'none' | 'core' | 'edge' | 'human';

const PRESETS: { key: Preset; label: string; title: string; filter: (c: ContributorDto) => boolean }[] = [
  { key: 'all', label: 'All', title: 'Select everyone', filter: () => true },
  { key: 'none', label: 'None', title: 'Clear the selection', filter: () => false },
  { key: 'core', label: 'Core', title: 'Top contributors making >= 80% of all commits', filter: (c) => c.isCore },
  { key: 'edge', label: 'Edge', title: 'Everyone outside of core', filter: (c) => !c.isCore },
  { key: 'human', label: 'Human', title: 'Excludes bots (names containing “[bot]”)', filter: (c) => !isBot(c) },
];

// Below this, the list fits at a glance and a search field would only take up room
const MIN_CONTRIBUTORS_FOR_SEARCH = 8;

type SortOrder = 'commits' | 'name';

const COMPARATORS: Record<SortOrder, (a: ContributorDto, b: ContributorDto) => number> = {
  commits: (a, b) => b.commitCount - a.commitCount || displayName(a).localeCompare(displayName(b)),
  name: (a, b) => displayName(a).localeCompare(displayName(b), undefined, { sensitivity: 'base' }),
};

const sameIds = (a: Set<number>, b: Set<number>) => a.size === b.size && [...a].every((id) => b.has(id));

export default function ContributorSelection() {
  const { contributors, selectedContributorIds, setSelectedContributorIds } = useSocialMetricsStore(
    useShallow((state) => ({
      contributors: state.contributors,
      selectedContributorIds: state.selectedContributorIds,
      setSelectedContributorIds: state.setSelectedContributorIds,
    }))
  );
  const [query, setQuery] = useState('');
  const [sortOrder, setSortOrder] = useState<SortOrder>('commits');
  const heatmapMetric = useHeatmapSocialMetric();
  const isIgnored = heatmapMetric !== null && !heatmapMetric.info.usesContributorSelection;

  const toggle = (id: number) => {
    const next = new Set(selectedContributorIds);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    setSelectedContributorIds(next);
  };

  const idsOf = (filter: (c: ContributorDto) => boolean) =>
    new Set(contributors.filter(filter).map((c) => c.contributorId));

  // Several presets can describe the same selection (e.g. All and Human without bots), all are shown active
  const isPresetActive = (filter: (c: ContributorDto) => boolean) => sameIds(idsOf(filter), selectedContributorIds);

  const normalizedQuery = query.trim().toLowerCase();
  const visibleContributors = (
    normalizedQuery
      ? contributors.filter((c) =>
          [c.githubLogin, c.gitUsername, c.email].some((name) => name?.toLowerCase().includes(normalizedQuery))
        )
      : [...contributors]
  ).sort(COMPARATORS[sortOrder]);
  const totalCommits = contributors.reduce((sum, c) => sum + c.commitCount, 0);
  const maxCommits = Math.max(1, ...contributors.map((c) => c.commitCount));

  return (
    <div className={`social-metrics-control-block social-metrics-contributors${isIgnored ? ' is-ignored' : ''}`}>
      <div className="social-metrics-control-header">
        <span className="social-metrics-control-label">
          Contributors
          <HelpTooltip
            title="Restrict contributor-based metrics to the selected contributors. Presets replace the selection; hover them for details."
            placement="top"
          />
        </span>
        {isIgnored && <IgnoredSelectionBadge metric={heatmapMetric.info} />}
        <span className="social-metrics-selection-count">
          {selectedContributorIds.size} / {contributors.length} selected
        </span>
      </div>
      <div className="social-metrics-preset-group">
        {PRESETS.map((p) => (
          <Button
            key={p.key}
            size="sm"
            variant={isPresetActive(p.filter) ? 'secondary' : 'outline-secondary'}
            title={p.title}
            onClick={() => setSelectedContributorIds(idsOf(p.filter))}
          >
            {p.label}
          </Button>
        ))}
      </div>
      <div className="social-metrics-list-tools">
        {contributors.length >= MIN_CONTRIBUTORS_FOR_SEARCH && (
          <Form.Control
            type="search"
            size="sm"
            placeholder="Filter contributors…"
            aria-label="Filter contributors"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}
        <Form.Select
          size="sm"
          aria-label="Sort contributors"
          className="social-metrics-sort-select"
          value={sortOrder}
          onChange={(e) => setSortOrder(e.target.value as SortOrder)}
        >
          <option value="commits">Most commits</option>
          <option value="name">Name</option>
        </Form.Select>
      </div>
      <div className="social-metrics-contributor-list">
        {visibleContributors.map((c) => (
          <Form.Check
            key={c.contributorId}
            type="checkbox"
            id={`social-contributor-${c.contributorId}`}
            checked={selectedContributorIds.has(c.contributorId)}
            onChange={() => toggle(c.contributorId)}
            label={
              <span className="social-metrics-contributor-row" title={c.email || undefined}>
                <img
                  className="social-metrics-avatar"
                  src={c.avatarUrl || '/images/default-avatar.svg'}
                  alt=""
                  loading="lazy"
                />
                <span className="social-metrics-contributor-name">{displayName(c)}</span>
                {c.isCore && <span className="social-metrics-core-badge">core</span>}
                <span
                  className="social-metrics-commit-share"
                  title={`${c.commitCount} commits, ${formatShare(c.commitCount, totalCommits)} of all`}
                >
                  <span
                    className="social-metrics-commit-bar"
                    style={{ width: `${(c.commitCount / maxCommits) * 100}%` }}
                    aria-hidden
                  />
                </span>
                <span className="social-metrics-commit-count">{c.commitCount}</span>
              </span>
            }
          />
        ))}
        {visibleContributors.length === 0 && (
          <span className="social-metrics-empty-hint">No contributor matches “{query.trim()}”</span>
        )}
      </div>
      {selectedContributorIds.size === 0 && (
        <span className="social-metrics-warning">Select at least one contributor to update the metrics.</span>
      )}
    </div>
  );
}

function formatShare(part: number, total: number): string {
  if (total === 0) return '0%';
  const percent = (part / total) * 100;
  return percent > 0 && percent < 1 ? '<1%' : `${Math.round(percent)}%`;
}
