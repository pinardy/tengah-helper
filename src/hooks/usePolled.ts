import { useEffect, useState } from "react";

/**
 * Polls `load` every `pollMs` while the app is in the foreground, and again
 * whenever it returns to the foreground. Any failure clears the value, so a
 * nice-to-have reading is hidden rather than shown stale. `load` must be a
 * stable (module-level) function.
 */
export function usePolled<T>(load: () => Promise<T>, pollMs: number): T | null {
  const [value, setValue] = useState<T | null>(null);

  useEffect(() => {
    let cancelled = false;

    const run = async () => {
      try {
        const next = await load();
        if (!cancelled) setValue(next);
      } catch {
        if (!cancelled) setValue(null);
      }
    };

    void run();
    const id = setInterval(() => {
      if (!document.hidden) void run();
    }, pollMs);
    const onVisibility = () => {
      if (!document.hidden) void run();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      cancelled = true;
      clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [load, pollMs]);

  return value;
}

export async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}
