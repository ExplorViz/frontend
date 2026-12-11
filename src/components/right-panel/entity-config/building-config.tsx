import BuildingMetricSettings from 'explorviz-frontend/src/components/right-panel/entity-config/building-metric-settings';
import useLanguagesInLandscape from 'explorviz-frontend/src/hooks/useLanguagesInLandscape';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { SUPPORTED_LANGUAGES } from 'explorviz-frontend/src/schemes/flat-landscape';
import {
  getLabelForLanguage,
  normalizeLanguage,
  sortLanguages,
} from 'explorviz-frontend/src/utils/landscape/languages';
import { getLabelForModelType, sortModelTypes } from 'explorviz-frontend/src/utils/landscape/model-types';
import { useMemo, useState } from 'react';
import SettingLabel from 'explorviz-frontend/src/components/right-panel/settings/setting-label';
import BuildingModelConfig from 'explorviz-frontend/src/components/right-panel/entity-config/building-model-config';

export default function BuildingConfig() {
  const buildings = useModelStore((state) => state.buildings);

  const languagesInLandscape = useLanguagesInLandscape();

  const buildingTypesInLandscape = sortModelTypes(
    Array.from(
      new Set(
        Object.values(buildings)
          .map((m) => m.type)
          .filter((t) => !!t)
      )
    )
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [showAllLanguages, setShowAllLanguages] = useState(() => languagesInLandscape.length === 0);

  const visibleLanguages = useMemo(() => {
    const baseLanguages =
      showAllLanguages || languagesInLandscape.length === 0 ? SUPPORTED_LANGUAGES : sortLanguages(languagesInLandscape);

    const normalizedQuery = searchQuery.trim().toLowerCase();
    if (!normalizedQuery) {
      return baseLanguages;
    }

    return baseLanguages.filter((language) => {
      const label = normalizeLanguage(language);
      return label.toLowerCase().includes(normalizedQuery) || language.toLowerCase().includes(normalizedQuery);
    });
  }, [languagesInLandscape, searchQuery, showAllLanguages]);

  return (
    <div className="panel-stack">
      <section className="panel-group" aria-labelledby="entity-config-metric-mapping-title">
        <header className="panel-group-header">
          <h6 className="panel-group-title" id="entity-config-metric-mapping-title">
            Metric mapping
          </h6>
        </header>
        <div className="panel-group-body entity-config-body">
          <BuildingMetricSettings />
        </div>
      </section>

      {buildingTypesInLandscape.length > 0 && (
        <section className="panel-group" aria-labelledby="entity-config-building-types-title">
          <header className="panel-group-header">
            <h6 className="panel-group-title" id="entity-config-building-types-title">
              Model types
            </h6>
          </header>
          <div className="panel-group-body entity-config-body">
            <p className="panel-row panel-hint">
              Set the color and geometry for buildings from different analysis types. Model types of buildings found in
              the current landscape are shown by default.
            </p>
            <BuildingModelConfig
              overrideGroupKey="modelType"
              values={buildingTypesInLandscape}
              formatValueLabel={getLabelForModelType}
            />
          </div>
        </section>
      )}

      <section className="panel-group" aria-labelledby="entity-config-languages-title">
        <header className="panel-group-header">
          <h6 className="panel-group-title" id="entity-config-languages-title">
            Programming languages
          </h6>
        </header>
        <div className="panel-group-body entity-config-body">
          <p className="panel-row panel-hint">
            Set the color and geometry for each programming language. Languages found in the current landscape are shown
            by default.
          </p>
          <div className="panel-row">
            <SettingLabel name="Show all languages" htmlFor="building-config-show-all-languages" />
            <div className="panel-control">
              <label className="wide-checkbox-container">
                <input
                  id="building-config-show-all-languages"
                  type="checkbox"
                  role="switch"
                  checked={showAllLanguages}
                  onChange={(event) => setShowAllLanguages(event.target.checked)}
                />
                <span className="wide-checkbox" aria-hidden></span>
              </label>
            </div>
          </div>
          <div className="panel-row">
            <input
              type="search"
              className="panel-input grow"
              placeholder="Search languages…"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              aria-label="Search programming languages"
            />
          </div>

          {visibleLanguages.length === 0 ? (
            <p className="panel-row panel-hint">No languages match your search.</p>
          ) : (
            <BuildingModelConfig
              overrideGroupKey="language"
              values={visibleLanguages}
              formatValueLabel={getLabelForLanguage}
            />
          )}
        </div>
      </section>
    </div>
  );
}
