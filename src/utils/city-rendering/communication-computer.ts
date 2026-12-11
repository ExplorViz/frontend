import { useModelStore } from 'explorviz-frontend/src/stores/repos/model-repository';
import { findFirstEntityWithOpenedParent } from 'explorviz-frontend/src/utils/city-rendering/communication-layouter';
import AggregatedCommunication from 'explorviz-frontend/src/schemes/dynamic/aggregated-communication';
import { Comm, CommSummary } from 'explorviz-frontend/src/schemes/dynamic/communication';
import { FlatLandscape, isBuilding, isCity, isDistrict } from 'explorviz-frontend/src/schemes/flat-landscape';

export function computeBuildingCommunication(flatLandscape: FlatLandscape, aggregatedFileCommunication?: CommSummary) {
  if (
    !aggregatedFileCommunication ||
    !aggregatedFileCommunication.communications ||
    aggregatedFileCommunication.communications.length === 0
  ) {
    return [];
  }

  // The keys are those of the given landscape, not of the model store: the store still holds the
  // models of the landscape shown before, which lack the entities that are new in this one.
  const telemetryKeys = new Set<string>();
  for (const entities of [flatLandscape.cities, flatLandscape.districts, flatLandscape.buildings]) {
    for (const entity of Object.values(entities ?? {})) {
      if (entity.telemetryKey !== undefined) {
        telemetryKeys.add(entity.telemetryKey);
      }
    }
  }

  return aggregatedFileCommunication.communications.filter(
    (comm) => telemetryKeys.has(comm.sourceEntityKey) && telemetryKeys.has(comm.targetEntityKey)
  );
}

export function computeAggregatedCommunication(allCommunications: Comm[]) {
  const groupedComms = new Map<string, AggregatedCommunication>();
  // Tracks which communication ids an aggregate already contains, so merging
  // does not have to rebuild a Set from the full id list on every hit.
  const seenCommIds = new Map<string, Set<string>>();
  const modelStore = useModelStore.getState();
  const telemetryKeyMap = modelStore.telemetryKeyToEntityId;
  const openedParentCache = new Map<string, string>();

  const resolveOpenedParent = (entityId: string) => {
    const cached = openedParentCache.get(entityId);
    if (cached !== undefined) {
      return cached;
    }
    const resolved = findFirstEntityWithOpenedParent(entityId);
    openedParentCache.set(entityId, resolved);
    return resolved;
  };

  allCommunications.forEach((comm) => {
    const sourceEntityId = telemetryKeyMap.get(comm.sourceEntityKey);
    const targetEntityId = telemetryKeyMap.get(comm.targetEntityKey);
    if (!sourceEntityId || !targetEntityId) {
      console.error(
        'Could not find entity ID for telemetry key: ',
        !sourceEntityId ? comm.sourceEntityKey : comm.targetEntityKey
      );
      return;
    }
    if (!modelStore.getModel(sourceEntityId)) {
      console.error('Could not find model for ID', sourceEntityId);
      return;
    }
    if (!modelStore.getModel(targetEntityId)) {
      console.error('Could not find model for ID', targetEntityId);
      return;
    }

    const effSourceId = resolveOpenedParent(sourceEntityId);
    const effTargetId = resolveOpenedParent(targetEntityId);
    if (!effSourceId || !effTargetId) {
      console.error('Could not find source or target for communication.', effSourceId, effTargetId);
      return;
    }

    const key = effSourceId <= effTargetId ? `${effSourceId}-${effTargetId}` : `${effTargetId}-${effSourceId}`;

    if (groupedComms.has(key)) {
      const existing = groupedComms.get(key)!;
      // Aggregate metrics
      Object.entries(comm.metrics).forEach(([metricName, value]) => {
        existing.metrics[metricName] = (existing.metrics[metricName] || 0) + value;
      });
      const knownCommIds = seenCommIds.get(key)!;
      if (!knownCommIds.has(comm.id)) {
        knownCommIds.add(comm.id);
        existing.baseCommunications.push(comm);
      }
      existing.isBidirectional =
        existing.isBidirectional ||
        comm.isBidirectional ||
        (existing.sourceEntity.id === effTargetId && existing.targetEntity.id === effSourceId);
      existing.isRecursive = existing.isRecursive || effSourceId === effTargetId;
      existing.fromUnixNano = comm.fromUnixNano < existing.fromUnixNano ? comm.fromUnixNano : existing.fromUnixNano;
      existing.toUnixNano = comm.toUnixNano > existing.toUnixNano ? comm.toUnixNano : existing.toUnixNano;
    } else {
      const sourceEntity = modelStore.getModel(effSourceId);
      const targetEntity = modelStore.getModel(effTargetId);
      if (!isBuilding(sourceEntity) && !isDistrict(sourceEntity) && !isCity(sourceEntity)) {
        console.error('No source entity for communication found.');
        return;
      }
      if (!isBuilding(targetEntity) && !isDistrict(targetEntity) && !isCity(targetEntity)) {
        console.error('No target entity for communication found.');
        return;
      }

      const newComm = new AggregatedCommunication(
        comm.id,
        sourceEntity,
        targetEntity,
        comm.fromUnixNano,
        comm.toUnixNano,
        [comm]
      );
      newComm.metrics = { ...comm.metrics, normalizedRequestCount: 1 };
      newComm.isBidirectional = comm.isBidirectional;
      newComm.isRecursive = effSourceId === effTargetId;
      groupedComms.set(key, newComm);
      seenCommIds.set(key, new Set([comm.id]));
    }
  });

  const aggregatedComms = Array.from(groupedComms.values());

  // Re-normalize metrics
  computeCommunicationMetrics(aggregatedComms);

  return aggregatedComms;
}

export function calculateAggregatedCommunications(buildingCommunications?: Comm[]) {
  const comms = buildingCommunications ?? useModelStore.getState().getAllBuildingCommunications();

  if (comms.length === 0) {
    useModelStore.getState().setAggregatedCommunications([]);
    return;
  }

  const getModel = useModelStore.getState().getModel;
  const telemetryKeyToEntityId = useModelStore.getState().telemetryKeyToEntityId;

  const visibleComms = comms.filter((c) => {
    const sourceId = telemetryKeyToEntityId.get(c.sourceEntityKey);
    const targetId = telemetryKeyToEntityId.get(c.targetEntityKey);
    return sourceId && targetId && getModel(sourceId) && getModel(targetId);
  });

  const previous = useModelStore.getState().aggregatedCommunications;
  const aggregatedCommunications = computeAggregatedCommunication(visibleComms).map((communication) => {
    const before = previous[communication.id];
    return before && sameAggregate(before, communication) ? before : communication;
  });
  useModelStore.getState().setAggregatedCommunications(aggregatedCommunications);
}

/**
 * Whether two aggregates are the same communication. Closing a District,
 * or semantic zoom collapsing one, merges only the communication in it: the
 * rest keep their objects, so their lines are not built anew.
 */
function sameAggregate(a: AggregatedCommunication, b: AggregatedCommunication): boolean {
  if (
    a.sourceEntity !== b.sourceEntity ||
    a.targetEntity !== b.targetEntity ||
    a.isBidirectional !== b.isBidirectional ||
    a.isRecursive !== b.isRecursive ||
    a.fromUnixNano !== b.fromUnixNano ||
    a.toUnixNano !== b.toUnixNano ||
    a.baseCommunications.length !== b.baseCommunications.length
  ) {
    return false;
  }
  if (a.baseCommunications.some((comm, i) => comm !== b.baseCommunications[i])) return false;
  const metricNames = Object.keys(a.metrics);
  return (
    metricNames.length === Object.keys(b.metrics).length &&
    metricNames.every((name) => a.metrics[name] === b.metrics[name])
  );
}

function computeCommunicationMetrics(classCommunications: AggregatedCommunication[]) {
  // Spreading into Math.max overflows the call stack for large landscapes.
  let maxRequests = 0;
  for (const communication of classCommunications) {
    const requestCount = communication.metrics.requestCount || 0;
    if (requestCount > maxRequests) {
      maxRequests = requestCount;
    }
  }

  classCommunications.forEach((communication) => {
    const totalRequests = communication.metrics.requestCount || 0;
    if (maxRequests > 0) {
      communication.metrics.normalizedRequestCount = totalRequests / maxRequests;
    } else {
      communication.metrics.normalizedRequestCount = 1;
    }
  });
}
