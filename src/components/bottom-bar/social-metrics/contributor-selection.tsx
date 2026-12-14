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
  const visibleContributors = normalizedQuery
    ? contributors.filter((c) =>
        [c.githubLogin, c.gitUsername, c.email].some((name) => name?.toLowerCase().includes(normalizedQuery))
      )
    : contributors;

  return (
    <div className="social-metrics-control-block social-metrics-contributors">
      <div className="social-metrics-control-header">
        <span className="social-metrics-control-label">
          Contributors
          <HelpTooltip
            title="Restrict contributor-based metrics to the selected contributors. Presets replace the selection; hover them for details."
            placement="top"
          />
        </span>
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
                <span className="social-metrics-commit-count" title={`${c.commitCount} commits`}>
                  {c.commitCount}
                </span>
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
