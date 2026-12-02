import { act, renderHook } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { usePoll } from "./usePoll";

afterEach(() => {
  vi.useRealTimers();
});

it("loads now and again on each interval", async () => {
  vi.useFakeTimers();
  const load = vi.fn().mockResolvedValueOnce("first").mockResolvedValue("next");
  const { result, unmount } = renderHook(() => usePoll(load, 1000));
  await act(() => vi.advanceTimersByTimeAsync(0));
  expect(result.current.data).toBe("first");
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(result.current.data).toBe("next");
  expect(load).toHaveBeenCalledTimes(2);
  unmount();
  await vi.advanceTimersByTimeAsync(5000);
  expect(load).toHaveBeenCalledTimes(2);
});

it("keeps the last data when a load fails", async () => {
  vi.useFakeTimers();
  const load = vi
    .fn()
    .mockResolvedValueOnce("first")
    .mockRejectedValue(new Error("offline"));
  const { result } = renderHook(() => usePoll(load, 1000));
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(result.current).toMatchObject({ data: "first", error: "offline" });
});

it("reports a failure that isn't an Error", async () => {
  const load = vi.fn().mockRejectedValue("down");
  const { result } = renderHook(() => usePoll(load, null));
  await act(() => Promise.resolve());
  expect(result.current.error).toBe("down");
});

it("reloads on request", async () => {
  const load = vi.fn().mockResolvedValue("data");
  const { result } = renderHook(() => usePoll(load, null));
  await act(() => Promise.resolve());
  act(() => {
    result.current.reload();
  });
  await act(() => Promise.resolve());
  expect(load).toHaveBeenCalledTimes(2);
});

it("drops a response that arrives after a newer one", async () => {
  vi.useFakeTimers();
  let answerFirst: ((value: string) => void) | undefined;
  const load = vi
    .fn()
    .mockReturnValueOnce(
      new Promise<string>((resolve) => {
        answerFirst = resolve;
      }),
    )
    .mockResolvedValue("newer");
  const { result } = renderHook(() => usePoll(load, 1000));
  await act(() => vi.advanceTimersByTimeAsync(1000));
  expect(result.current.data).toBe("newer");
  await act(async () => {
    answerFirst?.("older");
    await Promise.resolve();
  });
  expect(result.current.data).toBe("newer");
});
