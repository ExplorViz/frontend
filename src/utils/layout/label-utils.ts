// Approximate width of a character in em for the default label font
// (measured for Roboto, used by troika/drei <Text />).
const APPROXIMATE_EM_PER_CHARACTER = 0.6;

/** City foundation labels are only rendered above this label margin. */
export const MIN_CITY_LABEL_MARGIN = 1.5;

/** Font size (world units) of city foundation labels. */
export function getCityLabelFontSize(cityLabelMargin: number): number {
  return cityLabelMargin * 0.8;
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
 * its text fits onto the roof of its building: The text height is bounded by
 * the shorter edge and the text width by the line that crosses the roof in
 * reading direction. Long names on large buildings therefore no longer grow
 * into neighboring buildings.
 *
 * @param text Label text as it is displayed (i.e., after truncation)
 * @param width Extent of the building along the x-axis
 * @param depth Extent of the building along the z-axis
 * @param rotation Rotation of the label around the vertical axis in radians
 * @param scale User-defined multiplier, 1 fits the label onto the roof
 */
export function getBuildingLabelFontSize(
  text: string,
  width: number,
  depth: number,
  rotation: number,
  scale: number
): number {
  const maxHeight = Math.min(width, depth) * MAX_BUILDING_LABEL_HEIGHT_RATIO;

  // Length of the line through the roof's center in reading direction
  const availableWidth = Math.min(
    width / Math.max(Math.abs(Math.cos(rotation)), Number.EPSILON),
    depth / Math.max(Math.abs(Math.sin(rotation)), Number.EPSILON)
  );
  const widthPerFontSize = getTextWidth(text, 1);
  const maxFontSizeForWidth = widthPerFontSize > 0 ? availableWidth / widthPerFontSize : maxHeight;

  return scale * Math.min(maxHeight, maxFontSizeForWidth);
}
