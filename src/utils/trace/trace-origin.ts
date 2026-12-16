import { Span, TraceOrigin } from 'explorviz-frontend/src/schemes/telemetry/traces';

/** Color of where a trace enters the landscape and of its caller from outside, in the city and the Trace Player. */
export const TRACE_ENTRY_COLOR = '#7b61ff';

/**
 * The span kind in lower case without prefix, e.g. "server" for "Server" or "SPAN_KIND_SERVER".
 * @see {@link Span.kind}
 */
export function normalizeSpanKind(kind: string): string {
  return kind.toLowerCase().replace(/^span_kind_/, '');
}

/**
 * Whether a span of this kind handles a request that reaches its service from elsewhere
 * (server or consumer). A root span of another kind starts inside its service, e.g. a
 * scheduled job or a script.
 */
export function isEntryKind(kind: string): boolean {
  const normalized = normalizeSpanKind(kind);
  return normalized === 'server' || normalized === 'consumer';
}

function firstAttribute(attributes: Record<string, string>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = attributes[key];
    if (value) return value;
  }
  return undefined;
}

/**
 * Where the request comes from that the span handles, if the span is where a request enters
 * its service (see {@link isEntryKind}).
 *
 * The ExplorViz collector records the origin in the `explorviz.origin.*` attributes. For
 * telemetry recorded before it did, the origin is read from the OTel semantic conventions.
 */
export function originOfSpan(span: Span): TraceOrigin | undefined {
  if (!isEntryKind(span.kind)) return undefined;
  const attributes = span.spanAttributes;

  const type = attributes['explorviz.origin.type'];
  if (type === 'http' || type === 'rpc' || type === 'messaging' || type === 'unknown') {
    return withoutEmpty({
      type,
      caller: attributes['explorviz.origin.caller'],
      userAgent: attributes['explorviz.origin.useragent'],
      request: attributes['explorviz.origin.request'],
      system: attributes['explorviz.origin.system'],
    });
  }

  const messagingSystem = attributes['messaging.system'];
  if (messagingSystem) {
    return withoutEmpty({
      type: 'messaging',
      caller: attributes['messaging.destination.name'],
      system: messagingSystem,
    });
  }

  const caller = firstAttribute(attributes, [
    'client.address',
    'network.peer.address',
    'http.client_ip',
    'net.sock.peer.addr',
    'net.peer.ip',
    'net.peer.name',
  ]);

  const rpcSystem = firstAttribute(attributes, ['rpc.system.name', 'rpc.system']);
  if (rpcSystem) {
    const method = attributes['rpc.method'];
    const service = attributes['rpc.service'];
    return withoutEmpty({
      type: 'rpc',
      caller,
      request: service && method ? `${service}/${method}` : method,
      system: rpcSystem,
    });
  }

  const method = firstAttribute(attributes, ['http.request.method', 'http.method']);
  const route = firstAttribute(attributes, ['http.route', 'url.template', 'url.path', 'http.target']);
  if (method || route) {
    return withoutEmpty({
      type: 'http',
      caller,
      userAgent: firstAttribute(attributes, ['user_agent.original', 'http.user_agent']),
      request: [method, route].filter(Boolean).join(' '),
    });
  }

  return withoutEmpty({ type: 'unknown', caller });
}

function withoutEmpty(origin: TraceOrigin): TraceOrigin {
  return Object.fromEntries(Object.entries(origin).filter(([, value]) => value)) as unknown as TraceOrigin;
}

/** Known user agents, most specific first: browsers name the engines they are compatible with too. */
const USER_AGENTS: [RegExp, string][] = [
  [/\bEdg(e|A|iOS)?\//, 'Edge'],
  [/\bOPR\//, 'Opera'],
  [/\bFirefox\//, 'Firefox'],
  [/\bChrom(e|ium)\//, 'Chrome'],
  [/\bSafari\//, 'Safari'],
  [/^curl\//, 'curl'],
  [/^Wget\//, 'Wget'],
  [/^PostmanRuntime\//, 'Postman'],
  [/^python-requests\//, 'Python requests'],
  [/^python-httpx\//, 'Python httpx'],
  [/^Go-http-client\//, 'Go HTTP client'],
  [/^okhttp\//, 'OkHttp'],
  [/^Java\//, 'Java HTTP client'],
  [/^Apache-HttpClient\//, 'Apache HttpClient'],
  [/^axios\//, 'axios'],
  [/^node-fetch\b|^undici\b/, 'Node.js'],
  [/^k6\//, 'k6'],
  [/^kube-probe\//, 'Kubernetes probe'],
  [/bot|crawler|spider/i, 'Bot'],
];

/** A short name for the client that sent the user agent, e.g. "Firefox" or "curl". */
export function shortUserAgent(userAgent: string): string {
  for (const [pattern, name] of USER_AGENTS) {
    if (pattern.test(userAgent)) return name;
  }
  const product = userAgent.split(/[\s/]/)[0];
  return product || userAgent;
}

/** What the caller is, e.g. "Firefox", "kafka", "10.0.0.3", or "External caller" if nothing is known. */
export function describeCaller(origin: TraceOrigin): string {
  if (origin.type === 'messaging') {
    return origin.system ? `${origin.system} message` : 'Message';
  }
  if (origin.userAgent) return shortUserAgent(origin.userAgent);
  if (origin.type === 'rpc' && origin.system) return `${origin.system} client`;
  return origin.caller ?? 'External caller';
}

/**
 * The origin in one line, e.g. "GET /orders from Firefox (10.0.0.3)" or
 * "kafka message from orders".
 */
export function describeOrigin(origin: TraceOrigin): string {
  if (origin.type === 'messaging') {
    return origin.caller ? `${describeCaller(origin)} from ${origin.caller}` : describeCaller(origin);
  }

  const caller = describeCaller(origin);
  const address = origin.caller && origin.caller !== caller ? ` (${origin.caller})` : '';
  const from = `${caller}${address}`;
  return origin.request ? `${origin.request} from ${from}` : from;
}

/**
 * Where a trace comes from, in one line: the request from outside the landscape that started it,
 * or that it starts within its entry service, e.g. as a scheduled job.
 */
export function describeTraceStart(origin: TraceOrigin | undefined, isExternal: boolean, service: string): string {
  if (!isExternal) return `Starts in ${service}`;
  return origin ? describeOrigin(origin) : 'External caller';
}
