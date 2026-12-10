import { describe, expect, it } from 'vitest';
import { getBuildingLabelFontSize, getTextWidth } from 'explorviz-frontend/src/utils/layout/label-utils';

/** Extents of the rotated text box along the x- and z-axis. */
function getLabelExtents(text: string, fontSize: number, rotation: number) {
  const textWidth = getTextWidth(text, fontSize);
  const cos = Math.abs(Math.cos(rotation));
  const sin = Math.abs(Math.sin(rotation));
  return { x: textWidth * cos + fontSize * sin, z: textWidth * sin + fontSize * cos };
}

describe('getBuildingLabelFontSize', () => {
  const text = 'AVeryLongClassName...';

  it('keeps long labels within the cell of their building', () => {
    for (const [width, depth, margin, rotation] of [
      [10, 10, 20, 0.5],
      [10, 10, 0, 0],
      [200, 200, 20, 0.5],
      [300, 20, 5, Math.PI / 2],
      [20, 300, 5, 2.5],
    ]) {
      const fontSize = getBuildingLabelFontSize(text, width, depth, margin, rotation, 1);
      const extents = getLabelExtents(text, fontSize, rotation);
      expect(extents.x).toBeLessThanOrEqual(width + margin + 1e-9);
      expect(extents.z).toBeLessThanOrEqual(depth + margin + 1e-9);
    }
  });

  it('uses the margin between buildings for labels of small buildings', () => {
    const withoutMargin = getBuildingLabelFontSize(text, 10, 10, 0, 0.5, 1);
    const withMargin = getBuildingLabelFontSize(text, 10, 10, 20, 0.5, 1);
    expect(withMargin).toBeCloseTo(3 * withoutMargin);
  });

  it('bounds short labels by the shorter building edge', () => {
    expect(getBuildingLabelFontSize('A', 100, 10, 20, 0, 1)).toBe(5);
  });

  it('uses the available length in reading direction for rotated labels', () => {
    const alongWidth = getBuildingLabelFontSize(text, 300, 20, 0, 0, 1);
    const alongDepth = getBuildingLabelFontSize(text, 300, 20, 0, Math.PI / 2, 1);
    expect(alongDepth).toBeLessThan(alongWidth);
    expect(getTextWidth(text, alongDepth)).toBeCloseTo(20);
  });

  it('applies the user-defined scale', () => {
    expect(getBuildingLabelFontSize(text, 10, 10, 20, 0.5, 2)).toBeCloseTo(
      2 * getBuildingLabelFontSize(text, 10, 10, 20, 0.5, 1)
    );
  });
});
