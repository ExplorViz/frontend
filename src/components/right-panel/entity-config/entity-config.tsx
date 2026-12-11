import BuildingConfig from 'explorviz-frontend/src/components/right-panel/entity-config/building-config';
import CityConfig from 'explorviz-frontend/src/components/right-panel/entity-config/city-config';
import DistrictConfig from 'explorviz-frontend/src/components/right-panel/entity-config/district-config';
import { ReactNode, useState } from 'react';

type EntityKind = 'buildings' | 'districts' | 'cities';

const tabs: { key: EntityKind; title: string; content: ReactNode }[] = [
  { key: 'buildings', title: 'Buildings', content: <BuildingConfig /> },
  { key: 'districts', title: 'Districts', content: <DistrictConfig /> },
  { key: 'cities', title: 'Cities', content: <CityConfig /> },
];

export default function EntityConfig() {
  const [active, setActive] = useState<EntityKind>('buildings');

  return (
    <>
      <nav className="panel-nav" role="tablist" aria-label="Entity kinds">
        {tabs.map(({ key, title }) => (
          <button
            key={key}
            id={`entity-config-tab-${key}`}
            type="button"
            role="tab"
            aria-selected={active === key}
            aria-controls={`entity-config-tabpanel-${key}`}
            className={`panel-nav-chip${active === key ? ' active' : ''}`}
            onClick={() => setActive(key)}
          >
            {title}
          </button>
        ))}
      </nav>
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
