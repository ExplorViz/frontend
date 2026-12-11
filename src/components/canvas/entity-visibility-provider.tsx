import { useRenderedEntityVisibilityContext } from 'explorviz-frontend/src/utils/city-rendering/entity-visibility';
import { type ReactNode } from 'react';

import { EntityVisibilityReactContext } from 'explorviz-frontend/src/view-objects/3d/city/entity-visibility-context';

/** The visibility of what the 3D view draws, shared by all entities of the canvas. */
export function EntityVisibilityProvider({ children }: { children: ReactNode }) {
  const context = useRenderedEntityVisibilityContext();
  return <EntityVisibilityReactContext value={context}>{children}</EntityVisibilityReactContext>;
}
