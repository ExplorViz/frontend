interface ColorSwatchProps {
  color: string;
}

/** Small square indicator for a color value */
export default function ColorSwatch({ color }: ColorSwatchProps) {
  return <span className="filter-color-swatch" style={{ backgroundColor: color }} aria-hidden />;
}
