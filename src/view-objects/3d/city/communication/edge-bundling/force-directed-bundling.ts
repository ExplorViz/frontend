import { useEffect, useMemo, useSyncExternalStore } from 'react';
import * as THREE from 'three';
import { ForceDirectedBundler } from 'explorviz-frontend/src/view-objects/3d/city/communication/edge-bundling/force-directed-bundler';

/**
 * Runs force-directed bundling over all registered edges, one iteration per
 * frame, and recalculates from scratch whenever an edge is added, moved or
 * removed. Subscribers are notified after every iteration.
 */
class ForceDirectedBundling {
  private bundler = new ForceDirectedBundler();
  private frame: number | null = null;
  private version = 0;
  private readonly listeners = new Set<() => void>();

  setEdge(id: string, start: THREE.Vector3, end: THREE.Vector3) {
    if (this.bundler.setEdge(id, start, end)) this.recalculate();
  }

  removeEdge(id: string) {
    if (this.bundler.removeEdge(id)) this.recalculate();
  }

  getControlPoints(id: string): THREE.Vector3[] {
    return this.bundler.getControlPoints(id);
  }

  reset() {
    this.cancelFrame();
    this.bundler = new ForceDirectedBundler();
    this.notify();
  }

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getVersion = () => this.version;

  /** Starts over on the next frame; changes within one frame start it only once. */
  private recalculate() {
    this.cancelFrame();
    this.bundler.stop();
    this.frame = requestAnimationFrame(() => {
      if (this.bundler.edgeCount() === 0) {
        this.frame = null;
        return;
      }
      this.bundler.start();
      this.iterate();
    });
  }

  private iterate = () => {
    const running = this.bundler.update();
    this.notify();
    this.frame = running ? requestAnimationFrame(this.iterate) : null;
  };

  private cancelFrame() {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
  }

  private notify() {
    this.version++;
    this.listeners.forEach((listener) => listener());
  }
}

export const forceDirectedBundling = new ForceDirectedBundling();

/**
 * Registers the edge for force-directed bundling while `enabled`, and returns
 * its current control points (none until the bundling has run).
 */
export function useForceDirectedControlPoints(
  id: string,
  start: THREE.Vector3 | undefined,
  end: THREE.Vector3 | undefined,
  enabled: boolean
): THREE.Vector3[] {
  useEffect(() => {
    if (!enabled || !start || !end) return;
    forceDirectedBundling.setEdge(id, start, end);
    return () => forceDirectedBundling.removeEdge(id);
  }, [id, start, end, enabled]);

  const version = useSyncExternalStore(forceDirectedBundling.subscribe, forceDirectedBundling.getVersion);

  // `version` changes with every bundling step
  return useMemo(() => (enabled ? forceDirectedBundling.getControlPoints(id) : []), [id, enabled, version]);
}
