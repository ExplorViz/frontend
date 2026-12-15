import { Fragment, useMemo } from 'react';
import { Modal } from 'react-bootstrap';
import {
  formatShortcut,
  groupShortcuts,
  isMacPlatform,
  shortcutKeys,
  SHORTCUTS,
} from 'explorviz-frontend/src/components/canvas/input/shortcuts';
import { useShortcutOverlayStore } from 'explorviz-frontend/src/stores/ui/shortcut-overlay-store';

const titleId = 'shortcut-overlay-title';

const groupId = (group: string) => `shortcut-overlay-group-${group.toLowerCase().replace(/\W+/g, '-')}`;

/**
 * Lists the keyboard shortcuts from shortcuts.ts by group. Opens with `?` (see HotkeyHandler) or
 * the navbar's help button; Escape, the close button or a click beside it closes it.
 */
export default function ShortcutOverlay() {
  const show = useShortcutOverlayStore((state) => state.show);
  const setShow = useShortcutOverlayStore((state) => state.setShow);
  const isMac = useMemo(() => isMacPlatform(), []);
  const groups = useMemo(() => groupShortcuts(), []);

  return (
    <Modal
      show={show}
      onHide={() => setShow(false)}
      aria-labelledby={titleId}
      centered
      scrollable
      className="shortcut-overlay"
      backdropClassName="shortcut-overlay-backdrop"
    >
      <Modal.Header closeButton closeLabel="Close keyboard shortcuts">
        <Modal.Title id={titleId}>Keyboard shortcuts</Modal.Title>
      </Modal.Header>
      <Modal.Body className="shortcut-overlay-body">
        {groups.map(({ group, entries }) => (
          <section key={group} className="eviz-card" aria-labelledby={groupId(group)}>
            <div className="eviz-card-header">
              <h3 id={groupId(group)} className="eviz-card-title">
                {group}
              </h3>
            </div>
            <dl className="shortcut-overlay-list">
              {entries.map(({ id, shortcut }) => (
                <div key={id} className="eviz-row">
                  <dt className="shortcut-overlay-description">{shortcut.description}</dt>
                  <dd className="shortcut-overlay-keys">
                    {shortcutKeys(shortcut, isMac).map((key, index) => (
                      <Fragment key={key}>
                        {index > 0 && '+'}
                        <kbd>{key}</kbd>
                      </Fragment>
                    ))}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
        <p className="shortcut-overlay-hint">
          Press <kbd>{formatShortcut(SHORTCUTS.toggleShortcutOverlay, isMac)}</kbd> anywhere but in a text field to show
          or hide this list.
        </p>
      </Modal.Body>
    </Modal>
  );
}
