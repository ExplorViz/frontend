// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import CommitStatisticsWindow from 'explorviz-frontend/src/components/bottom-bar/evolution/commit-statistics-window';
import 'explorviz-frontend/tests/setup-dom';

vi.mock('explorviz-frontend/src/utils/evolution/evolution-requests', () => ({
  fetchRepositories: vi.fn(async () => []),
  fetchCommitTreeForRepoName: vi.fn(),
}));

vi.mock('plotly.js-dist', () => ({
  default: { react: vi.fn(), purge: vi.fn(), newPlot: vi.fn(), toImage: vi.fn(), Plots: { resize: vi.fn() } },
}));

// jsdom has no ResizeObserver, with which the window sizes its chart
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe() {}
    disconnect() {}
  }
);

it('closes the commit statistics on Escape after a click on them', async () => {
  const onClose = vi.fn();
  render(<CommitStatisticsWindow initialRepoName="" onClose={onClose} />);
  const window = await screen.findByRole('dialog', { name: 'Commit Statistics' });

  // Browsers focus the closest focusable ancestor of a clicked element
  expect(window).toHaveAttribute('tabindex', '-1');
  window.focus();
  fireEvent.keyDown(document.activeElement!, { key: 'Escape' });

  expect(onClose).toHaveBeenCalledOnce();
});
