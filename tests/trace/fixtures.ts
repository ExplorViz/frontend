import { Span } from 'explorviz-frontend/src/schemes/telemetry/traces';

/** A span of a trace; times are given in seconds. */
export function span(
  spanId: string,
  {
    parent,
    start = 0,
    end = start + 1,
    kind = 'Internal',
    service = 'svc',
    telemetryKey,
    attributes = {},
  }: {
    parent?: string;
    start?: number;
    end?: number;
    kind?: string;
    service?: string;
    telemetryKey?: string;
    attributes?: Record<string, string>;
  } = {}
): Span {
  return {
    spanId,
    traceId: 't1',
    parentSpanId: parent,
    name: spanId,
    kind,
    telemetryKey,
    serviceName: service,
    instrumentationScope: 'scope',
    startUnixNano: BigInt(start) * 1_000_000_000n,
    endUnixNano: BigInt(end) * 1_000_000_000n,
    spanAttributes: attributes,
    resourceAttributes: {},
  };
}
