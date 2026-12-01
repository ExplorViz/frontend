/**
 * The container enables browser telemetry without rebuilding the Vite bundle,
 * using the same OTEL_SDK_DISABLED switch as the backend services.
 */
export function isTelemetryEnabled(): boolean {
  return window.explorvizConfig?.otelEnabled ?? import.meta.env.VITE_OTEL_ENABLED === 'true';
}

/** Same-origin OTLP/HTTP endpoint; nginx (or the Vite proxy) forwards it to the collector. */
export const TRACE_EXPORT_PATH = '/v1/traces';
