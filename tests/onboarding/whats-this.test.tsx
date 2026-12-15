// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { WhatsThisLayer } from 'explorviz-frontend/src/components/onboarding/whats-this';
import 'explorviz-frontend/tests/setup-dom';

describe('WhatsThisLayer', () => {
  it('explains a part when it is pointed at', async () => {
    render(
      <button type="button" data-help="Opens the Search.">
        Search
      </button>
    );
    render(<WhatsThisLayer onClose={vi.fn()} />);

    expect(document.body).toHaveClass('whats-this-active');
    fireEvent.pointerOver(screen.getByRole('button', { name: 'Search' }));

    expect(await screen.findByRole('tooltip')).toHaveTextContent('Opens the Search.');
  });

  it('does nothing when an outlined part is clicked or focused', () => {
    const onAct = vi.fn();
    render(
      <button type="button" data-help="Opens the Search." onClick={onAct} onMouseDown={onAct}>
        Search
      </button>
    );
    render(<WhatsThisLayer onClose={vi.fn()} />);

    const button = screen.getByRole('button', { name: 'Search' });
    fireEvent.mouseDown(button);
    fireEvent.click(button);
    fireEvent.focusIn(button);

    expect(onAct).not.toHaveBeenCalled();
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('lets parts without a help text act as usual', () => {
    const onAct = vi.fn();
    render(
      <button type="button" onClick={onAct}>
        Plain
      </button>
    );
    render(<WhatsThisLayer onClose={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Plain' }));
    expect(onAct).toHaveBeenCalledTimes(1);
  });

  it('is turned off with Escape or Done', () => {
    const onClose = vi.fn();
    render(<WhatsThisLayer onClose={onClose} />);

    fireEvent.keyDown(document.body, { key: 'Escape' });
    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
