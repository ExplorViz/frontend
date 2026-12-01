import { context, propagation, trace } from '@opentelemetry/api';
import { CompositePropagator, W3CBaggagePropagator, W3CTraceContextPropagator } from '@opentelemetry/core';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { registerInstrumentations } from '@opentelemetry/instrumentation';
import { DocumentLoadInstrumentation } from '@opentelemetry/instrumentation-document-load';
import { FetchInstrumentation } from '@opentelemetry/instrumentation-fetch';
import { defaultResource, resourceFromAttributes } from '@opentelemetry/resources';
import { BatchSpanProcessor, StackContextManager, TracerProvider } from '@opentelemetry/sdk-trace';
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';
import { TRACE_EXPORT_PATH } from 'explorviz-frontend/src/utils/telemetry/telemetry-config';

/**
 * Traces page loads and fetch requests. Same-origin requests carry a
 * `traceparent` header, so nginx and the backend services continue the trace.
 * Requests to other origins are traced, but receive no header.
 */
export function startTelemetry(): void {
  const tracerProvider = new TracerProvider({
    resource: defaultResource().merge(
      resourceFromAttributes({
        [ATTR_SERVICE_NAME]: 'frontend',
        [ATTR_SERVICE_VERSION]: import.meta.env.VITE_VERSION_TAG,
      })
    ),
    spanProcessors: [new BatchSpanProcessor({ exporter: new OTLPTraceExporter({ url: TRACE_EXPORT_PATH }) })],
  });

  // No zone.js: it patches every asynchronous browser API, which the render
  // loop would pay for, and still loses the context across native await.
  context.setGlobalContextManager(new StackContextManager().enable());
  propagation.setGlobalPropagator(
    new CompositePropagator({
      propagators: [new W3CTraceContextPropagator(), new W3CBaggagePropagator()],
    })
  );
  trace.setGlobalTracerProvider(tracerProvider);

  registerInstrumentations({
    tracerProvider,
    instrumentations: [
      new DocumentLoadInstrumentation(),
      new FetchInstrumentation({
        // Do not trace the export requests themselves.
        ignoreUrls: [new RegExp(`${TRACE_EXPORT_PATH}$`)],
        // The browser keeps the timing of 250 requests only. Without clearing
        // them, later spans of a long-open page would lack their network timing.
        clearTimingResources: true,
      }),
    ],
  });
}
