import { AlertIcon } from '@primer/octicons-react';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { defaultVizSettings } from 'explorviz-frontend/src/settings/default-settings';
import {
  AppearanceOverrideGroupKey,
  CITY_GEOMETRY_OPTIONS,
  CityGeometryType,
} from 'explorviz-frontend/src/settings/settings-schemas';
import ColorPicker from 'explorviz-frontend/src/components/right-panel/settings/color-picker';
import OverrideList, {
  GeometryPicker,
} from 'explorviz-frontend/src/components/right-panel/entity-config/override-list';

interface CityModelConfigProps {
  overrideGroupKey: AppearanceOverrideGroupKey;
  values: readonly string[];
  formatValueLabel?(value: string): string | undefined;
}

export default function CityModelConfig({ overrideGroupKey, values, formatValueLabel }: CityModelConfigProps) {
  const cityColorOverrides = useUserSettingsStore((state) => state.visualizationSettings.cityColorOverrides);

  return (
    <OverrideList
      values={values}
      formatValueLabel={formatValueLabel}
      colorOf={(value) => cityColorOverrides.value[overrideGroupKey][value]}
      renderItem={(value) => <CityModelConfigItem overrideGroupKey={overrideGroupKey} value={value} />}
    />
  );
}

interface CityModelConfigItemProps {
  overrideGroupKey: AppearanceOverrideGroupKey;
  value: string;
}

function CityModelConfigItem({ overrideGroupKey, value }: CityModelConfigItemProps) {
  const cityColorOverrides = useUserSettingsStore((state) => state.visualizationSettings.cityColorOverrides);
  const cityGeometryOverrides = useUserSettingsStore((state) => state.visualizationSettings.cityGeometryOverrides);
  const updateSetting = useUserSettingsStore((state) => state.updateSetting);

  const selectedColor = cityColorOverrides.value[overrideGroupKey][value];
  const selectedGeometry = cityGeometryOverrides.value[overrideGroupKey][value];

  const handleChangeColor = (newColor: string | undefined) => {
    updateSetting('cityColorOverrides', {
      ...cityColorOverrides.value,
      [overrideGroupKey]: {
        ...cityColorOverrides.value[overrideGroupKey],
        [value]: newColor,
      },
    });
  };

  const handleResetColor = () => {
    const defaultValue = defaultVizSettings.cityColorOverrides.value[overrideGroupKey][value];
    handleChangeColor(defaultValue);
  };

  const handleChangeGeometry = (newGeometry: CityGeometryType | undefined) => {
    updateSetting('cityGeometryOverrides', {
      ...cityGeometryOverrides.value,
      [overrideGroupKey]: {
        ...cityGeometryOverrides.value[overrideGroupKey],
        [value]: newGeometry,
      },
    });
  };

  const handleResetGeometry = () => {
    const defaultValue = defaultVizSettings.cityGeometryOverrides.value[overrideGroupKey][value];
    handleChangeGeometry(defaultValue);
  };

  const defaultGeometry = defaultVizSettings.cityGeometryOverrides.value[overrideGroupKey][value];

  return (
    <>
      <ColorPicker
        label="City color"
        initialValue={null}
        value={selectedColor}
        onChange={(v) => (v !== null ? handleChangeColor(v) : handleResetColor())}
      />
      <GeometryPicker
        value={value}
        options={CITY_GEOMETRY_OPTIONS}
        selected={selectedGeometry}
        modified={selectedGeometry !== defaultGeometry}
        onChange={handleChangeGeometry}
        onReset={handleResetGeometry}
      />
      <p className="entity-config-note" role="note">
        <AlertIcon size={14} />
        <span>
          Geometry overrides are only applied to empty cities since internal city layouting requires a box geometry.
        </span>
      </p>
    </>
  );
}
