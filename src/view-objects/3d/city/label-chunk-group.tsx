import { ReactNode } from 'react';

/**
 * The group of one chunk of labels. A component of its own instead of a bare
 * <group> in the city, because React DevTools hides host elements like <group>
 * and, on every label update, searches through all labels of their parent
 * once per hidden sibling. With a group per chunk directly in the city, this
 * halved the frame rate while moving the camera with the extension installed.
 */
export default function LabelChunkGroup({ children }: { children: ReactNode }) {
  return <group>{children}</group>;
}
