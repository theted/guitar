import { useEffect } from "react";

/**
 * Keep the screen on while `active`: both hands are on the guitar, and a phone
 * dims after half a minute without a touch. The browser drops the lock when
 * the tab is hidden, so it's asked for again on the way back. Where it isn't
 * supported, or is refused (low battery), the screen just behaves as usual.
 */
export const useWakeLock = (active: boolean): void => {
  useEffect(() => {
    if (!active || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let released = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const granted = await navigator.wakeLock.request("screen");
        if (released) granted.release().catch(() => {});
        else lock = granted;
      } catch { /* refused */ }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      released = true;
      document.removeEventListener("visibilitychange", ask);
      lock?.release().catch(() => {});
    };
  }, [active]);
};
