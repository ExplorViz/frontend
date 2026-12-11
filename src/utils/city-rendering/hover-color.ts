import * as THREE from 'three';

/** How far a hovered color moves towards white, or towards black if it is light already. */
const LIGHTEN_AMOUNT = 0.2;
const DARKEN_AMOUNT = 0.15;
/** Perceived lightness (0 to 1) from which a color is darkened instead: lightening it would hardly show. */
const LIGHT_COLOR_THRESHOLD = 0.7;

const rgb = { r: 0, g: 0, b: 0 };

/**
 * The color of an entity while the mouse is over it: lighter, or darker for
 * colors that are light already, so that the change shows on every color.
 * Mixed in sRGB, where equal steps look about equally large.
 */
export function getHoverColor(color: THREE.Color): THREE.Color {
  color.getRGB(rgb, THREE.SRGBColorSpace);
  const lightness = 0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b;
  const target = lightness > LIGHT_COLOR_THRESHOLD ? 0 : 1;
  const amount = target === 0 ? DARKEN_AMOUNT : LIGHTEN_AMOUNT;
  return new THREE.Color().setRGB(
    rgb.r + (target - rgb.r) * amount,
    rgb.g + (target - rgb.g) * amount,
    rgb.b + (target - rgb.b) * amount,
    THREE.SRGBColorSpace
  );
}
