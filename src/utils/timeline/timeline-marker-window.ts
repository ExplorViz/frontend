/**
 * The runtime timeline draws every Timestamp as part of a line, but only some of them as markers:
 * a marker is one SVG element each, so drawing all of them takes seconds for a Landscape with many Timestamps.
 */

/** With more points than this in view, markers overlap and only the emphasized ones are drawn. */
export const MAX_MARKERS_IN_VIEW = 300;

/**
 * Position of every point on a Plotly category axis that several traces share:
 * categories are numbered in the order in which their labels first appear.
 * A point without a label (a gap) has no position, given as -1.
 */
export function getCategoryIndices(tracesX: (string | null)[][]): number[][] {
  const categoryToIndex = new Map<string, number>();
  return tracesX.map((x) =>
    x.map((label) => {
      if (label === null) {
        return -1;
      }
      let index = categoryToIndex.get(label);
      if (index === undefined) {
        index = categoryToIndex.size;
        categoryToIndex.set(label, index);
      }
      return index;
    })
  );
}

/**
 * Indices of the points of one trace that are drawn as markers.
 * Emphasized points (e.g. selected or starred Timestamps) always are. The others are only when they are in view
 * or within one width of the view to either side, so that markers are there while the view is dragged,
 * and only as long as there are few enough in view to tell them apart.
 */
export function getMarkerPointIndices(
  categoryIndices: number[],
  isEmphasized: boolean[],
  visibleRange: [number, number],
  maxMarkersInView: number = MAX_MARKERS_IN_VIEW
): number[] {
  const [from, to] = visibleRange[0] <= visibleRange[1] ? visibleRange : [visibleRange[1], visibleRange[0]];

  let pointsInView = 0;
  for (const categoryIndex of categoryIndices) {
    if (categoryIndex >= from && categoryIndex <= to) {
      pointsInView++;
    }
  }
  const drawsAllNearView = pointsInView <= maxMarkersInView;

  const width = to - from;
  const nearFrom = from - width;
  const nearTo = to + width;

  const markerPointIndices: number[] = [];
  categoryIndices.forEach((categoryIndex, pointIndex) => {
    const isNearView = categoryIndex !== -1 && categoryIndex >= nearFrom && categoryIndex <= nearTo;
    if (isEmphasized[pointIndex] || (drawsAllNearView && isNearView)) {
      markerPointIndices.push(pointIndex);
    }
  });
  return markerPointIndices;
}

/**
 * Indices of the points of one trace that lie in a part of the category axis (both ends included),
 * e.g. the part that was dragged over to select a time range.
 */
export function getPointIndicesInRange(categoryIndices: number[], from: number, to: number): number[] {
  const pointIndices: number[] = [];
  categoryIndices.forEach((categoryIndex, pointIndex) => {
    if (categoryIndex !== -1 && categoryIndex >= from && categoryIndex <= to) {
      pointIndices.push(pointIndex);
    }
  });
  return pointIndices;
}
