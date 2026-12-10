import * as THREE from 'three';
import { ClusterCentroid } from 'explorviz-frontend/src/stores/landscape/cluster-store';
import { getWorldPositionsForEntities } from 'explorviz-frontend/src/utils/city-rendering/world-positions';

export interface ClusteringResult {
  entityToCluster: Map<string, number>;
  centroids: Map<number, ClusterCentroid>;
}

/**
 * Hard upper bound on the number of clusters, regardless of landscape size
 * or the normalized cluster-count setting.
 *
 * k-means++ initialization and each Lloyd iteration are both O(n * k), so
 * letting k grow linearly with n (as the normalized formula implies) makes
 * clustering intractable for very large landscapes (e.g. tens of thousands
 * of buildings, such as the Linux kernel). Clustering only exists to group
 * entities for label-distance LOD, so a few hundred clusters already gives
 * plenty of visual granularity.
 */
const MAX_CLUSTER_COUNT = 500;

/**
 * Maps a normalized cluster-count setting (0 = one cluster, 1 = one cluster
 * per entity) to an absolute cluster count, capped at `MAX_CLUSTER_COUNT`.
 */
function computeClusterCount(n: number, normalizedClusterCount: number): number {
  const normalized = THREE.MathUtils.clamp(normalizedClusterCount, 0, 1);
  const uncapped = 1 + Math.floor(normalized * (n - 1));
  return Math.max(1, Math.min(n, MAX_CLUSTER_COUNT, uncapped));
}

// ---------------------------------------------------------------------------
// Async worker-based clustering
// ---------------------------------------------------------------------------

interface WorkerRequest {
  resolve: (result: { assignments: Int32Array; centroids: Float32Array }) => void;
  reject: (err: Error) => void;
}

let _worker: Worker | null = null;
let _nextId = 0;
const _pending = new Map<number, WorkerRequest>();

/**
 * Returns the shared worker instance, creating it on first call.
 * The worker is kept alive across calls to amortize creation cost.
 */
function getWorker(): Worker {
  if (!_worker) {
    _worker = new Worker(new URL('./k-means-worker.ts', import.meta.url), {
      type: 'module',
    });

    _worker.onmessage = (
      event: MessageEvent<{
        id: number;
        assignments: Int32Array;
        centroids: Float32Array;
      }>
    ) => {
      const { id, assignments, centroids } = event.data;
      const req = _pending.get(id);
      if (req) {
        _pending.delete(id);
        req.resolve({ assignments, centroids });
      }
    };

    _worker.onerror = (err: ErrorEvent) => {
      const error = new Error(err.message ?? 'k-means worker error');
      _pending.forEach((req) => req.reject(error));
      _pending.clear();
      // Allow a fresh worker to be created on the next call
      _worker = null;
    };
  }
  return _worker;
}

/**
 * Dispatches a k-means run to the shared Web Worker and returns a Promise.
 * The `points` buffer is *transferred* (zero-copy) to the worker, so the
 * caller must not use the Float32Array after this call.
 */
function kMeansClusteringAsync(
  points: Float32Array,
  k: number,
  // Kept in sync with the worker's own default (see k-means-worker.ts) since
  // this default is always sent explicitly and therefore takes precedence.
  maxIterations = 30,
  convergenceThreshold = 0.01
): Promise<{ assignments: Int32Array; centroids: Float32Array }> {
  return new Promise((resolve, reject) => {
    const worker = getWorker();
    const id = _nextId++;
    _pending.set(id, { resolve, reject });
    worker.postMessage({ id, points, k, maxIterations, convergenceThreshold }, [points.buffer]);
  });
}

/**
 * Clusters the given entities by position, running the k-means computation
 * in a Web Worker so the main thread (and therefore the renderer) stays
 * responsive even for large landscapes.
 *
 * Position collection happens on the main thread because it needs Zustand
 * store access; the batch helper reads each store exactly once.
 */
export async function clusterEntitiesAsync(
  entityIds: string[],
  normalizedClusterCount: number = 0.3
): Promise<ClusteringResult> {
  if (entityIds.length === 0) {
    return {
      entityToCluster: new Map<string, number>(),
      centroids: new Map<number, ClusterCentroid>(),
    };
  }

  // Collect positions in a single pass over the stores (main thread)
  const { positions, validEntityIds } = getWorldPositionsForEntities(entityIds);

  if (validEntityIds.length === 0) {
    return {
      entityToCluster: new Map<string, number>(),
      centroids: new Map<number, ClusterCentroid>(),
    };
  }

  const n = validEntityIds.length;
  const k = computeClusterCount(n, normalizedClusterCount);

  // Run k-means off the main thread; `positions` buffer is transferred
  const { assignments, centroids: rawCentroids } = await kMeansClusteringAsync(positions, k);

  // Rebuild typed results as Maps with THREE.Vector3 centroids
  const entityToCluster = new Map<string, number>();
  for (let i = 0; i < validEntityIds.length; i++) {
    entityToCluster.set(validEntityIds[i], assignments[i]);
  }

  const centroidsMap = new Map<number, ClusterCentroid>();
  for (let i = 0; i < k; i++) {
    centroidsMap.set(i, {
      id: i,
      position: new THREE.Vector3(rawCentroids[i * 3], rawCentroids[i * 3 + 1], rawCentroids[i * 3 + 2]),
    });
  }

  return { entityToCluster, centroids: centroidsMap };
}
