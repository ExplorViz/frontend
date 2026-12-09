import * as THREE from 'three';

/**
 * A hierarchical attraction point (HAP) of 3D-HAP edge bundling. Every City,
 * District and Building has one; an edge is pulled towards the points of the
 * hierarchy it passes through on its way from source to target.
 */
export type HAPNode = {
  /** Id of the City, District or Building */
  id: string;
  position: THREE.Vector3;
  /** 2: City, 1: District, 0: Building. The higher the level, the stronger the pull. */
  level: number;
  parent: HAPNode | null;
  children: HAPNode[];
};

/** The attraction points of one City, indexed by the id of their model element. */
export class HAPTree {
  private readonly nodesById = new Map<string, HAPNode>();

  constructor(readonly root: HAPNode) {
    for (const node of this.nodes()) {
      this.nodesById.set(node.id, node);
    }
  }

  getNode(id: string): HAPNode | undefined {
    return this.nodesById.get(id);
  }

  *nodes(): Generator<HAPNode> {
    const stack = [this.root];
    while (stack.length > 0) {
      const node = stack.pop()!;
      yield node;
      stack.push(...node.children);
    }
  }
}

export type HAPRoutingOptions = {
  /** Attraction power in [0, 1]: 0 ignores the HAPs, 1 runs right through them */
  beta: number;
  /** How far the control points are randomly displaced, so edges do not overlap exactly */
  scatterRadius: number;
  /** Pass only the topmost HAP on the source's and on the target's side, instead of all of them */
  streamline: boolean;
  /** Skip Districts that contain further Districts */
  leafPackagesOnly: boolean;
};

/**
 * The control points of an edge from `start` to `end`, whose source and target
 * are represented by the HAPs `origin` and `destination` of the same tree.
 */
export function hapControlPoints(
  start: THREE.Vector3,
  end: THREE.Vector3,
  origin: HAPNode,
  destination: HAPNode,
  options: HAPRoutingOptions
): THREE.Vector3[] {
  const { beta, streamline, leafPackagesOnly } = options;

  // The HAPs below the deepest common ancestor of source and target
  const originPath = pathFromRoot(origin);
  const destinationPath = pathFromRoot(destination);
  let common = 0;
  while (
    common < Math.min(originPath.length, destinationPath.length) &&
    originPath[common].id === destinationPath[common].id
  ) {
    common++;
  }
  const withoutInnerDistricts = (path: HAPNode[]) =>
    leafPackagesOnly ? path.filter((node) => !isInnerDistrict(node)) : path;
  // Up from the source, then down to the target
  const up = withoutInnerDistricts(originPath.slice(common)).reverse();
  const down = withoutInnerDistricts(destinationPath.slice(common));

  // Streamlined, only the topmost HAP on either side remains
  const haps = streamline ? [up.at(-1), down.at(0)].filter((hap) => hap !== undefined) : [...up, ...down];

  if (haps.length === 0 || beta === 0) return [];

  const points = haps.map((hap) => attract(hap, start, end, beta));
  scatter(points, THREE.MathUtils.clamp(options.scatterRadius, 0, 30));
  return points;
}

function pathFromRoot(node: HAPNode): HAPNode[] {
  const path: HAPNode[] = [];
  for (let current: HAPNode | null = node; current; current = current.parent) {
    path.unshift(current);
  }
  return path;
}

function isInnerDistrict(node: HAPNode) {
  return node.level === 1 && node.children.some((child) => child.level === 1);
}

/**
 * Where the edge passes the HAP: between the HAP and the closest point on the
 * straight line from start to end, the closer to the HAP the higher its level.
 * Buildings are passed exactly.
 */
function attract(hap: HAPNode, start: THREE.Vector3, end: THREE.Vector3, beta: number): THREE.Vector3 {
  if (hap.level === 0) return hap.position.clone();

  const levelBeta = hap.level === 2 ? beta : hap.level === 1 ? beta * 0.8 : beta * 0.5;

  const line = new THREE.Vector3().subVectors(end, start);
  const lengthSq = line.lengthSq();
  const t = lengthSq === 0 ? 0 : THREE.MathUtils.clamp(hap.position.clone().sub(start).dot(line) / lengthSq, 0, 1);
  const closestOnLine = start.clone().addScaledVector(line, t);

  return closestOnLine.lerp(hap.position, levelBeta);
}

/** Displaces the first and last control point a little, so parallel edges do not overlap. */
function scatter(points: THREE.Vector3[], scatterRadius: number) {
  if (points.length === 0 || scatterRadius <= 0) return;

  const radius = 15 * scatterRadius;
  const indices = new Set([0, points.length - 1]);
  for (const index of indices) {
    points[index].add(
      new THREE.Vector3(
        (Math.random() - 0.5) * radius,
        (Math.random() - 0.5) * radius * 0.5,
        (Math.random() - 0.5) * radius
      )
    );
  }
}
