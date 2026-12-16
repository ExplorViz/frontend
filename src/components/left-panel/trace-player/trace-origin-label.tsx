import { ArrowSwitchIcon, BrowserIcon, InboxIcon, PlayIcon, SignInIcon } from '@primer/octicons-react';
import { TraceOrigin } from 'explorviz-frontend/src/schemes/telemetry/traces';
import { describeTraceStart, TRACE_ENTRY_COLOR } from 'explorviz-frontend/src/utils/trace/trace-origin';

/** An icon for how a trace starts: by a request from outside of the landscape, or within a service. */
export function TraceOriginIcon({ origin, isExternal }: { origin?: TraceOrigin; isExternal: boolean }) {
  if (!isExternal) return <PlayIcon size={14} />;
  switch (origin?.type) {
    case 'http':
      return <BrowserIcon size={14} />;
    case 'rpc':
      return <ArrowSwitchIcon size={14} />;
    case 'messaging':
      return <InboxIcon size={14} />;
    default:
      return <SignInIcon size={14} />;
  }
}

/** The origin of a trace with its icon. */
export default function TraceOriginLabel({
  origin,
  isExternal,
  service,
}: {
  origin?: TraceOrigin;
  isExternal: boolean;
  service: string;
}) {
  const text = describeTraceStart(origin, isExternal, service);
  return (
    <span className="trace-origin" title={text} style={{ color: TRACE_ENTRY_COLOR }}>
      <TraceOriginIcon origin={origin} isExternal={isExternal} />
      <span className="trace-origin-text">{text}</span>
    </span>
  );
}
