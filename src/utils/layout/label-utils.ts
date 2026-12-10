// Approximate width of a character in em for the default label font
// (measured for Roboto, used by troika/drei <Text />).
const APPROXIMATE_EM_PER_CHARACTER = 0.6;

/** City foundation labels are only rendered above this label margin. */
export const MIN_CITY_LABEL_MARGIN = 1.5;

/** Font size (world units) of city foundation labels. */
export function getCityLabelFontSize(cityLabelMargin: number): number {
  return cityLabelMargin * 0.8;
}

/** Font size (world units) of the label of a minimized city, which is shown whatever the label margin. */
export function getMinimizedCityLabelFontSize(cityLabelMargin: number): number {
  return getCityLabelFontSize(Math.max(cityLabelMargin, MIN_CITY_LABEL_MARGIN));
}

/** Font size (world units) of labels of opened districts. */
export function getOpenDistrictLabelFontSize(districtLabelMargin: number): number {
  return districtLabelMargin * 0.5;
}

/**
 * Returns the width that a single line label needs in world units.
 */
export function getTextWidth(text: string, fontSize: number): number {
  return text.length * APPROXIMATE_EM_PER_CHARACTER * fontSize;
}

/**
 * Shortens a label such that it fits into the given width. A suffix (e.g., an
 * annotation icon) is always preserved.
 */
export function truncateLabelToWidth(name: string, suffix: string, fontSize: number, maxWidth: number): string {
  // No truncation needed if the label fits into the given width
  if (getTextWidth(name + suffix, fontSize) <= maxWidth) {
    return name + suffix;
  }

  const ellipsis = '...';
  const maxCharacters = Math.floor(maxWidth / (APPROXIMATE_EM_PER_CHARACTER * fontSize));
  // Keep at least 3 characters to avoid truncating the label too much
  const keptCharacters = Math.max(3, maxCharacters - ellipsis.length - suffix.length);

  // Add ellipsis and always preserve the suffix for truncated label
  return name.substring(0, keptCharacters) + ellipsis + suffix;
}

/** Share of the shorter building edge that the text height may occupy at most. */
const MAX_BUILDING_LABEL_HEIGHT_RATIO = 0.5;

/**
 * Font size (world units) of a building label. The label is sized such that
 * its (rotated) text box fits into the cell of its building, i.e., the roof
 * plus half of the building margin on each side. As neighboring labels stay
 * within their own cells, labels use the free space between buildings without
 * overlapping each other. The text height is additionally bounded by the
 * shorter building edge.
 *
 * @param text Label text as it is displayed (i.e., after truncation)
 * @param width Extent of the building along the x-axis
 * @param depth Extent of the building along the z-axis
 * @param margin Minimum distance between neighboring buildings
 * @param rotation Rotation of the label around the vertical axis in radians
 * @param scale User-defined multiplier, 1 fits the label into the cell
 */
export function getBuildingLabelFontSize(
  text: string,
  width: number,
  depth: number,
  margin: number,
  rotation: number,
  scale: number
): number {
  const maxHeight = Math.min(width, depth) * MAX_BUILDING_LABEL_HEIGHT_RATIO;

  // Extent of the rotated text box (text width x font size) per font size
  const widthPerFontSize = getTextWidth(text, 1);
  const cos = Math.abs(Math.cos(rotation));
  const sin = Math.abs(Math.sin(rotation));
  const extentXPerFontSize = widthPerFontSize * cos + sin;
  const extentZPerFontSize = widthPerFontSize * sin + cos;

  const maxFontSizeForCell = Math.min((width + margin) / extentXPerFontSize, (depth + margin) / extentZPerFontSize);

  return scale * Math.min(maxHeight, maxFontSizeForCell);
}

/** Rotation of a district label for the given placement. */
export function getLabelRotation(districtLabelPlacement: string): [number, number, number] {
  switch (districtLabelPlacement) {
    case 'top':
      return [-1.5 * Math.PI, -Math.PI, 0];
    case 'bottom':
      return [1.5 * Math.PI, 0, 0];
    case 'left':
      return [1.5 * Math.PI, 0, -Math.PI / 2];
    case 'right':
      return [1.5 * Math.PI, 0, Math.PI / 2];
    default:
      return [1.5 * Math.PI, 0, 0];
  }
}
