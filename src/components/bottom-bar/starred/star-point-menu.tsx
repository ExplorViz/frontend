import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import Button from 'react-bootstrap/Button';
import { createPortal } from 'react-dom';
import * as THREE from 'three';

export type StarPointMenuTarget = {
  /** Where the menu opens, in viewport coordinates. */
  x: number;
  y: number;
  /** Names the point, e.g. "Commit 1a2b3c4". */
  title: string;
  isStarred: boolean;
  note: string;
};

/** A further entry shown above the star entries, e.g. to open a commit on its remote host. */
export type StarPointMenuAction = {
  id: string;
  label: string;
  onSelect(): void;
  disabled?: boolean;
  /** Explains the entry, or why it is disabled. */
  tooltip?: string;
};

interface StarPointMenuProps {
  target: StarPointMenuTarget;
  actions?: StarPointMenuAction[];
  onStar(note: string): void;
  onUnstar(): void;
  onSaveNote(note: string): void;
  onClose(): void;
}

const VIEWPORT_MARGIN_PX = 8;

/**
 * Context menu for starring a commit or Timestamp in a chart and editing the star's note, below
 * further actions on the point if given.
 */
export default function StarPointMenu({
  target,
  actions = [],
  onStar,
  onUnstar,
  onSaveNote,
  onClose,
}: StarPointMenuProps) {
  const [editingNote, setEditingNote] = useState(false);
  const [draftNote, setDraftNote] = useState(target.note);
  const [position, setPosition] = useState({ left: target.x, top: target.y });
  const menuRef = useRef<HTMLDivElement>(null);

  // Keep the menu inside the viewport; the charts sit at the bottom of the screen.
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!menu) {
      return;
    }
    const { width, height } = menu.getBoundingClientRect();
    const left = THREE.MathUtils.clamp(target.x, VIEWPORT_MARGIN_PX, window.innerWidth - width - VIEWPORT_MARGIN_PX);
    const top = target.y + height > window.innerHeight - VIEWPORT_MARGIN_PX ? target.y - height : target.y;
    setPosition({ left, top: Math.max(VIEWPORT_MARGIN_PX, top) });
  }, [target.x, target.y, editingNote]);

  useEffect(() => {
    const handlePointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        // Only close the menu, not also the bottom bar behind it (see closeOnEscape)
        event.preventDefault();
        onClose();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    // Captured, so it runs before React's handlers and they see the key as handled
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [onClose]);

  const saveNote = () => {
    if (target.isStarred) {
      onSaveNote(draftNote);
    } else {
      onStar(draftNote);
    }
    onClose();
  };

  return createPortal(
    <div
      ref={menuRef}
      className="star-point-menu"
      style={{ left: position.left, top: position.top }}
      role="menu"
      aria-label={`Star ${target.title}`}
      onContextMenu={(event) => event.preventDefault()}
    >
      <div className="star-point-menu-title">{target.title}</div>
      {editingNote ? (
        <div className="star-point-menu-note-editor">
          <textarea
            className="form-control form-control-sm"
            rows={3}
            value={draftNote}
            placeholder="Why is this interesting?"
            aria-label="Note"
            autoFocus
            onChange={(event) => setDraftNote(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
                event.preventDefault();
                saveNote();
              }
            }}
          />
          <div className="star-point-menu-note-actions">
            <Button size="sm" variant="outline-secondary" onClick={onClose}>
              Cancel
            </Button>
            <Button size="sm" variant="primary" onClick={saveNote} title="Save (Ctrl+Enter)">
              {target.isStarred ? 'Save note' : 'Star'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="star-point-menu-items">
          {actions.map((action) => (
            <button
              key={action.id}
              type="button"
              role="menuitem"
              className="star-point-menu-item"
              disabled={action.disabled}
              title={action.tooltip}
              onClick={() => {
                action.onSelect();
                onClose();
              }}
            >
              {action.label}
            </button>
          ))}
          {actions.length > 0 && <div className="star-point-menu-separator" role="separator" />}
          {target.isStarred ? (
            <>
              <button
                type="button"
                role="menuitem"
                className="star-point-menu-item"
                onClick={() => setEditingNote(true)}
              >
                {target.note ? 'Edit note…' : 'Add note…'}
              </button>
              <button
                type="button"
                role="menuitem"
                className="star-point-menu-item"
                onClick={() => {
                  onUnstar();
                  onClose();
                }}
              >
                <span aria-hidden="true">☆</span> Unstar
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                role="menuitem"
                className="star-point-menu-item"
                onClick={() => {
                  onStar('');
                  onClose();
                }}
              >
                <span aria-hidden="true">★</span> Star
              </button>
              <button
                type="button"
                role="menuitem"
                className="star-point-menu-item"
                onClick={() => setEditingNote(true)}
              >
                Star with note…
              </button>
            </>
          )}
          {target.isStarred && target.note && <div className="star-point-menu-note">{target.note}</div>}
        </div>
      )}
    </div>,
    document.body
  );
}
