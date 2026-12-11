// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import useRequest from 'explorviz-frontend/src/hooks/fetch/useRequest';
import 'explorviz-frontend/tests/setup-dom';

afterEach(() => vi.useRealTimers());

it('answers with what was requested', async () => {
  const { result } = renderHook(() => useRequest(request));
  expect(result.current).toMatchObject({ data: null, isLoading: true, hasFailed: false });

  await waitFor(() => expect(result.current).toMatchObject({ data: ['a'], isLoading: false, hasFailed: false }));
});
const request = async () => ['a'];

it('requests again on reload, and keeps the previous answer meanwhile', async () => {
  const send = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2);
  const { result } = renderHook(() => useRequest(send));
  await waitFor(() => expect(result.current.data).toBe(1));

  act(() => result.current.reload());
  expect(result.current).toMatchObject({ data: 1, isLoading: true });

  await waitFor(() => expect(result.current).toMatchObject({ data: 2, isLoading: false }));
});

it('reports a failed request', async () => {
  const send = vi.fn().mockRejectedValue(new Error('offline'));
  const { result } = renderHook(() => useRequest(send));

  await waitFor(() => expect(result.current).toMatchObject({ data: null, isLoading: false, hasFailed: true }));
  expect(send).toHaveBeenCalledTimes(1);
});

it('repeats a failed request until it succeeds, if asked to', async () => {
  vi.useFakeTimers();
  const send = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('up');
  const { result } = renderHook(() => useRequest(send, { retryAfterMs: 3000 }));

  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(result.current).toMatchObject({ data: null, isLoading: true, hasFailed: true });

  await act(() => vi.advanceTimersByTimeAsync(3000));
  expect(result.current).toMatchObject({ data: 'up', isLoading: false, hasFailed: false });
});

it('discards the answer to a request that a newer one replaced', async () => {
  let answerFirst!: (value: string) => void;
  const send = vi
    .fn()
    .mockImplementationOnce(() => new Promise<string>((resolve) => (answerFirst = resolve)))
    .mockResolvedValueOnce('second');
  const { result } = renderHook(() => useRequest(send));

  act(() => result.current.reload());
  await waitFor(() => expect(result.current.data).toBe('second'));
  await act(async () => answerFirst('first'));

  expect(result.current.data).toBe('second');
});
