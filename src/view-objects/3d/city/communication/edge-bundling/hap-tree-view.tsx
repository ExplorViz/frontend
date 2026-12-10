import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useUserSettingsStore } from 'explorviz-frontend/src/stores/user-settings';
import AggregatedCommunication from 'explorviz-frontend/src/utils/landscape-schemes/dynamic/aggregated-communication';
import { City } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { useCommunicationSettings } from 'explorviz-frontend/src/view-objects/3d/city/communication/communication-settings';
import { HAPNode } from 'explorviz-frontend/src/view-objects/3d/city/communication/edge-bundling/hap-tree';
import { getCityHAPTree } from 'explorviz-frontend/src/view-objects/3d/city/communication/edge-bundling/hap-tree-builder';

const LEVELS = [
  { level: 0, color: new THREE.Color(0xff0000), size: 0.6 }, // Building
  { level: 1, color: new THREE.Color(0x00ff00), size: 0.4 }, // District
  { level: 2, color: new THREE.Color(0x0000ff), size: 5 }, // City
];

/**
 * Debug view of 3D-HAP edge bundling: the HAP tree of every City with
 * communication inside it, as spheres connected to their parents.
 */
export default function HAPTreeView({
  communications,
  layoutMap,
}: {
  communications: AggregatedCommunication[];
  layoutMap: Map<string, BoxLayout>;
}) {
  const settings = useCommunicationSettings();
  const landscapeScalar = useUserSettingsStore((state) => state.visualizationSettings.landscapeScalar.value);

  const { isCircleLayout, leafPackagesOnly, classElevation, packageElevation, applicationElevation } = settings;
  const { useRelativeElevation } = settings;
  const nodes = useMemo(() => {
    const treeSettings = {
      isCircleLayout,
      leafPackagesOnly,
      classElevation,
      packageElevation,
      applicationElevation,
      useRelativeElevation,
    };
    return citiesWithInnerCommunication(communications).flatMap((city) => [
      ...getCityHAPTree(city, layoutMap, treeSettings).nodes(),
    ]);
  }, [
    communications,
    layoutMap,
    isCircleLayout,
    leafPackagesOnly,
    classElevation,
    packageElevation,
    applicationElevation,
    useRelativeElevation,
  ]);

  // Keep the spheres the same size regardless of how the landscape is scaled
  const sizeFactor = 0.05 / landscapeScalar;

  return (
    <group>
      {LEVELS.map(({ level, color, size }) => (
        <LevelView
          key={level}
          nodes={nodes.filter((node) => node.level === level)}
          color={color}
          size={size * sizeFactor}
        />
      ))}
    </group>
  );
}

function citiesWithInnerCommunication(communications: AggregatedCommunication[]): City[] {
  const { getCityForModel } = useModelStore.getState();
  const cities = new Map<string, City>();
  for (const communication of communications) {
    const city = getCityForModel(communication.sourceEntity.id);
    if (city && getCityForModel(communication.targetEntity.id)?.id === city.id) {
      cities.set(city.id, city);
    }
  }
  return [...cities.values()];
}

/** The HAPs of one level as spheres, and lines to their parents. */
function LevelView({ nodes, color, size }: { nodes: HAPNode[]; color: THREE.Color; size: number }) {
  const spheres = useMemo(() => {
    const mesh = new THREE.InstancedMesh(
      new THREE.SphereGeometry(size, 8, 6),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8 }),
      nodes.length
    );
    const matrix = new THREE.Matrix4();
    nodes.forEach((node, index) => mesh.setMatrixAt(index, matrix.makeTranslation(node.position)));
    return mesh;
  }, [nodes, color, size]);

  const lines = useMemo(() => {
    const points = nodes.flatMap((node) => (node.parent ? [node.position, node.parent.position] : []));
    return new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(points),
      new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.6 })
    );
  }, [nodes, color]);

  useEffect(
    () => () => {
      spheres.geometry.dispose();
      (spheres.material as THREE.Material).dispose();
      spheres.dispose();
    },
    [spheres]
  );
  useEffect(
    () => () => {
      lines.geometry.dispose();
      (lines.material as THREE.Material).dispose();
    },
    [lines]
  );

  if (nodes.length === 0) return null;
  return (
    <>
      <primitive object={spheres} />
      <primitive object={lines} />
    </>
  );
}
