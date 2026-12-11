import type { Viewport } from 'explorviz-frontend/src/semantic-zoom/screen-size';

/*
 * Which labels a map would show: those readable at the current zoom, and of
 * those that would overlap on screen only the most important one. Pure, so it
 * can be tested without a scene; labels.ts feeds it every tick.
 */

export type LabelKind = 'city' | 'district' | 'building';

const KIND_RANK: Record<LabelKind, number> = { city: 0, district: 1, building: 2 };

/**
 * How much larger than a shown label a new label of the same kind and level
 * must be to take its place. Without it two similar labels whose sizes cross
 * while the camera moves would swap back and forth.
 */
export const SHOWN_LABEL_PREFERENCE = 2;

/** Free space kept around every label, in CSS pixels, so neighbours do not touch. */
export const LABEL_PADDING = 2;

/** Side of a cell of the overlap grid, in CSS pixels. */
const GRID_CELL_SIZE = 64;

/**
 * Whether a label with text `textPixels` tall is readable enough to be shown.
 * Once it was, it stays until it is smaller than `minPixels * (1 - hysteresis)`,
 * so a label at the threshold does not flicker while the camera moves.
 */
export function isReadable(textPixels: number, minPixels: number, hysteresis: number, wasReadable: boolean): boolean {
  const h = Math.min(Math.max(hysteresis, 0), 1);
  return textPixels >= (wasReadable ? minPixels * (1 - h) : minPixels);
}

export type PlacementCandidate = {
  id: string;
  kind: LabelKind;
  /** Depth in the District tree (0 for top-level Districts); ignored for other kinds. */
  level: number;
  /** Size on screen to rank labels of one kind and level by; larger first. */
  size: number;
  /** Hovered, highlighted or immersive: always shown, placed first. */
  pinned: boolean;
  /** Shown after the previous placement. */
  wasVisible: boolean;
  /**
   * Screen rectangle in CSS pixels; undefined if the label is (partly) behind
   * the camera. Such labels and those off screen are not placed and block nothing.
   */
  rect: { minX: number; minY: number; maxX: number; maxY: number } | undefined;
};

/** The order in which candidates claim their place on screen. */
export function compareCandidates(a: PlacementCandidate, b: PlacementCandidate): number {
  if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
  const kind = KIND_RANK[a.kind] - KIND_RANK[b.kind];
  if (kind !== 0) return kind;
  if (a.kind === 'district' && a.level !== b.level) return a.level - b.level;
  const sizeA = a.wasVisible ? a.size * SHOWN_LABEL_PREFERENCE : a.size;
  const sizeB = b.wasVisible ? b.size * SHOWN_LABEL_PREFERENCE : b.size;
  if (sizeA !== sizeB) return sizeB - sizeA;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * The ids of the candidates to show. Pinned candidates are always shown. The
 * others must be on screen and, if `declutter`, must not overlap a label placed
 * before them (in the order of `compareCandidates`). Overlaps are looked up in
 * a uniform grid over the viewport, so this takes about linear time.
 */
export function placeLabels(candidates: PlacementCandidate[], viewport: Viewport, declutter: boolean): Set<string> {
  const visible = new Set<string>();
  if (candidates.length === 0) return visible;
  candidates.sort(compareCandidates);

  const cols = Math.max(1, Math.ceil(viewport.width / GRID_CELL_SIZE));
  const rows = Math.max(1, Math.ceil(viewport.height / GRID_CELL_SIZE));
  const cells: number[][] = declutter ? Array.from({ length: cols * rows }, () => []) : [];
  // The placed rectangles, clipped to the viewport: parts off screen cannot overlap anything visible.
  const placed: number[] = [];

  for (const candidate of candidates) {
    const { rect } = candidate;
    const onScreen =
      rect !== undefined &&
      rect.maxX >= 0 &&
      rect.maxY >= 0 &&
      rect.minX <= viewport.width &&
      rect.minY <= viewport.height;
    if (!onScreen) {
      if (candidate.pinned) visible.add(candidate.id);
      continue;
    }
    if (!declutter) {
      visible.add(candidate.id);
      continue;
    }

    const minX = Math.max(rect.minX - LABEL_PADDING, 0);
    const minY = Math.max(rect.minY - LABEL_PADDING, 0);
    const maxX = Math.min(rect.maxX + LABEL_PADDING, viewport.width);
    const maxY = Math.min(rect.maxY + LABEL_PADDING, viewport.height);
    const col0 = Math.min(Math.floor(minX / GRID_CELL_SIZE), cols - 1);
    const col1 = Math.min(Math.floor(maxX / GRID_CELL_SIZE), cols - 1);
    const row0 = Math.min(Math.floor(minY / GRID_CELL_SIZE), rows - 1);
    const row1 = Math.min(Math.floor(maxY / GRID_CELL_SIZE), rows - 1);

    if (!candidate.pinned && overlapsPlaced(cells, placed, cols, col0, col1, row0, row1, minX, minY, maxX, maxY)) {
      continue;
    }

    const index = placed.length / 4;
    placed.push(minX, minY, maxX, maxY);
    for (let row = row0; row <= row1; row++) {
      for (let col = col0; col <= col1; col++) cells[row * cols + col].push(index);
    }
    visible.add(candidate.id);
  }
  return visible;
}

function overlapsPlaced(
  cells: number[][],
  placed: number[],
  cols: number,
  col0: number,
  col1: number,
  row0: number,
  row1: number,
  minX: number,
  minY: number,
  maxX: number,
  maxY: number
): boolean {
  for (let row = row0; row <= row1; row++) {
    for (let col = col0; col <= col1; col++) {
      for (const index of cells[row * cols + col]) {
        const o = index * 4;
        if (minX < placed[o + 2] && placed[o] < maxX && minY < placed[o + 3] && placed[o + 1] < maxY) return true;
      }
    }
  }
  return false;
}
