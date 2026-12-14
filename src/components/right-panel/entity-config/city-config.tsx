import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { getLabelForModelType, sortModelTypes } from 'explorviz-frontend/src/utils/landscape/model-types';
import CityModelConfig from 'explorviz-frontend/src/components/right-panel/entity-config/city-model-config';

export default function CityConfig() {
  const cities = useModelStore((state) => state.cities);

  const cityTypesInLandscape = sortModelTypes(
    Array.from(
      new Set(
        Object.values(cities)
          .map((m) => m.type)
          .filter((t) => !!t)
      )
    )
  );

  return (
    <div className="eviz-stack">
      <section className="eviz-card" aria-labelledby="entity-config-cities-types-title">
        <header className="eviz-card-header">
          <h6 className="eviz-card-title" id="entity-config-cities-types-title">
            Model types
          </h6>
        </header>
        <div className="eviz-card-body entity-config-body">
          {cityTypesInLandscape.length > 0 ? (
            <>
              <p className="eviz-row eviz-hint">
                Set the color and geometry for cities from different analysis types. Model types of cities found in the
                current landscape are shown by default.
              </p>
              <CityModelConfig
                overrideGroupKey="modelType"
                values={cityTypesInLandscape}
                formatValueLabel={getLabelForModelType}
              />
            </>
          ) : (
            <p className="eviz-row eviz-hint">No configuration options available</p>
          )}
        </div>
      </section>
    </div>
  );
}
