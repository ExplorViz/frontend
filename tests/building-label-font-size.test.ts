import { describe, expect, it } from 'vitest';
import { getBuildingLabelFontSize, getTextWidth } from '../src/utils/layout/label-utils';

describe('getBuildingLabelFontSize', () => {
  it('keeps long labels within the roof of their building', () => {
    const text = 'AVeryLongClassName...';
    for (const [width, depth] of [
      [10, 10],
      [200, 200],
      [300, 20],
    ]) {
      const fontSize = getBuildingLabelFontSize(text, width, depth, 0, 1);
      expect(getTextWidth(text, fontSize)).toBeLessThanOrEqual(width + 1e-9);
    }
  });

  it('bounds short labels by the shorter building edge', () => {
    expect(getBuildingLabelFontSize('A', 100, 10, 0, 1)).toBe(5);
  });

  it('uses the available length in reading direction for rotated labels', () => {
    const text = 'AVeryLongClassName...';
    const alongWidth = getBuildingLabelFontSize(text, 300, 20, 0, 1);
    const alongDepth = getBuildingLabelFontSize(text, 300, 20, Math.PI / 2, 1);
    expect(alongDepth).toBeLessThan(alongWidth);
    expect(getTextWidth(text, alongDepth)).toBeCloseTo(20);
  });

  it('applies the user-defined scale', () => {
    const text = 'SomeClass';
    expect(getBuildingLabelFontSize(text, 10, 10, 0.5, 2)).toBeCloseTo(
      2 * getBuildingLabelFontSize(text, 10, 10, 0.5, 1)
    );
  });
});
