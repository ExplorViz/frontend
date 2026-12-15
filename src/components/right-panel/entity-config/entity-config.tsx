import BuildingConfig from 'explorviz-frontend/src/components/right-panel/entity-config/building-config';
import CityConfig from 'explorviz-frontend/src/components/right-panel/entity-config/city-config';
import DistrictConfig from 'explorviz-frontend/src/components/right-panel/entity-config/district-config';
import { SyncIcon } from '@primer/octicons-react';
import { defaultVizSettings } from 'explorviz-frontend/src/settings/default-settings';
import { changeMetricSettings } from 'explorviz-frontend/src/settings/release-metrics';
import { VisualizationSettingId } from 'explorviz-frontend/src/settings/settings-schemas';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import { ReactNode, useState } from 'react';

type EntityKind = 'buildings' | 'districts' | 'cities';

const tabs: { key: EntityKind; title: string; content: ReactNode }[] = [
  { key: 'buildings', title: 'Buildings', content: <BuildingConfig /> },
  { key: 'districts', title: 'Districts', content: <DistrictConfig /> },
  { key: 'cities', title: 'Cities', content: <CityConfig /> },
];

/** The settings this panel edits: the metric mapping and the appearance overrides of all entity kinds. */
const ENTITY_CONFIG_SETTING_IDS: readonly VisualizationSettingId[] = [
  ...(Object.keys(defaultVizSettings) as VisualizationSettingId[]).filter(
    (id) => defaultVizSettings[id].group === 'Building Config'
  ),
  'buildingColorOverrides',
  'buildingGeometryOverrides',
  'districtColorOverrides',
  'cityColorOverrides',
  'cityGeometryOverrides',
];

export default function EntityConfig() {
  const [active, setActive] = useState<EntityKind>('buildings');
  const updateSetting = useUserSettingsStore((state) => state.updateSetting);
  const showSuccessToastMessage = useToastHandlerStore((state) => state.showSuccessToastMessage);

  const resetAll = () => {
    // Without a value, a setting takes its default
    changeMetricSettings(() => ENTITY_CONFIG_SETTING_IDS.forEach((id) => updateSetting(id)));
    showSuccessToastMessage('Entity config reset');
  };

  return (
    <>
      <div className="eviz-chips entity-config-toolbar">
        <nav className="entity-config-tabs" role="tablist" aria-label="Entity kinds">
          {tabs.map(({ key, title }) => (
            <button
              key={key}
              id={`entity-config-tab-${key}`}
              type="button"
              role="tab"
              aria-selected={active === key}
              aria-controls={`entity-config-tabpanel-${key}`}
              className={`eviz-chip${active === key ? ' active' : ''}`}
              onClick={() => setActive(key)}
            >
              {title}
            </button>
          ))}
        </nav>
        <button
          type="button"
          className="eviz-chip entity-config-reset"
          title="Reset the metric mapping and the appearance of all buildings, districts and cities to defaults"
          onClick={resetAll}
        >
          <SyncIcon size={12} />
          Reset All
        </button>
      </div>
      {/* All stay mounted, so a search or expanded item survives switching */}
      {tabs.map(({ key, content }) => (
        <div
          key={key}
          id={`entity-config-tabpanel-${key}`}
          role="tabpanel"
          aria-labelledby={`entity-config-tab-${key}`}
          hidden={active !== key}
        >
          {content}
        </div>
      ))}
    </>
  );
}
