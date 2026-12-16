import { ArrowLeftIcon, ChevronLeftIcon, ChevronRightIcon } from '@primer/octicons-react';
import AttributesTable from 'explorviz-frontend/src/components/ui/attributes-table';
import SpanKindBadge from 'explorviz-frontend/src/components/ui/badges/span-kind-badge';
import useCommunicationFetch from 'explorviz-frontend/src/hooks/fetch/useCommunicationFetch';
import useSpanFetch from 'explorviz-frontend/src/hooks/fetch/useSpanFetch';
import { useCameraControlsStore } from 'explorviz-frontend/src/stores/interaction/camera-controls-store';
import { useCommunicationStore } from 'explorviz-frontend/src/stores/landscape/communication-store';
import { useLandscapeTokenStore } from 'explorviz-frontend/src/stores/auth/landscape-token';
import { useRenderingServiceStore } from 'explorviz-frontend/src/stores/rendering-service';
import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { useToastHandlerStore } from 'explorviz-frontend/src/stores/ui/toast-handler';
import { findFirstEntityWithOpenedParent } from 'explorviz-frontend/src/utils/city-rendering/communication-layouter';
import { highlightOnly } from 'explorviz-frontend/src/utils/city-rendering/highlighting';
import { useTraceOverlayStore } from 'explorviz-frontend/src/stores/trace-overlay-store';
import { flattenSpanTrees, SpanTree, toSpanTree } from 'explorviz-frontend/src/utils/trace/span-tree';
import { findDirectedCommunication } from 'explorviz-frontend/src/utils/trace/trace-edges';
import { isEntryKind, originOfSpan } from 'explorviz-frontend/src/utils/trace/trace-origin';
import TraceOriginLabel from 'explorviz-frontend/src/components/left-panel/trace-player/trace-origin-label';
import { formatDuration } from 'explorviz-frontend/src/utils/datetime/format-duration';
import { CROSS_COMMIT_IDENTIFIER } from 'explorviz-frontend/src/schemes/evolution-data';
import { CommSummary } from 'explorviz-frontend/src/schemes/dynamic/communication';
import { Span, TraceOverview } from 'explorviz-frontend/src/schemes/telemetry/traces';
import { getMountedCommunication } from 'explorviz-frontend/src/view-objects/communication/mounted-communications';
import gsap from 'gsap';
import { type KeyboardEvent, useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { Spinner } from 'react-bootstrap';
import { Vector3 } from 'three';
import TraceTree, { TraceStart } from 'explorviz-frontend/src/components/left-panel/trace-player/trace-tree';

function animateAlongCommunication(communicationId: string, reverse: boolean) {
  const camera = useCameraControlsStore.getState().cameraControlsRef?.current;
  const communication = getMountedCommunication(communicationId);
  if (!camera || !communication?.object.visible || communication.curve.getLength() === 0) {
    return;
  }
  const { object, curve } = communication;

  object.updateWorldMatrix(true, false);
  const worldMatrix = object.matrixWorld.clone();
  const start = curve.getPointAt(reverse ? 1 : 0).applyMatrix4(worldMatrix);
  const initialPosition = camera.getPosition(new Vector3(), false);
  const initialTarget = camera.getTarget(new Vector3(), false);
  const offset = new Vector3(1, 1, 1);
  const startPosition = start.clone().add(offset);
  const position = new Vector3();
  const target = new Vector3();
  const setView = () => camera.setLookAt(position.x, position.y, position.z, target.x, target.y, target.z, false);
  const approach = { progress: 0 };
  const traversal = { progress: 0 };

  return gsap
    .timeline()
    .to(approach, {
      progress: 1,
      duration: 0.35,
      ease: 'power2.inOut',
      onUpdate: () => {
        position.lerpVectors(initialPosition, startPosition, approach.progress);
        target.lerpVectors(initialTarget, start, approach.progress);
        setView();
      },
    })
    .to(traversal, {
      progress: 1,
      duration: 0.85,
      ease: 'power2.inOut',
      onUpdate: () => {
        curve.getPointAt(reverse ? 1 - traversal.progress : traversal.progress, target).applyMatrix4(worldMatrix);
        position.copy(target).add(offset);
        setView();
      },
    });
}

function bounceCamera() {
  const camera = useCameraControlsStore.getState().cameraControlsRef?.current;
  if (!camera) {
    return;
  }

  const position = camera.getPosition(new Vector3(), false);
  const target = camera.getTarget(new Vector3(), false);
  const bounce = { height: 0 };
  const setHeight = (height: number) =>
    camera.setLookAt(position.x, position.y + height, position.z, target.x, target.y, target.z, false);
  return gsap.timeline({ onInterrupt: () => setHeight(0) }).to(bounce, {
    height: 0.2,
    duration: 0.2,
    ease: 'sine.inOut',
    repeat: 1,
    yoyo: true,
    onUpdate: () => setHeight(bounce.height),
  });
}

interface TraceDetailsProps {
  traceOverview: TraceOverview;
  onBackClick(): void;
}

interface SpanData {
  tree: SpanTree[];
  /** The spans in the order of the tree view, which is the order of stepping through them */
  flat: Span[];
  byId: Map<string, Span>;
}

export default function TraceDetails({ traceOverview, onBackClick }: TraceDetailsProps) {
  const cities = useModelStore((state) => state.cities);
  const telemetryKeyToEntityId = useModelStore((state) => state.telemetryKeyToEntityId);
  const landscapeToken = useLandscapeTokenStore((state) => state.token);
  const lookAtEntity = useCameraControlsStore((state) => state.lookAtEntity);
  const setCommunications = useCommunicationStore((state) => state.setCommunications);
  const setVisualizationPaused = useRenderingServiceStore((state) => state.setVisualizationPaused);
  const showErrorToastMessage = useToastHandlerStore((state) => state.showErrorToastMessage);
  const showTrace = useTraceOverlayStore((state) => state.showTrace);
  const showStep = useTraceOverlayStore((state) => state.showStep);
  const clearOverlay = useTraceOverlayStore((state) => state.clear);

  const [spanData, setSpanData] = useState<SpanData | null>(null);
  const [selectedSpanIndex, setSelectedSpanIndex] = useState<number | null>(null);
  const cameraAnimation = useRef<gsap.core.Timeline | undefined>(undefined);

  /** The Building of the span, or else the City of its service; undefined if the landscape has neither. */
  const entityIdOf = useCallback(
    (span: Span): string | undefined => {
      const buildingId = span.telemetryKey ? telemetryKeyToEntityId.get(span.telemetryKey) : undefined;
      return buildingId ?? Object.values(cities).find((c) => c.name === span.serviceName)?.id;
    },
    [cities, telemetryKeyToEntityId]
  );

  const selectSpan = (data: SpanData, newSpan: Span, previousSpan?: Span, animateStep = true) => {
    cameraAnimation.current?.kill();
    cameraAnimation.current = undefined;

    const parent = newSpan.parentSpanId ? data.byId.get(newSpan.parentSpanId) : undefined;
    const entityId = entityIdOf(newSpan);
    const parentEntityId = parent && entityIdOf(parent);

    showStep(
      entityId
        ? {
            calleeEntityId: entityId,
            callerEntityId: parentEntityId !== entityId ? parentEntityId : undefined,
            isEntry: newSpan.spanId === data.tree[0]?.data.spanId,
          }
        : undefined
    );

    if (!entityId) {
      // Nothing in the city belongs to the span, so nothing is highlighted rather than the previous span
      highlightOnly([]);
      return;
    }

    const communications = Object.values(useModelStore.getState().aggregatedCommunications);
    const targetId = findFirstEntityWithOpenedParent(entityId);
    const callerId = parentEntityId && findFirstEntityWithOpenedParent(parentEntityId);
    const call = callerId ? findDirectedCommunication(callerId, targetId, communications) : undefined;

    // One action: the span's entity and the call to it become the only own highlights.
    highlightOnly(call ? [entityId, call.communication.id] : [entityId]);

    const previousId = previousSpan && entityIdOf(previousSpan);
    if (animateStep && previousId && findFirstEntityWithOpenedParent(previousId) === targetId) {
      cameraAnimation.current = bounceCamera();
      return;
    }

    // The camera moves from where it was: back from a called span to its caller, or else along the call
    const from = previousSpan?.parentSpanId === newSpan.spanId ? previousSpan : parent;
    const fromEntityId = from && entityIdOf(from);
    const fromId = fromEntityId && findFirstEntityWithOpenedParent(fromEntityId);
    const movement = fromId ? findDirectedCommunication(fromId, targetId, communications) : undefined;

    if (movement && animateStep) {
      cameraAnimation.current = animateAlongCommunication(movement.communication.id, movement.reverse);
    }

    if (!cameraAnimation.current) {
      lookAtEntity(entityId, 1);
    }
  };

  useEffect(
    () => () => {
      cameraAnimation.current?.kill();
    },
    []
  );

  const selectSpanAt = (newIndex: number, animateStep?: boolean) => {
    if (spanData === null || newIndex < 0 || newIndex >= spanData.flat.length) {
      return;
    }
    const previousSpan = selectedSpanIndex === null ? undefined : spanData.flat[selectedSpanIndex];
    setSelectedSpanIndex(newIndex);
    selectSpan(
      spanData,
      spanData.flat[newIndex],
      previousSpan,
      animateStep ?? (selectedSpanIndex !== null && Math.abs(newIndex - selectedSpanIndex) <= 1)
    );
  };

  const handleStepBackClick = () => {
    if (selectedSpanIndex !== null && selectedSpanIndex > 0) {
      selectSpanAt(selectedSpanIndex - 1);
    }
  };

  const handleStepForwardClick = () => {
    if (selectedSpanIndex !== null) {
      selectSpanAt(selectedSpanIndex + 1);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) {
      return;
    }

    event.preventDefault();
    event.stopPropagation();
    if (event.key === 'ArrowLeft') {
      handleStepBackClick();
    } else {
      handleStepForwardClick();
    }
  };

  const handleSpanClick = (spanId: string) => {
    const newIndex = spanData?.flat.findIndex((s) => s.spanId === spanId);
    if (newIndex !== undefined && newIndex >= 0) {
      selectSpanAt(newIndex);
    }
  };

  /** The origin of the trace: from the root span's attributes, or else from the trace overview. */
  const entryOrigin = (root: Span | undefined) =>
    root &&
    (originOfSpan(root) ??
      (traceOverview.entrypoint?.spanId === root.spanId ? traceOverview.entrypoint.origin : undefined));

  const onSpansLoaded = useEffectEvent((data: SpanData) => {
    const root = data.tree[0]?.data;
    showTrace({
      entityId: root && entityIdOf(root),
      isExternal: root !== undefined && isEntryKind(root.kind),
      origin: entryOrigin(root),
    });

    const firstIndex = data.flat.length > 0 ? 0 : null;
    setSelectedSpanIndex(firstIndex);
    if (firstIndex !== null) {
      selectSpan(data, data.flat[firstIndex]);
    }
  });

  const fetchSpans = useSpanFetch();
  const fetchCommunication = useCommunicationFetch();

  useEffect(() => {
    if (!landscapeToken) {
      return;
    }

    const request = new AbortController();

    const fetchAndUpdate = async () => {
      try {
        const receivedSpans = await fetchSpans(
          {
            landscapeTokenId: landscapeToken.value,
            traceId: traceOverview.traceId,
            sortBy: 'oldest',
          },
          request.signal
        );
        if (request.signal.aborted) {
          return;
        }
        const tree = toSpanTree(receivedSpans);
        const data: SpanData = {
          tree,
          flat: flattenSpanTrees(tree),
          byId: new Map(receivedSpans.map((span) => [span.spanId, span])),
        };
        setSpanData(data);
        onSpansLoaded(data);
      } catch (error) {
        if (request.signal.aborted) {
          return;
        }
        console.error(error);
        showErrorToastMessage('Failed to fetch spans for trace');
        setSpanData({ tree: [], flat: [], byId: new Map() });
        setSelectedSpanIndex(null);
      }
    };

    fetchAndUpdate();

    return () => {
      request.abort();
      clearOverlay();
    };
  }, [traceOverview, landscapeToken, fetchSpans, showErrorToastMessage, clearOverlay]);

  useEffect(() => {
    if (!landscapeToken) {
      return;
    }

    let fetchedData: CommSummary | undefined;
    const request = new AbortController();

    const fetchCommunicationForSelectedTrace = async () => {
      try {
        const receivedComm = await fetchCommunication(
          {
            landscapeTokenId: landscapeToken.value,
            traceId: traceOverview.traceId,
          },
          request.signal
        );
        if (request.signal.aborted) {
          return;
        }
        fetchedData = receivedComm;

        setCommunications(receivedComm);

        useRenderingServiceStore.setState((state) => ({
          _landscapeData: {
            ...state._landscapeData!,
            aggregatedFileCommunication: receivedComm,
          },

          currentRuntimeLandscapeData: new Map(state.currentRuntimeLandscapeData).set(CROSS_COMMIT_IDENTIFIER, {
            ...state.currentRuntimeLandscapeData.get(CROSS_COMMIT_IDENTIFIER)!,
            aggregatedFileCommunication: receivedComm,
          }),
        }));

        setVisualizationPaused(true);
      } catch (error) {
        if (request.signal.aborted) {
          return;
        }
        console.error(error);
        showErrorToastMessage('Failed to fetch communication for trace');
      }
    };

    fetchCommunicationForSelectedTrace();

    const prevComms = useCommunicationStore.getState().allCommunication;
    const prevAggregatedFileCommunication =
      useRenderingServiceStore.getState()._landscapeData!.aggregatedFileCommunication;

    return function restorePreviousCommunication() {
      request.abort();

      if (!fetchedData) {
        return;
      }

      if (Object.is(useCommunicationStore.getState().allCommunication, fetchedData)) {
        setCommunications(prevComms);
      }

      if (Object.is(useRenderingServiceStore.getState()._landscapeData?.aggregatedFileCommunication, fetchedData)) {
        useRenderingServiceStore.setState((state) => ({
          ...state,

          _landscapeData: {
            ...state._landscapeData!,
            aggregatedFileCommunication: prevAggregatedFileCommunication,
          },

          currentRuntimeLandscapeData: new Map(state.currentRuntimeLandscapeData).set(CROSS_COMMIT_IDENTIFIER, {
            ...state.currentRuntimeLandscapeData.get(CROSS_COMMIT_IDENTIFIER)!,
            aggregatedFileCommunication: prevAggregatedFileCommunication,
          }),
        }));
      }
    };
  }, [
    traceOverview,
    landscapeToken,
    fetchCommunication,
    setCommunications,
    setVisualizationPaused,
    showErrorToastMessage,
  ]);

  const selectedSpan = spanData?.flat[selectedSpanIndex ?? 0];

  const root = spanData?.tree[0]?.data;
  const start: TraceStart | undefined = root && {
    origin: entryOrigin(root),
    isExternal: isEntryKind(root.kind),
    service: root.serviceName,
  };

  return (
    <div className="eviz-stack" onKeyDown={handleKeyDown}>
      <section className="eviz-card" aria-labelledby="trace-details-title">
        <header className="eviz-card-header trace-details-header">
          <button
            type="button"
            className="eviz-icon-button"
            onClick={onBackClick}
            title="Back to traces"
            aria-label="Back to traces"
          >
            <ArrowLeftIcon size={14} />
          </button>
          <h6 className="eviz-card-title trace-details-title" id="trace-details-title">
            Trace: <code>{traceOverview.name}</code>
          </h6>
          <span className="trace-details-duration">
            {formatDuration(traceOverview.endUnixNano - traceOverview.startUnixNano)}
          </span>
        </header>

        <div className="eviz-card-body">
          {spanData !== null && spanData.flat.length > 0 && selectedSpanIndex !== null && (
            <div className="eviz-row">
              <span className="eviz-label">Span</span>
              <div className="eviz-control">
                <button
                  type="button"
                  className="eviz-icon-button"
                  onClick={handleStepBackClick}
                  disabled={selectedSpanIndex === 0}
                  title="Previous span"
                  aria-label="Previous span"
                >
                  <ChevronLeftIcon size={14} />
                </button>
                <span className="trace-details-step user-select-none">
                  {selectedSpanIndex + 1} / {spanData.flat.length}
                </span>
                <button
                  type="button"
                  className="eviz-icon-button"
                  onClick={handleStepForwardClick}
                  disabled={selectedSpanIndex === spanData.flat.length - 1}
                  title="Next span"
                  aria-label="Next span"
                >
                  <ChevronRightIcon size={14} />
                </button>
              </div>
            </div>
          )}

          {spanData !== null && spanData.flat.length > 0 && (
            <TraceTree
              spanTrees={spanData.tree}
              start={start}
              selectedSpanId={selectedSpan?.spanId}
              onSpanClick={handleSpanClick}
              onSelectPreviousSpan={handleStepBackClick}
              onSelectNextSpan={handleStepForwardClick}
            />
          )}

          {!selectedSpan && (
            <div className="eviz-row">
              {spanData === null ? <Spinner size="sm" /> : <span className="eviz-hint">The trace has no spans.</span>}
            </div>
          )}
        </div>
      </section>

      {selectedSpan && spanData && (
        <section className="eviz-card" aria-labelledby="trace-details-span-title">
          <header className="eviz-card-header">
            <h6 className="eviz-card-title trace-details-title" id="trace-details-span-title">
              {selectedSpan.serviceName}: {selectedSpan.name} <SpanKindBadge kind={selectedSpan.kind} />
            </h6>
          </header>
          <div className="eviz-card-body">
            <div className="eviz-row">
              <span className="eviz-label">Called by</span>
              <SpanCaller
                span={selectedSpan}
                caller={selectedSpan.parentSpanId ? spanData.byId.get(selectedSpan.parentSpanId) : undefined}
                start={selectedSpan.spanId === root?.spanId ? start : undefined}
                onSpanClick={handleSpanClick}
              />
            </div>
            {!entityIdOf(selectedSpan) && (
              <div className="eviz-row">
                <span className="eviz-hint">
                  Not shown in the city: the landscape has no Building or City for{' '}
                  <code>{selectedSpan.serviceName}</code>.
                </span>
              </div>
            )}
            <div className="eviz-row">
              <span className="eviz-label">Duration</span>
              <span className="trace-details-value">
                {formatDuration(selectedSpan.endUnixNano - selectedSpan.startUnixNano)}
              </span>
            </div>
            <details className="trace-attributes" open>
              <summary>Span Attributes</summary>
              <AttributesTable attributes={selectedSpan.spanAttributes} />
            </details>
            <details className="trace-attributes" open>
              <summary>Resource Attributes</summary>
              <AttributesTable attributes={selectedSpan.resourceAttributes} />
            </details>
          </div>
        </section>
      )}
    </div>
  );
}

/** The span that called the selected one, or what is known about the caller of the trace. */
function SpanCaller({
  span,
  caller,
  start,
  onSpanClick,
}: {
  span: Span;
  caller?: Span;
  start?: TraceStart;
  onSpanClick(spanId: string): void;
}) {
  if (caller) {
    return (
      <button type="button" className="trace-caller-link" onClick={() => onSpanClick(caller.spanId)}>
        <span className="trace-caller-name">
          {caller.serviceName}: {caller.name}
        </span>
        <SpanKindBadge kind={caller.kind} />
      </button>
    );
  }
  if (start) {
    return <TraceOriginLabel {...start} />;
  }
  if (span.parentSpanId) {
    return <span className="eviz-hint">Caller span is missing from the trace</span>;
  }
  return <span className="eviz-hint">—</span>;
}
