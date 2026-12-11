/**
 * Whether a mouse button is held down during the given pointer event, as while
 * the camera is dragged. Nothing is hovered then: entities would light up one
 * after the other as they pass under the mouse.
 *
 * Entities take this on pointer over and on pointer move. The latter hovers
 * the entity under the mouse once the button is released, as no pointer over
 * follows for an entity that the mouse was over already.
 */
export function isPointerPressed(event: { nativeEvent?: { buttons?: number } }): boolean {
  return (event.nativeEvent?.buttons ?? 0) > 0;
}
