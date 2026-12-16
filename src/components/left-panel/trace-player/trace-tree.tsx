import {
  AlertIcon,
  ArrowSwitchIcon,
  ChatIcon,
  CodeIcon,
  DatabaseIcon,
  GlobeIcon,
  QuestionIcon,
} from '@primer/octicons-react';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { formatDuration } from 'explorviz-frontend/src/utils/datetime/format-duration';
import { Building, City } from 'explorviz-frontend/src/schemes/flat-landscape';
import React from 'react';
import { OverlayTrigger, Tooltip } from 'react-bootstrap';
import SpanKindBadge from 'explorviz-frontend/src/components/ui/badges/span-kind-badge';
import { TraceOrigin } from 'explorviz-frontend/src/schemes/telemetry/traces';
import { SpanTree } from 'explorviz-frontend/src/utils/trace/span-tree';
import TraceOriginLabel from 'explorviz-frontend/src/components/left-panel/trace-player/trace-origin-label';

/** How the trace starts, shown above its root span. */
export interface TraceStart {
  origin?: TraceOrigin;
  isExternal: boolean;
  service: string;
}

interface TraceTreeProps {
  spanTrees: SpanTree[];
  start?: TraceStart;
  selectedSpanId?: string;
  onSpanClick(spanId: string): void;
  onSelectPreviousSpan(spanId: string): void;
  onSelectNextSpan(spanId: string): void;
}

export default function TraceTree({
  spanTrees,
  start,
  selectedSpanId,
  onSpanClick,
  onSelectPreviousSpan,
  onSelectNextSpan,
}: TraceTreeProps) {
  return (
    <div className="trace-tree">
      {start && (
        <div className="trace-tree-start">
          <TraceOriginLabel {...start} />
        </div>
      )}
      {spanTrees.map((st) => {
        return (
          <SpanTreeItem
            key={st.data.spanId}
            spanTree={st}
            selectedSpanId={selectedSpanId}
            onClick={onSpanClick}
            onSelectPrevious={onSelectPreviousSpan}
            onSelectNext={onSelectNextSpan}
          />
        );
      })}
    </div>
  );
}

interface SpanTreeProps {
  spanTree: SpanTree;
  selectedSpanId?: string;
  depth?: number;
  onClick(spanId: string): void;
  onSelectPrevious(spanId: string): void;
  onSelectNext(spanId: string): void;
}

function SpanTreeItem({ spanTree, selectedSpanId, depth = 0, onClick, onSelectPrevious, onSelectNext }: SpanTreeProps) {
  const buildings = useModelStore((state) => state.buildings);
  const cities = Object.values(useModelStore((state) => state.cities));
  const telemetryKeyToEntityId = useModelStore((state) => state.telemetryKeyToEntityId);

  let entity: Building | City | undefined;
  const buildingId = telemetryKeyToEntityId.get(spanTree.data.telemetryKey);
  entity = buildingId ? buildings[buildingId] : undefined;

  if (entity === undefined) {
    entity = cities.find((c) => c.name === spanTree.data.serviceName);
  }

  let typeIcon;
  switch (entity?.type) {
    case 'code':
      typeIcon = <CodeIcon />;
      break;
    case 'database':
      typeIcon = <DatabaseIcon />;
      break;
    case 'http':
      typeIcon = <GlobeIcon />;
      break;
    case 'rpc':
      typeIcon = <ArrowSwitchIcon />;
      break;
    case 'messaging':
      typeIcon = <ChatIcon />;
      break;
    default:
      typeIcon = <QuestionIcon />;
  }

  const isSelected = selectedSpanId === spanTree.data.spanId;
  const invalidParent = spanTree.parent === undefined && spanTree.data.parentSpanId !== undefined;

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') {
      return;
    }

    event.stopPropagation();
    event.preventDefault();

    switch (event.key) {
      case 'ArrowUp':
        onSelectPrevious(spanTree.data.spanId);
        break;
      case 'ArrowDown':
        onSelectNext(spanTree.data.spanId);
        break;
    }
  };

  return (
    <>
      <div
        className={`trace-tree-item${isSelected ? ' selected' : ''}`}
        style={{ marginLeft: `${depth}rem` }}
        onClick={() => onClick(spanTree.data.spanId)}
        onKeyDown={handleKeyDown}
        ref={(elem) => {
          if (isSelected) {
            elem?.scrollIntoView({
              behavior: 'smooth',
              block: 'center',
              inline: 'nearest',
            });
            elem?.focus();
          }
        }}
        role="button"
        tabIndex={0}
      >
        {typeIcon}

        <div>
          {spanTree.data.serviceName} <span className="trace-tree-detail">{spanTree.data.name}</span>
        </div>

        <span className="trace-tree-detail">
          {formatDuration(spanTree.data.endUnixNano - spanTree.data.startUnixNano)}
        </span>

        <SpanKindBadge kind={spanTree.data.kind} className="trace-tree-kind" />

        {invalidParent && (
          <OverlayTrigger
            placement={'top'}
            trigger={['hover', 'focus']}
            overlay={<Tooltip>Span specifies parent ID but parent span could not be found</Tooltip>}
          >
            <AlertIcon size={14} className="text-danger" />
          </OverlayTrigger>
        )}
      </div>

      {spanTree.children.map((child) => (
        <SpanTreeItem
          key={child.data.spanId}
          spanTree={child}
          selectedSpanId={selectedSpanId}
          depth={depth + 1}
          onClick={onClick}
          onSelectPrevious={onSelectPrevious}
          onSelectNext={onSelectNext}
        />
      ))}
    </>
  );
}
