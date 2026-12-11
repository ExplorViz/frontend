import { getHoverColor } from 'explorviz-frontend/src/utils/city-rendering/hover-color';
import { Color } from 'three';
import { describe, expect, it } from 'vitest';

const hover = (hex: string) => `#${getHoverColor(new Color(hex)).getHexString()}`;

describe('hover color', () => {
  it('lightens dark and medium colors', () => {
    expect(hover('#336699')).toBe('#5c85ad');
    expect(hover('#000000')).toBe('#333333');
  });

  it('lightens a color whose channels are at their maximum already', () => {
    expect(hover('#ff0000')).toBe('#ff3333');
  });

  it('darkens colors that are light already, white included', () => {
    expect(hover('#ffffff')).toBe('#d9d9d9');
    expect(hover('#eeeeee')).toBe('#cacaca');
  });

  it('leaves the given color as it is', () => {
    const color = new Color('#336699');
    getHoverColor(color);
    expect(color.getHexString()).toBe('336699');
  });
});
