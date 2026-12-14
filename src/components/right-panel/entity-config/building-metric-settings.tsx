import { LinkIcon, UnlinkIcon } from '@primer/octicons-react';
import RangeSetting from 'explorviz-frontend/src/components/right-panel/settings/range-setting';
import SelectSetting from 'explorviz-frontend/src/components/right-panel/settings/select-setting';
import useDisabledMetrics from 'explorviz-frontend/src/hooks/useDisabledMetrics';
import { useCommitTreeStateStore } from 'explorviz-frontend/src/stores/evolution/commit-tree-state';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import {
  BUILDING_CONFIG_METRIC_OPTIONS,
  BUILDING_DIMENSION_SETTINGS,
  BUILDING_FOOTPRINT_SETTING_ID,
  BUILDING_METRIC_ANCHOR_SETTING_ID,
  BUILDING_METRIC_MAPPING_SETTING_ID,
  BuildingDimension,
} from 'explorviz-frontend/src/settings/building-config-settings';
import { formatBuildingMetricDisplayName } from 'explorviz-frontend/src/settings/building-metrics';
import { getSelectableMetrics } from 'explorviz-frontend/src/settings/metric-settings';
import {
  SelectedBuildingMetric,
  isSettingDependencyMet,
  VisualizationSettingId,
  VisualizationSettings,
} from 'explorviz-frontend/src/settings/settings-schemas';
import { useState } from 'react';

function formatBuildingMetricOptionLabel(option: unknown, isCommitComparisonMode: boolean): string {
  return formatBuildingMetricDisplayName(option as SelectedBuildingMetric, isCommitComparisonMode);
}

function areWidthAndDepthLinkedByDefault(settings: VisualizationSettings): boolean {
  const widthMetric = settings.buildingWidthMetric.value;
  const depthMetric = settings.buildingDepthMetric.value;
  const widthMultiplier = settings.buildingWidthMultiplier.value;
  const depthMultiplier = settings.buildingDepthMultiplier.value;

  return widthMetric === depthMetric && widthMultiplier === depthMultiplier;
}

function DimensionMetricCard({
  dimension,
  isCommitComparisonMode,
  onMetricChange,
  onMultiplierChange,
}: {
  dimension: BuildingDimension;
  isCommitComparisonMode: boolean;
  onMetricChange: (settingId: VisualizationSettingId, value: unknown) => void;
  onMultiplierChange: (settingId: VisualizationSettingId, value: number) => void;
}) {
  const visualizationSettings = useUserSettingsStore((state) => state.visualizationSettings);
  const disabledMetrics = useDisabledMetrics();
  const { label, metricSettingId, multiplierSettingId } = BUILDING_DIMENSION_SETTINGS[dimension];
  const metricValue = visualizationSettings[metricSettingId].value;
  const showMultiplier =
    metricValue !== SelectedBuildingMetric.None &&
    isSettingDependencyMet(visualizationSettings[multiplierSettingId].dependsOn, visualizationSettings);

  return (
    <div className="entity-config-block">
      <div className="entity-config-block-head">
        <span className="entity-config-block-title">{label}</span>
        <span className="entity-config-block-caption">Maps a metric to building {label.toLowerCase()}</span>
      </div>
      <SelectSetting
        settingId={metricSettingId}
        options={getSelectableMetrics(BUILDING_CONFIG_METRIC_OPTIONS, disabledMetrics, String(metricValue))}
        onChange={onMetricChange}
        formatOptionLabel={(option) => formatBuildingMetricOptionLabel(option, isCommitComparisonMode)}
      />
      {showMultiplier && <RangeSetting settingId={multiplierSettingId} onChange={onMultiplierChange} />}
    </div>
  );
}

export default function BuildingMetricSettings() {
  const currentSelectedRepo = useCommitTreeStateStore((state) => state._currentSelectedRepositoryName);
  const selectedCommitCount =
    useCommitTreeStateStore((state) => state._selectedCommits.get(currentSelectedRepo)?.length) ?? 0;
  const isCommitComparisonMode = selectedCommitCount >= 2;

  const visualizationSettings = useUserSettingsStore((state) => state.visualizationSettings);
  const updateUserSetting = useUserSettingsStore((state) => state.updateSetting);
  const showErrorToastMessage = useToastHandlerStore((state) => state.showErrorToastMessage);

  const [areWidthDepthLinked, setAreWidthDepthLinked] = useState(() =>
    areWidthAndDepthLinkedByDefault(useUserSettingsStore.getState().visualizationSettings)
  );

  const updateRangeSetting = (name: VisualizationSettingId, value: number) => {
    try {
      updateUserSetting(name, value);
    } catch (error: unknown) {
      showErrorToastMessage(error instanceof Error ? error.message : 'Failed to update setting.');
    }
  };

  const updateSelectSetting = (name: VisualizationSettingId, value: unknown) => {
    updateUserSetting(name, value);
  };

  const updateLinkedMetricSetting = (name: VisualizationSettingId, value: unknown) => {
    updateSelectSetting(name, value);

    if (!areWidthDepthLinked) {
      return;
    }

    if (name === 'buildingWidthMetric') {
      updateSelectSetting('buildingDepthMetric', value);
    } else if (name === 'buildingDepthMetric') {
      updateSelectSetting('buildingWidthMetric', value);
    }
  };

  const updateLinkedMultiplierSetting = (name: VisualizationSettingId, value: number) => {
    updateRangeSetting(name, value);

    if (!areWidthDepthLinked) {
      return;
    }

    if (name === 'buildingWidthMultiplier') {
      updateRangeSetting('buildingDepthMultiplier', value);
    } else if (name === 'buildingDepthMultiplier') {
      updateRangeSetting('buildingWidthMultiplier', value);
    }
  };

  const toggleWidthDepthLink = () => {
    if (areWidthDepthLinked) {
      setAreWidthDepthLinked(false);
      return;
    }

    // Sync depth to width so both stay identical after linking.
    const widthMetric = visualizationSettings.buildingWidthMetric.value;
    const widthMultiplier = visualizationSettings.buildingWidthMultiplier.value;
    updateSelectSetting('buildingDepthMetric', widthMetric);
    updateRangeSetting('buildingDepthMultiplier', widthMultiplier);
    setAreWidthDepthLinked(true);
  };

  return (
    <>
      <p className="eviz-row eviz-hint">
        Choose which code and social activity metrics control building size. Use multipliers to fine tune the visual
        scale.
        {isCommitComparisonMode &&
          ' With two commits selected, dimensions reflect the absolute difference between the commits.'}
      </p>

      <SelectSetting settingId={BUILDING_METRIC_MAPPING_SETTING_ID} onChange={updateSelectSetting} />
      {isSettingDependencyMet(
        visualizationSettings[BUILDING_METRIC_ANCHOR_SETTING_ID].dependsOn,
        visualizationSettings
      ) && <SelectSetting settingId={BUILDING_METRIC_ANCHOR_SETTING_ID} onChange={updateSelectSetting} />}

      <div className={`entity-config-link-group${areWidthDepthLinked ? ' linked' : ''}`}>
        <DimensionMetricCard
          dimension="width"
          isCommitComparisonMode={isCommitComparisonMode}
          onMetricChange={updateLinkedMetricSetting}
          onMultiplierChange={updateLinkedMultiplierSetting}
        />

        <div className="eviz-row">
          <span className="eviz-hint">
            {areWidthDepthLinked ? 'Width and depth stay in sync.' : 'Width and depth are set separately.'}
          </span>
          <button
            type="button"
            className={`eviz-button${areWidthDepthLinked ? ' primary' : ''}`}
            onClick={toggleWidthDepthLink}
            aria-pressed={areWidthDepthLinked}
            aria-label={areWidthDepthLinked ? 'Unlink width and depth settings' : 'Link width and depth settings'}
            title={
              areWidthDepthLinked
                ? 'Width and depth are linked. Click to unlink.'
                : 'Link width and depth so they stay in sync.'
            }
          >
            {areWidthDepthLinked ? <LinkIcon size={14} /> : <UnlinkIcon size={14} />}
            <span>{areWidthDepthLinked ? 'Linked' : 'Unlinked'}</span>
          </button>
        </div>

        <DimensionMetricCard
          dimension="depth"
          isCommitComparisonMode={isCommitComparisonMode}
          onMetricChange={updateLinkedMetricSetting}
          onMultiplierChange={updateLinkedMultiplierSetting}
        />
      </div>

      <DimensionMetricCard
        dimension="height"
        isCommitComparisonMode={isCommitComparisonMode}
        onMetricChange={updateSelectSetting}
        onMultiplierChange={updateRangeSetting}
      />

      <div className="entity-config-block">
        <div className="entity-config-block-head">
          <span className="entity-config-block-title">Base footprint</span>
          <span className="entity-config-block-caption">Default width and depth when no metric is selected</span>
        </div>
        <RangeSetting settingId={BUILDING_FOOTPRINT_SETTING_ID} onChange={updateRangeSetting} />
      </div>
    </>
  );
}
