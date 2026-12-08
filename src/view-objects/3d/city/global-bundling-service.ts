import * as THREE from 'three';
import { ForceDirectedBundlerPaper } from './force-directed-bundler';

class GlobalBundlingService {
  private static instance: GlobalBundlingService;
  private bundler = new ForceDirectedBundlerPaper();
  private animationId: number | null = null;
  private subscribers: (() => void)[] = [];

  // Whether bundling was asked for; changed edges then restart the calculation
  private calculationRequested = false;

  static getInstance(): GlobalBundlingService {
    if (!this.instance) {
      this.instance = new GlobalBundlingService();
    }
    return this.instance;
  }

  /** Adds the edge, or moves it to its new end points, e.g. after its city moved. */
  addEdge(edgeId: string, startPoint: THREE.Vector3, endPoint: THREE.Vector3, _options?: any): void {
    if (this.bundler.setEdge(edgeId, startPoint, endPoint)) {
      this.restartIfRequested();
    }
  }

  removeEdge(edgeId: string): void {
    if (this.bundler.removeEdge(edgeId)) {
      this.restartIfRequested();
    }
  }

  private restartIfRequested(): void {
    if (!this.calculationRequested) return;
    if (this.animationId !== null) cancelAnimationFrame(this.animationId);
    this.animationId = null;
    this.scheduleStart();
  }

  getBundler(): this {
    return this;
  }

  getEdgeControlPoints(edgeId: string): THREE.Vector3[] {
    return this.bundler.getControlPoints(edgeId);
  }

  startCalculation(): void {
    this.calculationRequested = true;
    if (this.animationId !== null) return;

    this.bundler.start();

    const loop = () => {
      const running = this.bundler.update();
      this.notifySubscribers();

      if (running) {
        this.animationId = requestAnimationFrame(loop);
      } else {
        this.animationId = null;
        this.notifySubscribers();
      }
    };

    this.animationId = requestAnimationFrame(loop);
  }

  private startScheduled = false;

  scheduleStart(): void {
    if (this.animationId !== null) return;
    if (this.startScheduled) return;

    this.startScheduled = true;

    requestAnimationFrame(() => {
      this.startScheduled = false;
      this.startCalculation();
    });
  }

  stopCalculation(): void {
    this.calculationRequested = false;
    if (this.animationId !== null) cancelAnimationFrame(this.animationId);
    this.animationId = null;
    this.bundler.stop();
  }

  reset(): void {
    this.stopCalculation();
    this.bundler = new ForceDirectedBundlerPaper();
  }

  edgeCount(): number {
    return this.bundler.edgeCount();
  }

  // Observer
  subscribe(cb: () => void): () => void {
    this.subscribers.push(cb);
    return () => {
      this.subscribers = this.subscribers.filter((x) => x !== cb);
    };
  }

  private notifySubscribers(): void {
    this.subscribers.forEach((cb) => cb());
  }
}

export default GlobalBundlingService.getInstance();
