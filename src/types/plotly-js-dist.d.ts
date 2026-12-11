// plotly.js-dist is the prebuilt bundle of plotly.js and ships no types of its own.
declare module 'plotly.js-dist' {
  import * as Plotly from 'plotly.js';

  export * from 'plotly.js';

  /**
   * Attribute paths (like 'marker.color') mapped to new values. An array value holds one entry per
   * restyled trace, so setting an array attribute on a single trace wraps it: `{ x: [[1, 2, 3]] }`.
   * @types/plotly.js types the update as a single trace instead, which rejects this form.
   */
  type RestyleUpdate = Record<string, unknown>;

  const PlotlyBundle: Omit<typeof Plotly, 'restyle'> & {
    restyle(root: Plotly.Root, update: RestyleUpdate, traces?: number[] | number): Promise<Plotly.PlotlyHTMLElement>;
  };
  export default PlotlyBundle;
}
