import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { NEARBY_STOPS } from "../config/stops";
import { haptic } from "../lib/haptics";
import { minutesUntil } from "../lib/time";
import { favouriteKey } from "./useFavourites";
import { useBusArrivals } from "./useBusArrivals";
import { useNow } from "./useNow";

/** Alert this many minutes before you'd have to walk out the door. */
const LEAD_BUFFER_MINS = 2;
const TOAST_MS = 90_000;

/** Minutes-away threshold for a stop: the walk there plus a little notice. */
export function alertLeadMins(walkMins: number): number {
  return walkMins + LEAD_BUFFER_MINS;
}

export interface ArrivalAlerts {
  isArmed: (stopCode: string, serviceNo: string) => boolean;
  toggle: (stopCode: string, serviceNo: string) => void;
  disarm: (stopCode: string, serviceNo: string) => void;
  /** Message for the alert that just fired, until dismissed. */
  fired: string | null;
  dismiss: () => void;
}

export const AlertsContext = createContext<ArrivalAlerts | null>(null);

export function useAlerts(): ArrivalAlerts | null {
  return useContext(AlertsContext);
}

type AudioCtor = typeof AudioContext;

function beep(ctx: AudioContext | null) {
  if (!ctx) return;
  try {
    const t0 = ctx.currentTime;
    for (const [offset, freq] of [
      [0, 880],
      [0.25, 880],
      [0.5, 1175],
    ]) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.25, t0 + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + offset + 0.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t0 + offset);
      osc.stop(t0 + offset + 0.2);
    }
  } catch {
    // audio blocked — vibration and the on-screen banner still fire
  }
}

async function systemNotify(text: string) {
  try {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification("Tengah Helper", { body: text, tag: "bus-alert" });
    else new Notification("Tengah Helper", { body: text, tag: "bus-alert" });
  } catch {
    // notifications unsupported here — the in-app alert is enough
  }
}

/**
 * One-shot "time to leave" alerts for buses at the nearby stops. They only
 * run while the app is open, so an armed alert also holds a screen wake lock
 * to keep the phone (and the polling) awake until it fires.
 */
export function useArrivalAlerts(): ArrivalAlerts {
  const [armed, setArmed] = useState<string[]>([]);
  const [fired, setFired] = useState<string | null>(null);
  const audioRef = useRef<AudioContext | null>(null);

  const stopCodes = useMemo(() => [...new Set(armed.map((k) => k.split(":")[0]))], [armed]);
  const { data } = useBusArrivals(stopCodes);
  const now = useNow();

  const disarm = useCallback((stopCode: string, serviceNo: string) => {
    const key = favouriteKey(stopCode, serviceNo);
    setArmed((prev) => prev.filter((k) => k !== key));
  }, []);

  const toggle = useCallback((stopCode: string, serviceNo: string) => {
    haptic();
    const key = favouriteKey(stopCode, serviceNo);
    setArmed((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
    // Unlock sound and ask for notifications while we have a user gesture.
    try {
      const Ctor: AudioCtor | undefined =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: AudioCtor }).webkitAudioContext;
      audioRef.current ??= Ctor ? new Ctor() : null;
      void audioRef.current?.resume();
    } catch {
      // no Web Audio — carry on silently
    }
    try {
      if ("Notification" in window && Notification.permission === "default") {
        void Notification.requestPermission();
      }
    } catch {
      // permission prompt unsupported
    }
  }, []);

  // Fire (and disarm) any alert whose bus has come within the lead time but
  // is still far enough away to walk to.
  useEffect(() => {
    const due: { key: string; text: string }[] = [];
    for (const key of armed) {
      const [stopCode, serviceNo] = key.split(":");
      const stop = NEARBY_STOPS.find((s) => s.code === stopCode);
      const service = data[stopCode]?.Services.find((s) => s.ServiceNo === serviceNo);
      if (!stop || !service) continue;
      for (const bus of [service.NextBus, service.NextBus2, service.NextBus3]) {
        const mins = minutesUntil(bus?.EstimatedArrival ?? "", now);
        if (mins === null || mins < stop.walkMins) continue;
        if (mins <= alertLeadMins(stop.walkMins)) {
          const leave = mins - stop.walkMins;
          due.push({
            key,
            text: `Bus ${serviceNo} reaches ${stop.name} in ${mins} min — ${
              leave === 0 ? "leave now" : `leave in ${leave} min`
            }`,
          });
        }
        break; // only the first catchable bus decides
      }
    }
    if (due.length === 0) return;
    const text = due.map((d) => d.text).join(" · ");
    setArmed((prev) => prev.filter((k) => !due.some((d) => d.key === k)));
    setFired(text);
    haptic([300, 120, 300, 120, 500]);
    beep(audioRef.current);
    void systemNotify(text);
  }, [armed, data, now]);

  useEffect(() => {
    if (!fired) return;
    const id = setTimeout(() => setFired(null), TOAST_MS);
    return () => clearTimeout(id);
  }, [fired]);

  // Keep the screen on while anything is armed; the lock is dropped whenever
  // the page is hidden, so take it again on return.
  const anyArmed = armed.length > 0;
  useEffect(() => {
    if (!anyArmed || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let cancelled = false;
    const acquire = async () => {
      try {
        const next = await navigator.wakeLock.request("screen");
        if (cancelled) void next.release();
        else lock = next;
      } catch {
        // denied (e.g. battery saver) — the alert still works while visible
      }
    };
    const onVisibility = () => {
      if (!document.hidden) void acquire();
    };
    void acquire();
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      document.removeEventListener("visibilitychange", onVisibility);
      void lock?.release();
    };
  }, [anyArmed]);

  const isArmed = useCallback(
    (stopCode: string, serviceNo: string) => armed.includes(favouriteKey(stopCode, serviceNo)),
    [armed],
  );
  const dismiss = useCallback(() => setFired(null), []);

  return useMemo(
    () => ({ isArmed, toggle, disarm, fired, dismiss }),
    [isArmed, toggle, disarm, fired, dismiss],
  );
}
