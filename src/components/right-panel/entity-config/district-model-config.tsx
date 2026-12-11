import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { defaultVizSettings } from 'explorviz-frontend/src/settings/default-settings';
import { AppearanceOverrideGroupKey } from 'explorviz-frontend/src/settings/settings-schemas';
import ColorPicker from 'explorviz-frontend/src/components/right-panel/settings/color-picker';
import OverrideList from 'explorviz-frontend/src/components/right-panel/entity-config/override-list';

interface DistrictModelConfigProps {
  overrideGroupKey: AppearanceOverrideGroupKey;
  values: readonly string[];
  formatValueLabel?(value: string): string | undefined;
}

export default function DistrictModelConfig({ overrideGroupKey, values, formatValueLabel }: DistrictModelConfigProps) {
  const districtColorOverrides = useUserSettingsStore((state) => state.visualizationSettings.districtColorOverrides);

  return (
    <OverrideList
      values={values}
      formatValueLabel={formatValueLabel}
      colorOf={(value) => districtColorOverrides.value[overrideGroupKey][value]}
      renderItem={(value) => <DistrictModelConfigItem overrideGroupKey={overrideGroupKey} value={value} />}
    />
  );
}

interface DistrictModelConfigItemProps {
  overrideGroupKey: AppearanceOverrideGroupKey;
  value: string;
}

function DistrictModelConfigItem({ overrideGroupKey, value }: DistrictModelConfigItemProps) {
  const districtColorOverrides = useUserSettingsStore((state) => state.visualizationSettings.districtColorOverrides);
  const updateSetting = useUserSettingsStore((state) => state.updateSetting);

  const selectedColor = districtColorOverrides.value[overrideGroupKey][value];

  const handleChangeColor = (newColor: string | undefined) => {
    updateSetting('districtColorOverrides', {
      ...districtColorOverrides.value,
      [overrideGroupKey]: {
        ...districtColorOverrides.value[overrideGroupKey],
        [value]: newColor,
      },
    });
  };

  const handleResetColor = () => {
    const defaultValue = defaultVizSettings.districtColorOverrides.value[overrideGroupKey][value];
    handleChangeColor(defaultValue);
  };

  return (
    <ColorPicker
      label="District color"
      initialValue={null}
      value={selectedColor}
      onChange={(v) => (v !== null ? handleChangeColor(v) : handleResetColor())}
    />
  );
}
