import { QuestionIcon } from '@primer/octicons-react';
import { Dropdown, DropdownButton } from 'react-bootstrap';

import { formatShortcut, isMacPlatform, SHORTCUTS } from 'explorviz-frontend/src/components/canvas/input/shortcuts';
import { useOnboardingStore } from 'explorviz-frontend/src/stores/ui/onboarding';
import { usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';
import { useShortcutOverlayStore } from 'explorviz-frontend/src/stores/ui/shortcut-overlay-store';

/** The navbar's Help menu on the visualization page: restarts the tour, toggles "What's this?" mode
 * and lists the keyboard shortcuts. */
export default function HelpMenu() {
  // The panels are available exactly while the visualization is shown in the browser.
  const onVisualization = usePanelsStore((state) => state.available);
  const whatsThis = useOnboardingStore((state) => state.whatsThis);
  const startTour = useOnboardingStore((state) => state.startTour);
  const setWhatsThis = useOnboardingStore((state) => state.setWhatsThis);
  const showShortcuts = useShortcutOverlayStore((state) => state.setShow);

  if (!onVisualization) return null;

  return (
    <div className="btn-group" style={{ marginLeft: '0.25rem' }} data-tour="help-menu">
      <DropdownButton variant="white" title={<QuestionIcon size="small" aria-label="Help" />} align="end">
        <Dropdown.Item onClick={startTour}>Take the tour</Dropdown.Item>
        <Dropdown.Item onClick={() => setWhatsThis(!whatsThis)} active={whatsThis}>
          {whatsThis ? 'Turn off “What’s this?”' : 'What’s this?'}
        </Dropdown.Item>
        <Dropdown.Item onClick={() => showShortcuts(true)}>
          Keyboard shortcuts
          <kbd className="ms-2">{formatShortcut(SHORTCUTS.toggleShortcutOverlay, isMacPlatform())}</kbd>
        </Dropdown.Item>
      </DropdownButton>
    </div>
  );
}
