// @vitest-environment jsdom
import { act, fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import OnboardingTour, { TourDialog } from 'explorviz-frontend/src/components/onboarding/onboarding-tour';
import { useOnboardingStore } from 'explorviz-frontend/src/stores/ui/onboarding';
import { TOUR_SEEN_KEY, type TourStep } from 'explorviz-frontend/src/utils/onboarding/tour';
import 'explorviz-frontend/tests/setup-dom';

const steps: TourStep[] = [
  { id: 'welcome', target: null, title: 'Welcome', body: 'A short tour.' },
  { id: 'canvas', target: 'canvas', title: 'The Landscape', body: 'Cities of Districts and Buildings.' },
  { id: 'commits', target: 'commit-tree', title: 'Commit tree', body: 'Only with evolution data.' },
  { id: 'stars', target: 'stars', title: 'Stars', body: 'Starred Timestamps and Commits.' },
];

/** Puts the targets on the page; jsdom lays nothing out, so they get a size here. */
function renderTargets(...targets: string[]) {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const shown = this.dataset.tour !== undefined;
    return DOMRect.fromRect(shown ? { x: 10, y: 10, width: 100, height: 40 } : { x: 0, y: 0, width: 0, height: 0 });
  });
  render(
    <>
      {targets.map((target) => (
        <div key={target} data-tour={target} />
      ))}
    </>
  );
}

describe('TourDialog', () => {
  it('moves the focus into the dialog and steps forward and back, skipping missing targets', () => {
    renderTargets('canvas', 'stars');
    render(<TourDialog steps={steps} onEnd={vi.fn()} />);

    const dialog = screen.getByRole('dialog', { name: 'Welcome' });
    expect(dialog).toHaveFocus();
    expect(screen.getByText('1 of 3')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Back' })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('dialog', { name: 'The Landscape' })).toBeInTheDocument();
    expect(screen.getByText('2 of 3')).toBeInTheDocument();

    // The commit tree isn't shown, so its step is skipped.
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(screen.getByRole('dialog', { name: 'Stars' })).toBeInTheDocument();
    expect(screen.getByText('3 of 3')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Done' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('dialog', { name: 'The Landscape' })).toBeInTheDocument();
  });

  it('is keyboard operable with the arrow keys', () => {
    renderTargets('canvas', 'stars');
    render(<TourDialog steps={steps} onEnd={vi.fn()} />);

    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowRight' });
    expect(screen.getByRole('dialog', { name: 'The Landscape' })).toBeInTheDocument();
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'ArrowLeft' });
    expect(screen.getByRole('dialog', { name: 'Welcome' })).toBeInTheDocument();
  });

  it('ends on Done after the last step', () => {
    renderTargets();
    const onEnd = vi.fn();
    render(<TourDialog steps={steps} onEnd={onEnd} />);

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it('ends on Skip and on Escape', () => {
    renderTargets('canvas');
    const onEnd = vi.fn();
    render(<TourDialog steps={steps} onEnd={onEnd} />);

    fireEvent.click(screen.getByRole('button', { name: 'Skip tour' }));
    fireEvent.keyDown(document.body, { key: 'Escape' });
    expect(onEnd).toHaveBeenCalledTimes(2);
  });
});

describe('OnboardingTour', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useOnboardingStore.setState({ tourOpen: false, whatsThis: false });
  });

  it('is shown once started and remembers that it was seen when skipped', () => {
    renderTargets();
    render(<OnboardingTour />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    act(() => useOnboardingStore.getState().startTour());
    expect(screen.getByRole('dialog', { name: 'Welcome to ExplorViz' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Skip tour' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(window.localStorage.getItem(TOUR_SEEN_KEY)).toBe('true');
  });
});
