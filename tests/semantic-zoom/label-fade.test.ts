// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useLabelFade } from 'explorviz-frontend/src/semantic-zoom/label-fade';
import 'explorviz-frontend/tests/setup-dom';

function renderFade(shown: boolean, duration: number) {
  const text = { fillOpacity: -1, outlineOpacity: -1 };
  const hook = renderHook(({ shown, duration }) => useLabelFade(shown, duration), {
    initialProps: { shown, duration },
  });
  act(() => hook.result.current.textRef(text));
  return { ...hook, text };
}

describe('label fades', () => {
  it('fades a label in from transparent', async () => {
    const { result, text } = renderFade(true, 0.05);
    expect(result.current.rendered).toBe(true);
    expect(text.fillOpacity).toBeLessThan(1);
    await waitFor(() => expect(text.fillOpacity).toBe(1));
    expect(text.outlineOpacity).toBe(1);
  });

  it('keeps a hidden label drawn until it faded out', async () => {
    const { result, rerender, text } = renderFade(true, 0.05);
    await waitFor(() => expect(text.fillOpacity).toBe(1));

    rerender({ shown: false, duration: 0.05 });
    expect(result.current.rendered).toBe(true);

    await waitFor(() => expect(result.current.rendered).toBe(false));
    expect(text.fillOpacity).toBe(0);
  });

  it('shows and hides at once without a duration', () => {
    const { result, rerender, text } = renderFade(true, 0);
    expect(result.current.rendered).toBe(true);
    expect(text.fillOpacity).toBe(1);

    rerender({ shown: false, duration: 0 });
    expect(result.current.rendered).toBe(false);
  });

  it('draws nothing for a label that was never shown', () => {
    expect(renderFade(false, 0.2).result.current.rendered).toBe(false);
  });
});
