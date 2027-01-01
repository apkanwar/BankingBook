"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { JOBS, PAYCHEQUE, dollars } from "./jobs";
import { playJobs } from "./playJobs";

/** Kept for a visit once it has played. */
const SEEN = "bankingbook.every-dollar-seen";
const ID = "every-dollar";

/** The number, which the script and the animation write over. Always this same
 *  object: with a new one React would write it again whenever it renders. */
const NOTHING_LEFT = { __html: dollars(0) };

/**
 * Before the page first shows, the card starts at its first picture instead of
 * its last, so nobody sees it jump back. If the page's code doesn't come, it's
 * simply finished.
 */
const WAIT = `(function(){try{
var c=document.getElementById("${ID}"),n=c.querySelector("[data-left]");
if(matchMedia("(prefers-reduced-motion: reduce)").matches||sessionStorage.getItem("${SEEN}"))return;
c.dataset.waits="";n.textContent="${dollars(PAYCHEQUE)}";
setTimeout(function(){if(!("ready" in c.dataset)){delete c.dataset.waits;n.textContent="${dollars(0)}"}},3000);
}catch(e){}})()`;

/**
 * "Tell every dollar where to go", acted out: amounts leave a paycheque for
 * their jobs until nothing's left. It plays once a visit, when it's in sight,
 * and again with its button. Without scripts or with Reduce Motion it's there
 * as it ends. The moves are in playJobs.ts.
 */
export function EveryDollar() {
  const card = useRef<HTMLDivElement>(null);
  const [canPlay, setCanPlay] = useState(false);
  const replay = useRef(() => {});

  useLayoutEffect(() => {
    const el = card.current!;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const number = el.querySelector<HTMLElement>("[data-left]")!;
    let stop = () => {};
    const wait = () => {
      el.dataset.waits = "";
      number.textContent = dollars(PAYCHEQUE);
    };
    const finish = () => {
      delete el.dataset.waits;
      stop();
      stop = () => {};
      number.textContent = dollars(0);
    };
    const start = () => {
      stop();
      wait();
      const now = playJobs(el);
      stop = now.stop;
      void now.over.then(finish);
    };

    let seen = true;
    try {
      seen = sessionStorage.getItem(SEEN) !== null;
    } catch {
      // No storage: it would play on every visit to the page, so it doesn't.
    }
    // Once its last job is in sight: on a phone it's further down.
    let gone = false;
    const sight = new IntersectionObserver(
      (found) => {
        if (!found.some((f) => f.isIntersecting)) return;
        sight.disconnect();
        try {
          sessionStorage.setItem(SEEN, "1");
        } catch {
          // As above.
        }
        // The letters may still be on their way, and they're what's measured.
        const letters = Promise.race([document.fonts.ready, new Promise((done) => setTimeout(done, 800))]);
        void letters.then(() => {
          if (!gone) start();
        });
      },
      { threshold: 0.5 },
    );
    if (!seen) {
      el.dataset.ready = "";
      wait(); // the script did this already, unless another page led here
      sight.observe(el.querySelector("[data-job]:last-child")!);
    }
    replay.current = () => {
      gone = true; // not also the first time, if that's still to come
      sight.disconnect();
      start();
    };
    // eslint-disable-next-line react-hooks/set-state-in-effect -- only the browser knows about Reduce Motion
    setCanPlay(true);
    return () => {
      gone = true;
      sight.disconnect();
      finish();
    };
  }, []);

  return (
    <>
      <div
        ref={card}
        id={ID}
        suppressHydrationWarning
        role="group"
        aria-label={`For example: a ${dollars(PAYCHEQUE)} paycheque, with a job for every dollar`}
        className="every-dollar relative w-full max-w-3xl rounded-3xl border border-gray-200 bg-white px-4 py-6 shadow-sm sm:px-6"
      >
        {canPlay && (
          <button
            type="button"
            onClick={() => replay.current()}
            aria-label="Play Again"
            title="Play Again"
            className="absolute right-3 top-3 flex h-11 w-11 items-center justify-center rounded-full text-gray-400 hover:bg-brand-50 hover:text-brand-600"
          >
            <RotateCcw className="h-4 w-4" />
          </button>
        )}
        <p className="text-sm font-medium text-gray-500">{dollars(PAYCHEQUE)} Paycheque</p>
        <p className="mt-1">
          <span
            data-left
            aria-hidden="true"
            suppressHydrationWarning
            className="relative block whitespace-nowrap text-4xl font-bold tabular-nums leading-tight sm:text-5xl"
            dangerouslySetInnerHTML={NOTHING_LEFT}
          />
          <span className="sr-only">{dollars(0)} </span>
          <span className="text-sm text-gray-500">Left to Assign</span>
        </p>
        <ul className="mt-5 grid gap-2 sm:mt-7 sm:grid-cols-5 sm:gap-3">
          {JOBS.map(({ name, amount, Icon }) => (
            <li key={name} data-job className="rounded-2xl border border-gray-200 bg-gray-50 px-3 py-2 sm:py-4">
              <div data-fills className="flex items-center gap-3 sm:flex-col sm:gap-1">
                <span
                  data-icon
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-600 sm:mb-1 sm:h-10 sm:w-10"
                >
                  <Icon className="h-4 w-4 sm:h-5 sm:w-5" aria-hidden="true" />
                </span>
                <span className="text-sm text-gray-600">{name}</span>
                <span data-amount className="ml-auto font-semibold tabular-nums sm:ml-0">
                  {dollars(amount)}
                </span>
              </div>
            </li>
          ))}
        </ul>
        <p data-done className="mt-5 flex items-center justify-center gap-1.5 text-sm font-semibold text-emerald-700">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4">
            <path data-tick pathLength={1} d="M20 6 9 17l-5-5" />
          </svg>
          Every dollar has a job.
        </p>
      </div>
      <InlineScript html={WAIT} />
    </>
  );
}

/** Runs as the page is read, before it shows. React warns about scripts it
 *  adds later (they don't run), so there it's only text. */
function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
