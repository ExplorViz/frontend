import { TraceOrigin } from 'explorviz-frontend/src/schemes/telemetry/traces';
import { create } from 'zustand';

/** Where the open trace enters the landscape. */
export interface TraceEntry {
  /** The entity of the root span, if it is in the landscape. */
  entityId?: string;

  /** Whether the root span handles a request from outside the landscape (span kind server or consumer). */
  isExternal: boolean;

  /** What is known about the caller outside the landscape. */
  origin?: TraceOrigin;
}

/** The selected span of the open trace. */
export interface TraceStep {
  /** The entity of the selected span. */
  calleeEntityId: string;

  /** The entity of the span that called the selected one, if it is another entity in the landscape. */
  callerEntityId?: string;

  /** Whether the selected span is the root span. */
  isEntry: boolean;
}

interface TraceOverlayState {
  entry?: TraceEntry;

  step?: TraceStep;

  /** Shows the trace that the Trace Player opened. */
  showTrace(entry: TraceEntry): void;

  /** Shows the selected span and the call to it. */
  showStep(step: TraceStep | undefined): void;

  /** Removes the overlay, e.g. when the Trace Player closes the trace. */
  clear(): void;
}

/**
 * What the Trace Player draws over the city for the open trace: where it enters the landscape,
 * and the call to the selected span.
 *
 * Like the Trace Player itself, it is the person's own view and never the Room's.
 */
export const useTraceOverlayStore = create<TraceOverlayState>((set) => ({
  entry: undefined,
  step: undefined,

  showTrace: (entry) => set({ entry, step: undefined }),
  showStep: (step) => set({ step }),
  clear: () => set({ entry: undefined, step: undefined }),
}));
