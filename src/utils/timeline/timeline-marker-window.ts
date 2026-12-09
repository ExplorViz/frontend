/**
 * The runtime timeline draws every Timestamp as part of a line, but only some of them as markers:
 * a marker is one SVG element each, so drawing all of them takes seconds for a Landscape with many Timestamps.
 */

/** With more points than this in view, markers overlap and only the emphasized ones are drawn. */
const MAX_MARKERS_IN_VIEW = 300;

/**
 * Indices of the points of one trace that are drawn as markers, given their positions on the time axis.
 * Emphasized points (e.g. selected or starred Timestamps) always are. The others are only when they are in view
 * or within one width of the view to either side, so that markers are there while the view is dragged,
 * and only as long as there are few enough in view to tell them apart.
 */
export function getMarkerPointIndices(
  positions: number[],
  isEmphasized: boolean[],
  visibleRange: [number, number],
  maxMarkersInView: number = MAX_MARKERS_IN_VIEW
): number[] {
  const [from, to] = visibleRange[0] <= visibleRange[1] ? visibleRange : [visibleRange[1], visibleRange[0]];

  let pointsInView = 0;
  for (const position of positions) {
    if (position >= from && position <= to) {
      pointsInView++;
    }
  }
  const drawsAllNearView = pointsInView <= maxMarkersInView;

  const width = to - from;
  const nearFrom = from - width;
  const nearTo = to + width;

  const markerPointIndices: number[] = [];
  positions.forEach((position, pointIndex) => {
    const isNearView = position >= nearFrom && position <= nearTo;
    if (isEmphasized[pointIndex] || (drawsAllNearView && isNearView)) {
      markerPointIndices.push(pointIndex);
    }
  });
  return markerPointIndices;
}
