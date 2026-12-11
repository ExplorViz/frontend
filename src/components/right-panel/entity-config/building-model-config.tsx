import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { defaultVizSettings } from 'explorviz-frontend/src/settings/default-settings';
import {
  AppearanceOverrideGroupKey,
  BUILDING_GEOMETRY_OPTIONS,
  BuildingGeometryType,
} from 'explorviz-frontend/src/settings/settings-schemas';
import ColorPicker from 'explorviz-frontend/src/components/right-panel/settings/color-picker';
import OverrideList, {
  GeometryPicker,
} from 'explorviz-frontend/src/components/right-panel/entity-config/override-list';

interface BuildingModelConfigProps {
  overrideGroupKey: AppearanceOverrideGroupKey;
  values: readonly string[];
  formatValueLabel?(value: string): string | undefined;
}

export default function BuildingModelConfig({ overrideGroupKey, values, formatValueLabel }: BuildingModelConfigProps) {
  const buildingColorOverrides = useUserSettingsStore((state) => state.visualizationSettings.buildingColorOverrides);

  return (
    <OverrideList
      values={values}
      formatValueLabel={formatValueLabel}
      colorOf={(value) => buildingColorOverrides.value[overrideGroupKey][value]}
      renderItem={(value) => <BuildingModelConfigItem overrideGroupKey={overrideGroupKey} value={value} />}
    />
  );
}

interface BuildingModelConfigItemProps {
  overrideGroupKey: AppearanceOverrideGroupKey;
  value: string;
}

function BuildingModelConfigItem({ overrideGroupKey, value }: BuildingModelConfigItemProps) {
  const buildingColorOverrides = useUserSettingsStore((state) => state.visualizationSettings.buildingColorOverrides);
  const buildingGeometryOverrides = useUserSettingsStore(
    (state) => state.visualizationSettings.buildingGeometryOverrides
  );
  const updateSetting = useUserSettingsStore((state) => state.updateSetting);

  const selectedColor = buildingColorOverrides.value[overrideGroupKey][value];
  const selectedGeometry = buildingGeometryOverrides.value[overrideGroupKey][value];

  const handleChangeColor = (newColor: string | undefined) => {
    updateSetting('buildingColorOverrides', {
      ...buildingColorOverrides.value,
      [overrideGroupKey]: {
        ...buildingColorOverrides.value[overrideGroupKey],
        [value]: newColor,
      },
    });
  };

  const handleResetColor = () => {
    const defaultValue = defaultVizSettings.buildingColorOverrides.value[overrideGroupKey][value];
    handleChangeColor(defaultValue);
  };

  const handleChangeGeometry = (newGeometry: BuildingGeometryType | undefined) => {
    updateSetting('buildingGeometryOverrides', {
      ...buildingGeometryOverrides.value,
      [overrideGroupKey]: {
        ...buildingGeometryOverrides.value[overrideGroupKey],
        [value]: newGeometry,
      },
    });
  };

  const handleResetGeometry = () => {
    const defaultValue = defaultVizSettings.buildingGeometryOverrides.value[overrideGroupKey][value];
    handleChangeGeometry(defaultValue);
  };

  const defaultGeometry = defaultVizSettings.buildingGeometryOverrides.value[overrideGroupKey][value];

  return (
    <>
      <ColorPicker
        label="Building color"
        initialValue={null}
        value={selectedColor}
        onChange={(v) => (v !== null ? handleChangeColor(v) : handleResetColor())}
      />
      <GeometryPicker
        value={value}
        options={BUILDING_GEOMETRY_OPTIONS}
        selected={selectedGeometry}
        modified={selectedGeometry !== defaultGeometry}
        onChange={handleChangeGeometry}
        onReset={handleResetGeometry}
      />
    </>
  );
}
