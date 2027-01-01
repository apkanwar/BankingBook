"use client";

import { useLayoutEffect, useRef, type ComponentProps } from "react";
import { InlineScript } from "./InlineScript";

/** Before the page first shows, the cards start at their first picture. If the
 *  page's code doesn't come, they're simply as they end. */
const WAIT = `(function(){try{
if(matchMedia("(prefers-reduced-motion: reduce)").matches)return;
var s=document.currentScript.previousElementSibling,c=s.querySelectorAll("[data-card]");
c.forEach(function(e){e.dataset.moves="waiting"});
setTimeout(function(){if(!("ready" in s.dataset))c.forEach(function(e){delete e.dataset.moves})},3000);
}catch(e){}})()`;

/**
 * A section whose cards (data-card) each act out their picture once, when
 * they're in sight (globals.css, "The feature cards"). Without scripts or with
 * Reduce Motion they're there as they end.
 */
export function InSight(props: ComponentProps<"section">) {
  const section = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const el = section.current!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.dataset.ready = "";
    const cards = el.querySelectorAll<HTMLElement>("[data-card]");
    const sight = new IntersectionObserver(
      (found) =>
        found.forEach(({ isIntersecting, target }) => {
          if (!isIntersecting) return;
          sight.unobserve(target);
          (target as HTMLElement).dataset.moves = "on";
        }),
      { threshold: 0.5 },
    );
    cards.forEach((card) => {
      card.dataset.moves = "waiting"; // the script did this already, unless another page led here
      sight.observe(card);
    });
    return () => {
      sight.disconnect();
      cards.forEach((card) => delete card.dataset.moves);
    };
  }, []);
  return (
    <>
      <section ref={section} suppressHydrationWarning {...props} />
      <InlineScript html={WAIT} />
    </>
  );
}
