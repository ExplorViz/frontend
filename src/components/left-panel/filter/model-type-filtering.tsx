import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { getLabelForModelType, sortModelTypes } from 'explorviz-frontend/src/utils/landscape/model-types';
import { useShallow } from 'zustand/react/shallow';
import ColorSwatch from 'explorviz-frontend/src/components/left-panel/filter/color-swatch';
import { FilterHintRow, FilterSwitchRow } from 'explorviz-frontend/src/components/left-panel/filter/filter-group';

export default function ModelTypeFiltering() {
  const { hiddenModelTypes, toggleModelTypeVisibility } = useVisualizationStore(
    useShallow((state) => ({
      hiddenModelTypes: state.hiddenModelTypes,
      toggleModelTypeVisibility: state.actions.toggleModelTypeVisibility,
    }))
  );
  const buildingColorOverrides = useUserSettingsStore((state) => state.visualizationSettings.buildingColorOverrides);
  const buildingColor = useUserSettingsStore((state) => state.visualizationSettings.buildingColor);
  const buildings = useModelStore((state) => state.buildings);

  const buildingTypesInLandscape = sortModelTypes(
    Array.from(
      new Set([
        ...Object.values(buildings)
          .map((m) => m.type)
          .filter((t) => !!t),
        ...hiddenModelTypes,
      ])
    )
  );

  if (buildingTypesInLandscape.length === 0) {
    return <FilterHintRow>No buildings loaded yet.</FilterHintRow>;
  }

  return (
    <>
      {buildingTypesInLandscape.map((type) => {
        const color = buildingColorOverrides.value.modelType[type] ?? buildingColor.value;
        const label = getLabelForModelType(type) ?? type;

        return (
          <FilterSwitchRow
            key={type}
            name={label}
            prefix={<ColorSwatch color={color} />}
            checked={!hiddenModelTypes.has(type)}
            onToggle={() => toggleModelTypeVisibility(type)}
          />
        );
      })}
    </>
  );
}
