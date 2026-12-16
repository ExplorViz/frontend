import { isStringRecord } from 'explorviz-frontend/src/utils/objects';

/**
 * A detailed representation of an OpenTelemetry trace.
 */
interface Trace {
  traceId: string;

  /** Start time of the trace in nanoseconds since Unix epoch */
  startUnixNano: bigint;

  /** End time of the trace in nanoseconds since Unix epoch */
  endUnixNano: bigint;

  spans: Span[];
}

/**
 * A detailed representation of an OpenTelemetry span.
 */
export interface Span {
  spanId: string;
  traceId: string;
  parentSpanId?: string;

  name: string;

  /**
   * Role of a span in a request according to the OpenTelemetry trace data model.
   * @see {@link https://opentelemetry.io/docs/specs/otel/trace/api/#spankind|OTel documentation}
   */
  kind: string;

  /** Lookup key for telemetry of the entity from which this log originates. */
  telemetryKey?: string;

  /** Name of the service / application from which this log originates. */
  serviceName: string;

  /**
   * Name of the OpenTelemetry instrumentation scope that the span belongs to.
   * @see {@link https://opentelemetry.io/docs/concepts/instrumentation-scope/|OTel documentation} */
  instrumentationScope: string;

  /** Start time of the span in nanoseconds since Unix epoch */
  startUnixNano: bigint;

  /** End time of the span in nanoseconds since Unix epoch */
  endUnixNano: bigint;

  spanAttributes: Record<string, string>;
  resourceAttributes: Record<string, string>;
}

/** Contains the span IDs of two spans that are in a parent-child relationship. */
export interface SpanPair {
  parentSpanId: string;
  childSpanId: string;
}

/** Provides detailed information on the spans from which a particular communication was derived. */
export interface CommSpans {
  /** Maps the ID of a span to the detailed span information */
  spans: Record<string, Span>;

  /** Contains each parent-child span pair from which the communication was derived */
  pairs: SpanPair[];
}

/** An information summary for an OpenTelemetry trace. */
export interface TraceOverview {
  traceId: string;

  /** Name of the root span of the trace. */
  name: string;

  /**
   * Minimum of the start times of all spans in the trace,
   * given in nanoseconds since the Unix epoch.
   */
  startUnixNano: bigint;

  /**
   * Maximum of the end times of all spans in the trace,
   * given in nanoseconds since the Unix epoch.
   */
  endUnixNano: bigint;

  /** Number of spans in the trace. */
  spanCount: number;

  /** The names of all services involved in the trace. */
  services: string[];

  /** Name of the service that created the root span. */
  entrypointService: string;

  /** The root span of the trace. Missing if the telemetry service is older than this field. */
  entrypoint?: TraceEntrypoint;
}

/**
 * The root span of a trace, where the trace enters the landscape. If a trace has several spans
 * without a parent, or none because its root span is missing, it is the earliest of them.
 */
export interface TraceEntrypoint {
  spanId: string;

  /** @see {@link Span.kind} */
  kind: string;

  /** Lookup key of the entity to which the root span belongs. */
  telemetryKey?: string;

  /**
   * Where the request comes from that started the trace, if the root span handles a request
   * from outside the landscape and the collector recorded its origin.
   */
  origin?: TraceOrigin;
}

/**
 * Where a request comes from that enters a service, as recorded by the ExplorViz collector
 * in the `explorviz.origin.*` span attributes.
 */
export interface TraceOrigin {
  /** How the request reached the service. */
  type: 'http' | 'rpc' | 'messaging' | 'unknown';

  /** The client or peer address, or the destination a message was received from. */
  caller?: string;

  /** The user agent of an HTTP client. */
  userAgent?: string;

  /** The request as the service received it, e.g. "GET /orders/{id}". */
  request?: string;

  /** The system through which the request came, e.g. "kafka". */
  system?: string;
}

export function isSpan(x: any): x is Span {
  return (
    x !== null &&
    typeof x === 'object' &&
    typeof x.spanId === 'string' &&
    typeof x.traceId === 'string' &&
    (x.parentSpanId === undefined || typeof x.parentSpanId === 'string') &&
    typeof x.name === 'string' &&
    typeof x.kind === 'string' &&
    typeof x.startUnixNano === 'bigint' &&
    typeof x.endUnixNano === 'bigint' &&
    isStringRecord(x.spanAttributes) &&
    isStringRecord(x.resourceAttributes) &&
    Object.values(x.spanAttributes).every((v) => typeof v === 'string') &&
    Object.values(x.resourceAttributes).every((v) => typeof v === 'string')
  );
}

function isSpanPair(x: any): x is SpanPair {
  return x !== null && typeof x === 'object' && typeof x.parentSpanId === 'string' && typeof x.childSpanId === 'string';
}

export function isCommSpans(x: any): x is CommSpans {
  return (
    x !== null &&
    typeof x === 'object' &&
    isStringRecord(x.spans) &&
    Object.values(x.spans).every(isSpan) &&
    Array.isArray(x.pairs) &&
    x.pairs.every(isSpanPair)
  );
}

const optionalString = (x: unknown) => x === undefined || typeof x === 'string';

export function isTraceOrigin(x: any): x is TraceOrigin {
  return (
    x !== null &&
    typeof x === 'object' &&
    ['http', 'rpc', 'messaging', 'unknown'].includes(x.type) &&
    optionalString(x.caller) &&
    optionalString(x.userAgent) &&
    optionalString(x.request) &&
    optionalString(x.system)
  );
}

function isTraceEntrypoint(x: any): x is TraceEntrypoint {
  return (
    x !== null &&
    typeof x === 'object' &&
    typeof x.spanId === 'string' &&
    typeof x.kind === 'string' &&
    optionalString(x.telemetryKey) &&
    (x.origin === undefined || isTraceOrigin(x.origin))
  );
}

export function isTraceOverview(x: any): x is TraceOverview {
  const services = x.services;
  return (
    typeof x.name === 'string' &&
    typeof x.spanCount === 'number' &&
    typeof x.startUnixNano === 'bigint' &&
    typeof x.endUnixNano === 'bigint' &&
    Array.isArray(services) &&
    services.every((v) => typeof v === 'string') &&
    typeof x.entrypointService === 'string' &&
    (x.entrypoint === undefined || isTraceEntrypoint(x.entrypoint))
  );
}

export type DynamicLandscapeData = Trace[];
