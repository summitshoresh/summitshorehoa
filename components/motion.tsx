"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";

const RISE = [{ opacity: 0, transform: "translateY(10px)" }, { opacity: 1, transform: "none" }];
const FADE = [{ opacity: 0 }, { opacity: 1 }];

function play(element: Element, frames: Keyframe[]) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  element.animate(frames, { duration: 260, easing: "cubic-bezier(0.2, 0, 0, 1)" });
}

/** What each area showed last. Kept outside React, because opening a message or an admin page mounts the area again. */
const shown = new Map<string, string>();

/**
 * Animates its content in whenever `value` changes, such as the open folder or
 * tab. Background refreshes leave the value alone, so they never animate.
 * Give each area on the screen its own `name`.
 */
export function Animated({ name, value, ...props }: { name: string; value: string } & Omit<React.ComponentProps<"div">, "ref">) {
  const ref = useRef<HTMLDivElement>(null);
  // Runs after every render: on phones an area can be hidden and shown again without its value changing.
  useLayoutEffect(() => {
    const element = ref.current!;
    const now = `${value}|${element.offsetParent !== null}`;
    const before = shown.get(name);
    shown.set(name, now);
    if (before !== undefined && before !== now) play(element, element.querySelector("[data-loader]") ? FADE : RISE);
  });
  return <div ref={ref} data-area={name} {...props} />;
}

/** Animates from page to page. The mailbox counts as one page, because it animates its own list and message. */
export function PageMotion(props: { className?: string; children: React.ReactNode }) {
  const pathname = usePathname();
  return <Animated name="page" value={pathname.startsWith("/messages") ? "/messages" : pathname} {...props} />;
}

/** Placed in a loading placeholder: animates the page in when it replaces the placeholder. */
export function RevealWhenLoaded() {
  useLayoutEffect(() => () => {
    const page = document.querySelector('[data-area="page"]');
    if (page) play(page, RISE);
  }, []);
  return null;
}
