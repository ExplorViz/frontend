import { describe, expect, it } from 'vitest';
import {
  describeOrigin,
  describeTraceStart,
  isEntryKind,
  originOfSpan,
  shortUserAgent,
} from 'explorviz-frontend/src/utils/trace/trace-origin';
import { span } from 'explorviz-frontend/tests/trace/fixtures';

describe('isEntryKind', () => {
  it('holds for spans that handle a request from elsewhere, in any spelling', () => {
    expect(isEntryKind('Server')).toBe(true);
    expect(isEntryKind('SPAN_KIND_CONSUMER')).toBe(true);
    expect(isEntryKind('Internal')).toBe(false);
    expect(isEntryKind('Client')).toBe(false);
  });
});

describe('originOfSpan', () => {
  it('reads the origin the collector recorded', () => {
    const root = span('a', {
      kind: 'Server',
      attributes: {
        'explorviz.origin.type': 'http',
        'explorviz.origin.caller': '10.0.0.3',
        'explorviz.origin.request': 'GET /orders',
        // Raw attributes are ignored once the collector recorded the origin
        'client.address': '10.9.9.9',
      },
    });

    expect(originOfSpan(root)).toEqual({ type: 'http', caller: '10.0.0.3', request: 'GET /orders' });
  });

  it('reads the semantic conventions of telemetry recorded before the collector did', () => {
    const root = span('a', {
      kind: 'Server',
      attributes: {
        'http.method': 'POST',
        'http.route': '/checkout',
        'net.peer.ip': '192.168.1.5',
        'http.user_agent': 'curl/8.5.0',
      },
    });

    expect(originOfSpan(root)).toEqual({
      type: 'http',
      caller: '192.168.1.5',
      userAgent: 'curl/8.5.0',
      request: 'POST /checkout',
    });
  });

  it('describes received messages by their destination', () => {
    const root = span('a', {
      kind: 'Consumer',
      attributes: { 'messaging.system': 'kafka', 'messaging.destination.name': 'orders' },
    });

    expect(originOfSpan(root)).toEqual({ type: 'messaging', caller: 'orders', system: 'kafka' });
  });

  it('has none for spans that start inside their service', () => {
    expect(originOfSpan(span('a', { kind: 'Internal', attributes: { 'client.address': '1.2.3.4' } }))).toBeUndefined();
  });
});

describe('shortUserAgent', () => {
  it('names browsers by the most specific engine they claim', () => {
    const chrome =
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    expect(shortUserAgent(chrome)).toBe('Chrome');
    expect(shortUserAgent(`${chrome} Edg/131.0.0.0`)).toBe('Edge');
    expect(shortUserAgent('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0')).toBe('Firefox');
  });

  it('names common tools, and else the product of the user agent', () => {
    expect(shortUserAgent('curl/8.5.0')).toBe('curl');
    expect(shortUserAgent('kube-probe/1.31')).toBe('Kubernetes probe');
    expect(shortUserAgent('my-agent/2.0 (internal)')).toBe('my-agent');
  });
});

describe('describeOrigin', () => {
  it('names the request, the client and its address', () => {
    expect(
      describeOrigin({
        type: 'http',
        caller: '10.0.0.3',
        userAgent: 'Mozilla/5.0 Firefox/133.0',
        request: 'GET /orders',
      })
    ).toBe('GET /orders from Firefox (10.0.0.3)');
  });

  it('names the address alone if nothing else is known about the client', () => {
    expect(describeOrigin({ type: 'unknown', caller: '10.0.0.3' })).toBe('10.0.0.3');
    expect(describeOrigin({ type: 'unknown' })).toBe('External caller');
  });

  it('names the system and destination of a message', () => {
    expect(describeOrigin({ type: 'messaging', caller: 'orders', system: 'kafka' })).toBe('kafka message from orders');
  });
});

describe('describeTraceStart', () => {
  it('tells that a trace without caller from outside starts in its service', () => {
    expect(describeTraceStart(undefined, false, 'billing')).toBe('Starts in billing');
    expect(describeTraceStart(undefined, true, 'billing')).toBe('External caller');
  });
});
