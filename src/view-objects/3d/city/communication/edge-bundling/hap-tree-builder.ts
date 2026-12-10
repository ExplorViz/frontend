import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { Building, City, District, isDistrict } from 'explorviz-frontend/src/utils/landscape-schemes/flat-landscape';
import BoxLayout from 'explorviz-frontend/src/utils/layout/box-layout';
import * as THREE from 'three';
import { HAPNode, HAPTree } from 'explorviz-frontend/src/view-objects/3d/city/communication/edge-bundling/hap-tree';

/** The settings the positions and shape of a City's HAP tree depend on. */
export type HAPTreeSettings = {
  /** In the circle layout, Districts are placed at the centroid of their Buildings */
  isCircleLayout: boolean;
  leafPackagesOnly: boolean;
  classElevation: number;
  packageElevation: number;
  applicationElevation: number;
  /** Whether the City's HAP is elevated relative to the City instead of the ground */
  useRelativeElevation: boolean;
};

type Element = City | District | Building;

const cache = new Map<string, { inputs: unknown[]; tree: HAPTree }>();

/**
 * The HAP tree of the City. It is shared by all communications of the City and
 * rebuilt only when the City, its layout or the settings change.
 */
export function getCityHAPTree(city: City, layoutMap: Map<string, BoxLayout>, settings: HAPTreeSettings): HAPTree {
  const inputs = [city, layoutMap, ...Object.values(settings)];
  const cached = cache.get(city.id);
  if (cached && cached.inputs.every((input, index) => Object.is(input, inputs[index]))) {
    return cached.tree;
  }

  const tree = buildCityHAPTree(city, layoutMap, settings);
  cache.set(city.id, { inputs, tree });
  return tree;
}

export function clearHAPTreeCache() {
  cache.clear();
}

function buildCityHAPTree(city: City, layoutMap: Map<string, BoxLayout>, settings: HAPTreeSettings): HAPTree {
  const position = hapPositions(city, layoutMap, settings);

  const root: HAPNode = { id: city.id, position: position(city), level: 2, parent: null, children: [] };

  const addChildren = (element: City | District, parent: HAPNode) => {
    for (const child of childrenOf(element)) {
      if (isDistrict(child)) {
        if (!settings.isCircleLayout && settings.leafPackagesOnly && childrenOf(child).some(isDistrict)) {
          // An inner District gets no HAP of its own; its content hangs from the parent
          addChildren(child, parent);
          continue;
        }
        // In the circle layout, Districts attract as strongly as their City
        const node = addNode(child.id, position(child), settings.isCircleLayout ? 2 : 1, parent);
        addChildren(child, node);
      } else {
        addNode(child.id, position(child), 0, parent);
      }
    }
  };
  addChildren(city, root);

  return new HAPTree(root);
}

function addNode(id: string, position: THREE.Vector3, level: number, parent: HAPNode): HAPNode {
  const node: HAPNode = { id, position, level, parent, children: [] };
  parent.children.push(node);
  return node;
}

function childrenOf(element: City | District): Array<District | Building> {
  const { getDistrict, getBuilding } = useModelStore.getState();
  return [
    ...element.districtIds.map((id) => getDistrict(id)).filter((district) => district !== undefined),
    ...element.buildingIds.map((id) => getBuilding(id)).filter((building) => building !== undefined),
  ];
}

/** The position of an element's HAP, in landscape coordinates like the communications. */
function hapPositions(city: City, layoutMap: Map<string, BoxLayout>, settings: HAPTreeSettings) {
  const cityLayout = layoutMap.get(city.id);
  const cityPosition = cityLayout?.position ?? new THREE.Vector3();

  // Anything without a layout of its own is attracted to the center of its City,
  // never to the landscape's origin, which may lie far outside the City.
  const aboveCityCenter = (elevation: number) =>
    cityLayout
      ? new THREE.Vector3(
          cityLayout.position.x + cityLayout.width / 2,
          cityLayout.position.y + elevation,
          cityLayout.position.z + cityLayout.depth / 2
        )
      : new THREE.Vector3(0, elevation, 0);

  // Above the element's own layout
  const aboveLayout = (element: Element, layout: BoxLayout, elevation: number) => {
    if (element === city) {
      const baseY = settings.useRelativeElevation ? layout.position.y : 0;
      return new THREE.Vector3(
        layout.position.x + layout.width / 2,
        baseY + elevation,
        layout.position.z + layout.depth / 2
      );
    }
    const { center } = layout;
    return new THREE.Vector3(cityPosition.x + center.x, center.y + elevation, cityPosition.z + center.z);
  };

  const buildingPositions = (district: District): THREE.Vector3[] =>
    childrenOf(district).flatMap((child) => {
      if (isDistrict(child)) return buildingPositions(child);
      const layout = layoutMap.get(child.id);
      return layout ? [aboveLayout(child, layout, settings.classElevation)] : [];
    });

  return (element: Element): THREE.Vector3 => {
    const elevation =
      element === city
        ? settings.applicationElevation
        : isDistrict(element)
          ? settings.packageElevation
          : settings.classElevation;

    if (isDistrict(element) && settings.isCircleLayout) {
      const positions = buildingPositions(element);
      if (positions.length === 0) return aboveCityCenter(elevation);

      const centroid = positions.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(positions.length);
      centroid.y = elevation;
      return centroid;
    }

    const layout = layoutMap.get(element.id);
    return layout ? aboveLayout(element, layout, elevation) : aboveCityCenter(elevation);
  };
}
