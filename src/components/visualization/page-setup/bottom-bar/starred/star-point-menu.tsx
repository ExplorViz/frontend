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

interface StarPointMenuProps {
  target: StarPointMenuTarget;
  onStar(note: string): void;
  onUnstar(): void;
  onSaveNote(note: string): void;
  onClose(): void;
}

const VIEWPORT_MARGIN_PX = 8;

/** Context menu for starring a commit or Timestamp in a chart and editing the star's note. */
export default function StarPointMenu({ target, onStar, onUnstar, onSaveNote, onClose }: StarPointMenuProps) {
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
        onClose();
      }
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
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
