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
import { formatDuration } from 'explorviz-frontend/src/utils/datetime/format-duration';
import { CROSS_COMMIT_IDENTIFIER } from 'explorviz-frontend/src/schemes/evolution-data';
import { CommSummary } from 'explorviz-frontend/src/schemes/dynamic/communication';
import { Span, TraceOverview } from 'explorviz-frontend/src/schemes/telemetry/traces';
import { getMountedCommunication } from 'explorviz-frontend/src/view-objects/3d/city/communication/mounted-communications';
import gsap from 'gsap';
import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from 'react';
import { Spinner } from 'react-bootstrap';
import { Vector3 } from 'three';
import TraceTree from 'explorviz-frontend/src/components/left-panel/trace-player/trace-tree';

export interface SpanTree {
  data: Span;
  children: SpanTree[];
  parent?: SpanTree;
}

function toSpanTree(spans: Span[]) {
  const spanById = new Map<string, SpanTree>(spans.values().map((span) => [span.spanId, { data: span, children: [] }]));

  const roots: SpanTree[] = [];

  for (const span of spanById.values()) {
    const parent = span.data.parentSpanId ? spanById.get(span.data.parentSpanId) : undefined;

    if (parent) {
      span.parent = parent;
      parent.children.push(span);
    } else {
      roots.push(span);
    }
  }

  const sortRecursively = (spans: SpanTree[]): void => {
    spans.sort((a, b) => Number(a.data.startUnixNano - b.data.endUnixNano));

    for (const span of spans) {
      sortRecursively(span.children);
    }
  };

  sortRecursively(roots);

  return roots;
}

function flattenSpanTree(spanTree: SpanTree): Span[] {
  const result: Span[] = [spanTree.data];
  for (const child of spanTree.children) {
    result.push(...flattenSpanTree(child));
  }
  return result;
}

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

export default function TraceDetails({ traceOverview, onBackClick }: TraceDetailsProps) {
  const cities = useModelStore((state) => state.cities);
  const telemetryKeyToEntityId = useModelStore((state) => state.telemetryKeyToEntityId);
  const landscapeToken = useLandscapeTokenStore((state) => state.token);
  const lookAtEntity = useCameraControlsStore((state) => state.lookAtEntity);
  const setCommunications = useCommunicationStore((state) => state.setCommunications);
  const setVisualizationPaused = useRenderingServiceStore((state) => state.setVisualizationPaused);
  const showErrorToastMessage = useToastHandlerStore((state) => state.showErrorToastMessage);

  const [spanData, setSpanData] = useState<{
    tree: SpanTree[];
    flat: Span[];
  } | null>(null);
  const [selectedSpanIndex, setSelectedSpanIndex] = useState<number | null>(null);
  const cameraAnimation = useRef<gsap.core.Timeline | undefined>(undefined);

  const handleSpanChange = useCallback(
    (newSpan: Span, parent?: Span, previousSpan?: Span, animateStep = true) => {
      cameraAnimation.current?.kill();
      cameraAnimation.current = undefined;
      const getEntityId = (span: Span) =>
        span.telemetryKey
          ? telemetryKeyToEntityId.get(span.telemetryKey)
          : Object.values(cities).find((c) => c.name === span.serviceName)?.id;
      const entityId = getEntityId(newSpan);

      if (!entityId) {
        return;
      }

      const targetId = findFirstEntityWithOpenedParent(entityId);
      const previousId = previousSpan && getEntityId(previousSpan);
      if (animateStep && previousId && findFirstEntityWithOpenedParent(previousId) === targetId) {
        highlightOnly([entityId]);
        cameraAnimation.current = bounceCamera();
        return;
      }

      const origin = previousSpan?.parentSpanId === newSpan.spanId ? previousSpan : parent;
      const originId = origin && getEntityId(origin);
      const sourceId = originId && findFirstEntityWithOpenedParent(originId);
      const comm = sourceId
        ? Object.values(useModelStore.getState().aggregatedCommunications).find(
            ({ sourceEntity, targetEntity }) =>
              (sourceEntity.id === sourceId && targetEntity.id === targetId) ||
              (sourceEntity.id === targetId && targetEntity.id === sourceId)
          )
        : undefined;

      // One action: the span's entity (and the call to it) become the only own highlights.
      highlightOnly(comm ? [entityId, comm.id] : [entityId]);

      if (comm && animateStep) {
        cameraAnimation.current = animateAlongCommunication(comm.id, comm.targetEntity.id === sourceId);
      }

      if (!cameraAnimation.current) {
        lookAtEntity(entityId, 1);
      }
    },
    [cities, telemetryKeyToEntityId, lookAtEntity]
  );

  useEffect(
    () => () => {
      cameraAnimation.current?.kill();
    },
    []
  );

  const handleStepBackClick = () => {
    if (selectedSpanIndex === null || selectedSpanIndex === 0 || spanData === null) {
      return;
    }
    const newIndex = selectedSpanIndex - 1;

    const newSpan = spanData.flat[newIndex];
    const parent = spanData.flat.find((s) => s.spanId === newSpan.parentSpanId);

    setSelectedSpanIndex(newIndex);
    handleSpanChange(newSpan, parent, spanData.flat[selectedSpanIndex]);
  };

  const handleStepForwardClick = () => {
    if (selectedSpanIndex === null || spanData === null || selectedSpanIndex >= spanData.flat.length - 1) {
      return;
    }
    const newIndex = selectedSpanIndex + 1;

    const newSpan = spanData.flat[newIndex];
    const parent = spanData.flat.find((s) => s.spanId === newSpan.parentSpanId);

    setSelectedSpanIndex(newIndex);
    handleSpanChange(newSpan, parent, spanData.flat[selectedSpanIndex]);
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
    if (newIndex === undefined || newIndex < 0 || spanData === null) {
      return;
    }

    const newSpan = spanData.flat[newIndex];
    const parent = spanData.flat.find((s) => s.spanId === newSpan.parentSpanId);

    setSelectedSpanIndex(newIndex);
    const previousSpan = selectedSpanIndex === null ? undefined : spanData.flat[selectedSpanIndex];
    const animateStep = selectedSpanIndex !== null && Math.abs(newIndex - selectedSpanIndex) <= 1;
    handleSpanChange(newSpan, parent, previousSpan, animateStep);
  };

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
        const flat = tree.flatMap(flattenSpanTree);
        setSpanData({ tree: tree, flat: flat });
        const selectedSpanIndex = receivedSpans.length > 0 ? 0 : null;
        setSelectedSpanIndex(selectedSpanIndex);
        if (selectedSpanIndex !== null) {
          handleSpanChange(flat[selectedSpanIndex]);
        }
      } catch (error) {
        if (request.signal.aborted) {
          return;
        }
        console.error(error);
        showErrorToastMessage('Failed to fetch spans for trace');
        setSpanData({ tree: [], flat: [] });
        setSelectedSpanIndex(null);
      }
    };

    fetchAndUpdate();

    return () => request.abort();
  }, [traceOverview, landscapeToken, fetchSpans, handleSpanChange, showErrorToastMessage]);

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

  return (
    <div className="panel-stack" onKeyDown={handleKeyDown}>
      <section className="panel-group" aria-labelledby="trace-details-title">
        <header className="panel-group-header trace-details-header">
          <button
            type="button"
            className="panel-icon-button"
            onClick={onBackClick}
            title="Back to traces"
            aria-label="Back to traces"
          >
            <ArrowLeftIcon size={14} />
          </button>
          <h6 className="panel-group-title trace-details-title" id="trace-details-title">
            Trace: <code>{traceOverview.name}</code>
          </h6>
          <span className="trace-details-duration">
            {formatDuration(traceOverview.endUnixNano - traceOverview.startUnixNano)}
          </span>
        </header>

        <div className="panel-group-body">
          {spanData !== null && spanData.flat.length > 0 && selectedSpanIndex !== null && (
            <div className="panel-row">
              <span className="panel-label">Span</span>
              <div className="panel-control">
                <button
                  type="button"
                  className="panel-icon-button"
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
                  className="panel-icon-button"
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
              selectedSpanId={selectedSpan?.spanId}
              onSpanClick={handleSpanClick}
              onSelectPreviousSpan={handleStepBackClick}
              onSelectNextSpan={handleStepForwardClick}
            />
          )}

          {!selectedSpan && (
            <div className="panel-row">
              {spanData === null ? <span className="panel-hint">No span is selected.</span> : <Spinner size="sm" />}
            </div>
          )}
        </div>
      </section>

      {selectedSpan && (
        <section className="panel-group" aria-labelledby="trace-details-span-title">
          <header className="panel-group-header">
            <h6 className="panel-group-title trace-details-title" id="trace-details-span-title">
              {selectedSpan.serviceName}: {selectedSpan.name} <SpanKindBadge kind={selectedSpan.kind} />
            </h6>
          </header>
          <div className="panel-group-body">
            <div className="panel-row">
              <span className="panel-label">Duration</span>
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
