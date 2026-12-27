import { act, renderHook } from "@testing-library/react";
import { useWakeLock } from "./useWakeLock";

describe("useWakeLock", () => {
  const release = vi.fn(async () => {});
  const request = vi.fn(async () => ({ release }));
  beforeEach(() => {
    vi.clearAllMocks();
    Object.defineProperty(navigator, "wakeLock", { value: { request }, configurable: true });
  });
  afterEach(() => { Reflect.deleteProperty(navigator, "wakeLock"); });

  it("holds the screen on only while active", async () => {
    const { rerender, unmount } = renderHook(({ active }) => useWakeLock(active), { initialProps: { active: false } });
    expect(request).not.toHaveBeenCalled();
    await act(async () => { rerender({ active: true }); });
    expect(request).toHaveBeenCalledTimes(1);
    rerender({ active: false });
    expect(release).toHaveBeenCalledTimes(1);
    unmount();
  });

  it("asks again when the tab is back in view, as the browser lets go of it", async () => {
    const { unmount } = renderHook(() => useWakeLock(true));
    await act(async () => { document.dispatchEvent(new Event("visibilitychange")); });
    expect(request).toHaveBeenCalledTimes(2);
    unmount();
  });

  it("lets go of a lock granted after it stopped being wanted", async () => {
    let grant: (lock: { release: typeof release }) => void = () => {};
    request.mockImplementationOnce(() => new Promise((resolve) => { grant = resolve; }));
    const { unmount } = renderHook(() => useWakeLock(true));
    unmount();
    await act(async () => { grant({ release }); });
    expect(release).toHaveBeenCalledTimes(1);
  });

  it("does nothing where it isn't supported or is refused", async () => {
    request.mockRejectedValueOnce(new Error("low battery"));
    await act(async () => { renderHook(() => useWakeLock(true)); });
    Reflect.deleteProperty(navigator, "wakeLock");
    expect(() => renderHook(() => useWakeLock(true))).not.toThrow();
  });
});
