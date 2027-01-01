"use client";

import { useEffect, useRef, type ComponentProps } from "react";

/**
 * A section whose cards move once, when it comes into sight (globals.css, "What
 * moves on the homepage"). It's plain HTML until then: only one that's still
 * further down waits, so nothing on screen jumps, and without scripts or with
 * Reduce Motion it's simply there.
 */
export function InSight(props: ComponentProps<"section">) {
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = section.current!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (el.getBoundingClientRect().top < window.innerHeight) return;
    // Every line of an icon counts as 1 long, so they're all drawn together.
    el.querySelectorAll(".drawn *").forEach((line) => line.setAttribute("pathLength", "1"));
    el.dataset.moves = "waiting";
    const sight = new IntersectionObserver(
      (found) => {
        if (!found.some((f) => f.isIntersecting)) return;
        sight.disconnect();
        el.dataset.moves = "on";
      },
      { rootMargin: "0px 0px -12% 0px" },
    );
    sight.observe(el);
    return () => {
      sight.disconnect();
      delete el.dataset.moves;
    };
  }, []);
  return <section ref={section} {...props} />;
}
