/** Whether a Plotly click came from the secondary mouse button (or Ctrl+click on macOS). */
export function isSecondaryClick(event: MouseEvent | undefined | null): boolean {
  if (!event) {
    return false;
  }
  return event.button === 2 || event.buttons === 2 || event.ctrlKey;
}
