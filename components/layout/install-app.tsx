"use client";

import { Download, Share } from "lucide-react";
import { useEffect, useSyncExternalStore } from "react";

type InstallPrompt = Event & { prompt: () => Promise<unknown> };

// The browser offers this once, soon after the page loads, so it is kept until the menu opens.
let offered: InstallPrompt | null = null;
const listeners = new Set<() => void>();
function setOffered(event: InstallPrompt | null) {
  offered = event;
  listeners.forEach((listener) => listener());
}
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener); }; };
/** Safari on iPhone and iPad cannot offer an install button. It reports false here until the app is on the home screen. */
const needsSteps = () => (navigator as Navigator & { standalone?: boolean }).standalone === false;

/** Placed once, in the root layout. */
export function AppSetup() {
  useEffect(() => {
    const keep = (event: Event) => { event.preventDefault(); setOffered(event as InstallPrompt); };
    const clear = () => setOffered(null);
    window.addEventListener("beforeinstallprompt", keep);
    window.addEventListener("appinstalled", clear);
    navigator.serviceWorker?.register("/sw.js", { updateViaCache: "none" }).catch((error) => console.warn("Offline page unavailable", error));
    return () => {
      window.removeEventListener("beforeinstallprompt", keep);
      window.removeEventListener("appinstalled", clear);
    };
  }, []);
  return null;
}

/** Shows nothing when the app is installed or the browser cannot install it. */
export function InstallApp({ className }: { className?: string }) {
  const event = useSyncExternalStore(subscribe, () => offered, () => null);
  const steps = useSyncExternalStore(subscribe, needsSteps, () => false);
  if (event) {
    return <button type="button" className={className} onClick={() => { void event.prompt(); setOffered(null); }}><Download className="size-4.5" aria-hidden /> Install app</button>;
  }
  if (!steps) return null;
  return <p className="flex items-start gap-3 px-3 py-2.5 text-sm"><Share className="mt-0.5 size-4.5 shrink-0" aria-hidden /> <span>To install this app, tap Share in Safari, then <strong className="font-semibold text-white">Add to Home Screen</strong>.</span></p>;
}
