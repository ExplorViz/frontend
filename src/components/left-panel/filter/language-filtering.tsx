import { InfoIcon } from '@primer/octicons-react';
import { useEntityFilteringStore } from 'explorviz-frontend/src/stores/interaction/entity-filtering-store';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { useVisualizationStore } from 'explorviz-frontend/src/stores/visualization-store';
import { Language } from 'explorviz-frontend/src/schemes/flat-landscape';
import { getLabelForLanguage } from 'explorviz-frontend/src/utils/landscape/languages';
import OverlayTrigger from 'react-bootstrap/OverlayTrigger';
import Tooltip from 'react-bootstrap/Tooltip';
import { useShallow } from 'zustand/react/shallow';
import ColorSwatch from 'explorviz-frontend/src/components/left-panel/filter/color-swatch';
import { FilterHintRow, FilterSwitchRow } from 'explorviz-frontend/src/components/left-panel/filter/filter-group';

function LanguageFileExtensionInfo({ language }: { readonly language: Language }) {
  const extensionStats = useEntityFilteringStore((state) => state.baselineLanguageFileExtensionStats[language] ?? []);

  if (extensionStats.length === 0) {
    return null;
  }

  return (
    <OverlayTrigger
      placement="right"
      trigger={['hover', 'focus']}
      overlay={
        <Tooltip className="language-filter-extension-tooltip">
          <div className="text-start">
            {extensionStats.map(([extension, count]) => (
              <div key={extension}>
                {extension}: {count}
              </div>
            ))}
          </div>
        </Tooltip>
      }
    >
      <button
        type="button"
        className="language-filter-info-button"
        aria-label={`File extensions for ${getLabelForLanguage(language) ?? language}`}
        onClick={(event) => {
          event.preventDefault();
          event.stopPropagation();
        }}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <InfoIcon size={14} />
      </button>
    </OverlayTrigger>
  );
}

export default function LanguageFiltering() {
  const baselineLanguageStats = useEntityFilteringStore((state) => state.baselineLanguageStats);
  const { hiddenLanguages, toggleLanguageVisibility } = useVisualizationStore(
    useShallow((state) => ({
      hiddenLanguages: state.hiddenLanguages,
      toggleLanguageVisibility: state.actions.toggleLanguageVisibility,
    }))
  );

  const buildingColorOverrides = useUserSettingsStore((state) => state.visualizationSettings.buildingColorOverrides);
  const buildingColor = useUserSettingsStore((state) => state.visualizationSettings.buildingColor);

  if (baselineLanguageStats.length === 0) {
    return <FilterHintRow>No buildings loaded yet.</FilterHintRow>;
  }

  return (
    <>
      {baselineLanguageStats.map(([language, count]) => {
        const color =
          buildingColorOverrides.value.language[language] ??
          buildingColorOverrides.value.modelType['code'] ??
          buildingColor.value;
        const label = getLabelForLanguage(language) ?? language;

        return (
          <FilterSwitchRow
            key={language}
            name={label}
            prefix={<ColorSwatch color={color} />}
            suffix={
              <>
                <span className="language-filter-count">{count}</span>
                <LanguageFileExtensionInfo language={language} />
              </>
            }
            checked={!hiddenLanguages.has(language)}
            onToggle={() => toggleLanguageVisibility(language)}
          />
        );
      })}
    </>
  );
}
