import { beforeEach, describe, expect, it } from 'vitest';
import { RightPanelComponent } from 'explorviz-frontend/src/components/visualization/page-setup/panels/right-panel/right-panel-component';
import { LeftPanelComponent } from 'explorviz-frontend/src/components/visualization/page-setup/panels/left-panel/left-panel-context';
import { shownComponent, usePanelsStore } from 'explorviz-frontend/src/stores/ui/panels-store';

const panels = () => usePanelsStore.getState();

describe('panels store', () => {
  beforeEach(() => {
    panels().reset();
  });

  it('opens a panel with the component of the clicked button', () => {
    panels().toggle('left', LeftPanelComponent.Search);

    expect(shownComponent(panels().left)).toBe(LeftPanelComponent.Search);
    expect(shownComponent(panels().right)).toBeNull();
  });

  it('closes the panel when the button of its shown component is clicked again', () => {
    panels().toggle('left', LeftPanelComponent.Search);
    panels().toggle('left', LeftPanelComponent.Search);

    expect(panels().left.open).toBe(false);
  });

  it('switches the component when another button of the same panel is clicked', () => {
    panels().toggle('right', RightPanelComponent.Snapshot);
    panels().toggle('right', RightPanelComponent.Collaboration);

    expect(shownComponent(panels().right)).toBe(RightPanelComponent.Collaboration);
  });

  it('keeps both panels open at once', () => {
    panels().open('left', LeftPanelComponent.Filter);
    panels().open('right', RightPanelComponent.EntityConfig);

    expect(shownComponent(panels().left)).toBe(LeftPanelComponent.Filter);
    expect(shownComponent(panels().right)).toBe(RightPanelComponent.EntityConfig);
  });

  it('reopens a panel with the component it showed last', () => {
    panels().open('left', LeftPanelComponent.TracePlayer);
    panels().setOpen('left', false);
    panels().setOpen('left', true);

    expect(shownComponent(panels().left)).toBe(LeftPanelComponent.TracePlayer);
  });

  it('closes a panel for a component only if the panel shows it', () => {
    panels().open('left', LeftPanelComponent.Filter);

    panels().close('left', LeftPanelComponent.Search);
    expect(panels().left.open).toBe(true);

    panels().close('left', LeftPanelComponent.Filter);
    expect(panels().left.open).toBe(false);
  });
});
