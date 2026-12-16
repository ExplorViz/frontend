import AggregatedCommunication from 'explorviz-frontend/src/schemes/dynamic/aggregated-communication';

/** A communication as a call runs along it. */
export interface DirectedCommunication {
  communication: AggregatedCommunication;

  /** Whether the call runs from the communication's target to its source, against its route. */
  reverse: boolean;
}

/**
 * The communication along which the caller calls the callee, both given as shown entities
 * (see `findFirstEntityWithOpenedParent`). A communication from the caller to the callee is
 * preferred over one the other way round.
 */
export function findDirectedCommunication(
  callerShownId: string,
  calleeShownId: string,
  communications: Iterable<AggregatedCommunication>
): DirectedCommunication | undefined {
  if (callerShownId === calleeShownId) return undefined;

  let reversed: AggregatedCommunication | undefined;
  for (const communication of communications) {
    const { sourceEntity, targetEntity } = communication;
    if (sourceEntity.id === callerShownId && targetEntity.id === calleeShownId) {
      return { communication, reverse: false };
    }
    if (!reversed && sourceEntity.id === calleeShownId && targetEntity.id === callerShownId) {
      reversed = communication;
    }
  }
  return reversed && { communication: reversed, reverse: true };
}
