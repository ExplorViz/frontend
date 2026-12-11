import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { getLabelForModelType, sortModelTypes } from 'explorviz-frontend/src/utils/landscape/model-types';
import DistrictModelConfig from 'explorviz-frontend/src/components/right-panel/entity-config/district-model-config';

export default function DistrictConfig() {
  const districts = useModelStore((state) => state.districts);

  const districtTypesInLandscape = sortModelTypes(
    Array.from(
      new Set(
        Object.values(districts)
          .map((m) => m.type)
          .filter((t) => !!t)
      )
    )
  );

  return (
    <div className="panel-stack">
      <section className="panel-group" aria-labelledby="entity-config-districts-types-title">
        <header className="panel-group-header">
          <h6 className="panel-group-title" id="entity-config-districts-types-title">
            Model types
          </h6>
        </header>
        <div className="panel-group-body entity-config-body">
          {districtTypesInLandscape.length > 0 ? (
            <>
              <p className="panel-row panel-hint">
                Set the color and geometry for districts from different analysis types. Model types of districts found
                in the current landscape are shown by default.
              </p>
              <DistrictModelConfig
                overrideGroupKey="modelType"
                values={districtTypesInLandscape}
                formatValueLabel={getLabelForModelType}
              />
            </>
          ) : (
            <p className="panel-row panel-hint">No configuration options available</p>
          )}
        </div>
      </section>
    </div>
  );
}
