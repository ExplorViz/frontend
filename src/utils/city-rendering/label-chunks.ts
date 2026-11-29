// Labels are rendered in groups of this many. To insert a new sibling, React
// looks through all siblings after it for one that is already mounted, so
// mounting n labels under one parent ("open all") takes n² steps; with a group
// per chunk it takes at most LABEL_CHUNK_SIZE steps per label.
const LABEL_CHUNK_SIZE = 256;

export type LabelChunk = { key: string; ids: string[] };

/**
 * The visible ones of `allIds`, in chunks of LABEL_CHUNK_SIZE consecutive
 * `allIds`. An id stays in its chunk whatever else is visible, and every chunk
 * is listed, also an empty one, so its group stays mounted.
 */
export function chunkVisibleIds(allIds: readonly string[], visibleIds: Iterable<string>): LabelChunk[] {
  const visible = visibleIds instanceof Set ? (visibleIds as Set<string>) : new Set(visibleIds);
  const chunks: LabelChunk[] = [];
  for (let start = 0; start < allIds.length; start += LABEL_CHUNK_SIZE) {
    chunks.push({
      key: allIds[start],
      ids: visible.size === 0 ? [] : allIds.slice(start, start + LABEL_CHUNK_SIZE).filter((id) => visible.has(id)),
    });
  }
  return chunks;
}
