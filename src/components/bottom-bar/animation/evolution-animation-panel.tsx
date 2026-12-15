import { ChevronUpIcon, XIcon } from '@primer/octicons-react';
import {
  fetchAnimationDeltaWindow as fetchDeltaWindow,
  fetchAnimationSkeleton as fetchSkeleton,
  fetchAnimationWindow as fetchWindow,
} from 'explorviz-frontend/src/utils/evolution/animation-requests';
import {
  useEvolutionAnimationStore,
  WINDOW_SIZE,
} from 'explorviz-frontend/src/stores/evolution/evolution-animation-store';
import {
  applyEvolutionRenderingConfig,
  applySkeletonLayout,
  rememberLayoutBeforeAnimation,
} from 'explorviz-frontend/src/utils/evolution/evolution-rendering-setup';
import {
  anchorBesideLeftPanel,
  useFloatingPanel,
} from 'explorviz-frontend/src/components/bottom-bar/animation/floating-panel.ts';
import useDisabledMetrics from 'explorviz-frontend/src/hooks/useDisabledMetrics';
import { useCommitTreeStateStore } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import { useEvolutionDataRepositoryStore } from 'explorviz-frontend/src/stores/repos/evolution-data-repository';
import { branchHasAnalyzedCommits } from 'explorviz-frontend/src/utils/evolution/commits';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { getSelectableMetrics } from 'explorviz-frontend/src/settings/metric-settings';
import {
  BuildingMetricMapping,
  SELECTED_BUILDING_METRIC_OPTIONS,
} from 'explorviz-frontend/src/settings/settings-schemas';
import { useCallback, useEffect, useState } from 'react';
import Button from 'react-bootstrap/Button';
import Form from 'react-bootstrap/Form';
import Tab from 'react-bootstrap/Tab';
import Tabs from 'react-bootstrap/Tabs';
import { createPortal } from 'react-dom';
import { useShallow } from 'zustand/react/shallow';

const UNITS = [
  { label: 'Hour', ms: 3600000 },
  { label: 'Day', ms: 86400000 },
  { label: 'Week', ms: 604800000 },
  { label: 'Month', ms: 2592000000 },
];

export default function EvolutionAnimationPanel({ onClose }: { onClose: () => void }) {
  const {
    layoutMode,
    timeMode,
    speedMs,
    granularity,
    agingEnabled,
    agingCommits,
    agingMs,
    agingSteps,
    keepRemovedVisible,
    rangeFrom,
    rangeTo,
  } = useEvolutionAnimationStore(
    useShallow((state) => ({
      layoutMode: state.layoutMode,
      timeMode: state.timeMode,
      speedMs: state.speedMs,
      granularity: state.granularity,
      agingEnabled: state.agingEnabled,
      agingCommits: state.agingCommits,
      agingMs: state.agingMs,
      agingSteps: state.agingSteps,
      keepRemovedVisible: state.keepRemovedVisible,
      rangeFrom: state.rangeFrom,
      rangeTo: state.rangeTo,
    }))
  );
  const {
    setLayoutMode,
    setTimeMode,
    setSpeed,
    setGranularity,
    setBucketSize,
    setAgingEnabled,
    setAgingCommits,
    setAgingMs,
    setAgingSteps,
    setKeepRemovedVisible,
    setRange,
  } = useEvolutionAnimationStore.getState().actions;
  const [isLoading, setIsLoading] = useState(false);
  const anchorAtLeftPanel = useCallback(() => anchorBesideLeftPanel(8), []);

  const { ref, isMinimized, toggleMinimized, onDragStart } = useFloatingPanel(anchorAtLeftPanel, 8);

  const [timeCount, setTimeCount] = useState(1);
  const [timeUnit, setTimeUnit] = useState(86400000);
  const [agingTimeCount, setAgingTimeCount] = useState(Math.max(1, Math.round(agingMs / 2592000000)));
  const [agingTimeUnit, setAgingTimeUnit] = useState(2592000000);
  const disabledMetrics = useDisabledMetrics();
  const heightMetric = useUserSettingsStore((s) => s.visualizationSettings.buildingHeightMetric.value);
  const metricMapping = useUserSettingsStore((s) => s.visualizationSettings.buildingMetricMapping.value);
  const metricBuckets = useUserSettingsStore((s) => s.visualizationSettings.buildingMetricBuckets.value);
  const updateSetting = useUserSettingsStore((s) => s.updateSetting);

  const repositoryName = useCommitTreeStateStore((state) => state._currentSelectedRepositoryName);
  // The animation replays the branch that is selected in the commit tree, so the commit tree can
  // highlight the commit of the current frame on its branch line.
  const selectedBranchName = useCommitTreeStateStore(
    (state) => state._repoNameToSelectedBranchNameMap.get(state._currentSelectedRepositoryName) ?? ''
  );
  const setSelectedBranchNameForRepo = useCommitTreeStateStore((state) => state.setSelectedBranchNameForRepo);
  const commitTree = useEvolutionDataRepositoryStore((state) => state._repoNameCommitTreeMap.get(repositoryName));
  const branchNames = (commitTree?.branches ?? []).filter(branchHasAnalyzedCommits).map((branch) => branch.name);
  const hasFrames = useEvolutionAnimationStore((state) => state.totalCount > 0);

  //Sync when layout is toggeled
  useEffect(() => {
    rememberLayoutBeforeAnimation();
    useUserSettingsStore
      .getState()
      .updateSetting('buildingLayoutAlgorithm', layoutMode === 'spiral' ? 'spiral' : 'None');
    applySkeletonLayout();
  }, [layoutMode]);

  //On mount
  /*
  useEffect(() => {
    if (!repositoryName) return;

    useCommitTreeStateStore.getState().resetSelectedCommits();

    let cancelled = false;
    setIsLoading(true);
    const mountState = useEvolutionAnimationStore.getState();
    fetchSkeleton(repositoryName, mountState.rangeFrom, mountState.rangeTo)
      .then((skeleton) => {
        if (cancelled) return;
        useEvolutionAnimationStore.getState().actions.setSkeleton(skeleton);
      })
      .catch((e) => console.error('Failed to fetch animation frames:', e))
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);
  },[]);*/
  useEffect(() => {
    if (!repositoryName) return;
    useCommitTreeStateStore.getState().resetSelectedCommits();
  }, []);

  // Frames of another branch no longer apply, so switching the branch drops them.
  useEffect(() => {
    useEvolutionAnimationStore.getState().actions.setBranchName(selectedBranchName);
  }, [selectedBranchName]);

  const handleStart = async () => {
    if (!repositoryName) return;
    setIsLoading(true);
    try {
      useEvolutionAnimationStore.getState().actions.restart();
      let store = useEvolutionAnimationStore.getState();
      const actions = store.actions;

      rememberLayoutBeforeAnimation();
      useUserSettingsStore
        .getState()
        .updateSetting('buildingLayoutAlgorithm', store.layoutMode === 'spiral' ? 'spiral' : 'None');

      if (!store.stableFrame) {
        const skeleton = await fetchSkeleton(repositoryName, store.branchName, store.rangeFrom, store.rangeTo);
        actions.setSkeleton(skeleton);
        store = useEvolutionAnimationStore.getState();
      }

      if (store.deltaMode) {
        const firstWindow = await fetchDeltaWindow(
          repositoryName,
          store.branchName,
          0,
          WINDOW_SIZE,
          store.granularity,
          store.timeMode,
          store.bucketSize,
          store.loadedAgingWindow,
          store.rangeFrom,
          store.rangeTo
        );
        actions.setTotalCount(firstWindow.totalCount);
        actions.addDeltaFrames(firstWindow.frames);
      } else {
        const firstWindow = await fetchWindow(
          repositoryName,
          store.branchName,
          0,
          WINDOW_SIZE,
          store.granularity,
          store.timeMode,
          store.bucketSize
        );
        actions.setTotalCount(firstWindow.totalCount);
        actions.addFrames(firstWindow.frames);
      }
      actions.markBlockRequested(0);
      applyEvolutionRenderingConfig();
      applySkeletonLayout(useEvolutionAnimationStore.getState().stableFrame);
      useEvolutionAnimationStore.getState().actions.reapplyCurrentFrameVisuals();
      useEvolutionAnimationStore.getState().actions.setSpeed(speedMs);
    } catch (e) {
      console.error('Failed to fetch animation frames:', e);
    } finally {
      setIsLoading(false);
    }
  };
  const reloadAnimation = async () => {
    if (!repositoryName) return;
    const store = useEvolutionAnimationStore.getState();
    if (!store.stableFrame) return;
    if (store.deltaMode) {
      const win = await fetchDeltaWindow(
        repositoryName,
        store.branchName,
        0,
        WINDOW_SIZE,
        store.granularity,
        store.timeMode,
        store.bucketSize,
        store.loadedAgingWindow,
        store.rangeFrom,
        store.rangeTo
      );
      store.actions.setTotalCount(win.totalCount);
      store.actions.addDeltaFrames(win.frames);
    } else {
      const win = await fetchWindow(
        repositoryName,
        store.branchName,
        0,
        WINDOW_SIZE,
        store.granularity,
        store.timeMode,
        store.bucketSize
      );
      store.actions.setTotalCount(win.totalCount);
      store.actions.addFrames(win.frames);
    }
    store.actions.markBlockRequested(0);
  };
  const applyTimeBucket = (count: number, unitMs: number) => {
    setBucketSize(Math.max(1, count * unitMs));
    void reloadAnimation();
  };

  return createPortal(
    <div className={`evolution-animation-panel${isMinimized ? ' evolution-animation-panel--minimized' : ''}`} ref={ref}>
      <div className="evolution-animation-panel__header" onPointerDown={onDragStart}>
        <span className="fw-bold">Repo Evolution</span>
        <div className="evolution-animation-panel__header-actions">
          <button
            type="button"
            className="btn evolution-animation-panel__icon-button"
            title={isMinimized ? 'Maximize' : 'Minimize'}
            aria-label={isMinimized ? 'Maximize' : 'Minimize'}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={toggleMinimized}
          >
            <ChevronUpIcon size="small" className={isMinimized ? '' : 'hide-bottom-bar-icon-down'} />
          </button>
          <button
            type="button"
            className="btn evolution-animation-panel__icon-button"
            aria-label="Close"
            title="Close"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onClose}
          >
            <XIcon size="small" verticalAlign="middle" />
          </button>
        </div>
      </div>
      <Tabs defaultActiveKey="scope" className="mb-3" fill>
        <Tab eventKey="scope" title="Scope">
          <Form.Group className="mb-3">
            <Form.Label>Branch (first-parent commits)</Form.Label>
            <Form.Select
              size="sm"
              value={selectedBranchName}
              disabled={!repositoryName || branchNames.length === 0}
              onChange={(e) => setSelectedBranchNameForRepo(repositoryName, e.target.value)}
            >
              {branchNames.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </Form.Select>
          </Form.Group>
          <Form.Group className="mb-3">
            <Form.Label> Time frame (empty = whole history)</Form.Label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <Form.Control
                type="date"
                size="sm"
                value={rangeFrom ? new Date(rangeFrom).toISOString().slice(0, 10) : ''}
                onChange={(e) => setRange(e.target.value ? Date.parse(e.target.value + 'T00:00:00Z') : 0, rangeTo)}
              />
              <Form.Control
                type="date"
                size="sm"
                value={rangeTo ? new Date(rangeTo).toISOString().slice(0, 10) : ''}
                onChange={(e) => setRange(rangeFrom, e.target.value ? Date.parse(e.target.value + 'T23:59:59Z') : 0)}
              />
            </div>
          </Form.Group>
        </Tab>
        <Tab eventKey="animation" title="Animation">
          <Form.Group className="mb-3">
            <Form.Label>Layout</Form.Label>
            <div style={{ display: 'flex' }}>
              <Form.Check
                style={{ flex: 1 }}
                type="radio"
                label="Spiral"
                name="layoutMode"
                checked={layoutMode === 'spiral'}
                onChange={() => setLayoutMode('spiral')}
              />
              <Form.Check
                style={{ flex: 1 }}
                type="radio"
                label="City"
                name="layoutMode"
                checked={layoutMode === 'city'}
                onChange={() => setLayoutMode('city')}
              />
            </div>
          </Form.Group>

          <Form.Group className="mb-3">
            <Form.Label>Navigation Mode</Form.Label>
            <div style={{ display: 'flex' }}>
              <Form.Check
                style={{ flex: 1 }}
                type="radio"
                label="Commit"
                name="timeMode"
                checked={timeMode === 'commit'}
                onChange={() => {
                  setTimeMode('commit');
                  reloadAnimation();
                }}
              />
              <Form.Check
                style={{ flex: 1 }}
                type="radio"
                label="Time"
                name="timeMode"
                checked={timeMode === 'time'}
                onChange={() => {
                  setTimeMode('time');
                  reloadAnimation();
                }}
              />
            </div>
          </Form.Group>

          <Form.Group className="mb-4">
            <Form.Label>Speed: {speedMs}ms</Form.Label>
            <Form.Range
              min={200}
              max={3000}
              step={100}
              value={speedMs}
              onChange={(e) => setSpeed(Number(e.target.value))}
            />
          </Form.Group>

          {timeMode === 'commit' && (
            <Form.Group className="mb-3">
              <Form.Label>Commits per Frame: {granularity}</Form.Label>
              <Form.Control
                type="number"
                min={1}
                size="sm"
                value={granularity}
                onChange={(e) => {
                  setGranularity(Math.max(1, Number(e.target.value)));
                  reloadAnimation();
                }}
              />
            </Form.Group>
          )}

          {timeMode === 'time' && (
            <Form.Group className="mb-3">
              <Form.Label> Time-Bucket</Form.Label>
              <div style={{ display: 'flex', gap: '4px' }}>
                <Form.Control
                  type="number"
                  min={1}
                  size="sm"
                  value={timeCount}
                  style={{ width: '70px' }}
                  onChange={(e) => {
                    const c = Math.max(1, Number(e.target.value));
                    setTimeCount(c);
                    applyTimeBucket(c, timeUnit);
                  }}
                />
                <Form.Select
                  size="sm"
                  value={timeUnit}
                  onChange={(e) => {
                    const u = Number(e.target.value);
                    setTimeUnit(u);
                    applyTimeBucket(timeCount, u);
                  }}
                >
                  {UNITS.map((o) => (
                    <option key={o.ms} value={o.ms}>
                      {o.label}
                    </option>
                  ))}
                </Form.Select>
              </div>
            </Form.Group>
          )}
          <Form.Group className="mb-3">
            <Form.Label> Height Metric</Form.Label>
            <Form.Select
              size="sm"
              value={heightMetric}
              onChange={(e) => updateSetting('buildingHeightMetric', e.target.value)}
            >
              {getSelectableMetrics(SELECTED_BUILDING_METRIC_OPTIONS, disabledMetrics, heightMetric).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Form.Select>

            <Form.Label style={{ marginTop: '6px' }}>Strategy</Form.Label>
            <Form.Select
              size="sm"
              value={metricMapping}
              onChange={(e) => updateSetting('buildingMetricMapping', e.target.value)}
            >
              {Object.values(BuildingMetricMapping).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Form.Select>

            {metricMapping === BuildingMetricMapping.BucketCount && (
              <>
                <Form.Label style={{ marginTop: '6px' }}>Buckets</Form.Label>
                <Form.Control
                  type="number"
                  size="sm"
                  min={2}
                  max={10}
                  value={metricBuckets}
                  onChange={(e) => updateSetting('buildingMetricBuckets', Math.max(2, Number(e.target.value)))}
                />
              </>
            )}
          </Form.Group>
          {/*
          <Form.Group className="mb-3">
            <Form.Check
              type="switch"
              id="delta-switch"
              label="Delta Mode (Streaming)"
              checked={deltaMode}
              onChange={(e) => setDeltaMode(e.target.checked)}
              style={{ fontSize: '12px' }}
            />
          </Form.Group>
          */}
          <Form.Group className="mb-3">
            <Form.Check
              type="switch"
              id="keep-removed-switch"
              label="Keep deleted files visible"
              checked={keepRemovedVisible}
              onChange={(e) => setKeepRemovedVisible(e.target.checked)}
              style={{ fontSize: '12px' }}
            />
          </Form.Group>
          <Form.Group className="mb-3">
            <Form.Check
              type="switch"
              id="aging-switch"
              label="Aging (grey out)"
              checked={agingEnabled}
              onChange={(e) => setAgingEnabled(e.target.checked)}
              style={{ fontSize: '12px' }}
            />
            {agingEnabled && timeMode === 'commit' && (
              <>
                <Form.Label style={{ marginTop: '6px' }}>Grey out after: {agingCommits} Commits</Form.Label>
                <Form.Control
                  type="number"
                  min={1}
                  size="sm"
                  value={agingCommits}
                  onChange={(e) => setAgingCommits(Math.max(1, Number(e.target.value)))}
                />
              </>
            )}
            {agingEnabled && timeMode === 'time' && (
              <>
                <Form.Label style={{ marginTop: '6px' }}>Grey out after</Form.Label>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <Form.Control
                    type="number"
                    min={1}
                    size="sm"
                    value={agingTimeCount}
                    style={{ width: '70px' }}
                    onChange={(e) => {
                      const c = Math.max(1, Number(e.target.value));
                      setAgingTimeCount(c);
                      setAgingMs(c * agingTimeUnit);
                    }}
                  />
                  <Form.Select
                    size="sm"
                    value={agingTimeUnit}
                    onChange={(e) => {
                      const u = Number(e.target.value);
                      setAgingTimeUnit(u);
                      setAgingMs(agingTimeCount * u);
                    }}
                  >
                    {UNITS.map((o) => (
                      <option key={o.ms} value={o.ms}>
                        {o.label}
                      </option>
                    ))}
                  </Form.Select>
                </div>
              </>
            )}
            {agingEnabled && (
              <>
                <Form.Label style={{ marginTop: '6px' }}>Aging steps: {agingSteps}</Form.Label>
                <Form.Control
                  type="number"
                  min={1}
                  max={timeMode === 'commit' ? agingCommits : 10}
                  size="sm"
                  value={agingSteps}
                  onChange={(e) => setAgingSteps(Math.max(1, Number(e.target.value)))}
                />
              </>
            )}
          </Form.Group>
        </Tab>
      </Tabs>

      <Button
        variant="primary"
        size="sm"
        className="w-100"
        disabled={isLoading || !repositoryName || !selectedBranchName}
        onClick={handleStart}
      >
        {isLoading ? 'Loading...' : hasFrames ? 'Restart' : 'Start Animation'}
      </Button>
    </div>,
    document.body
  );
}
