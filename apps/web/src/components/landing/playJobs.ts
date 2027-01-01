import { JOBS, PAYCHEQUE, dollars } from "./jobs";
import { rollTo } from "./rollTo";

/* Every dollar of a paycheque gets a job.
 *
 * Timeline, ms:
 *     0  the whole paycheque, for a moment
 *   350  an amount leaves it, and what's left rolls down
 *   830  it lands on its job, which fills in
 *   670  the next one leaves, and so on, 320 apart
 *  2150  nothing's left: the tick is drawn; done at about 2,530
 */
const AT = { start: 350, land: 480, next: 320, done: 2150 };
/** Sideways runs ahead of down, which bends the way like something tossed. */
const FLIGHT = { duration: 560, grows: 1.12, lands: 0.9 };
const JOB = { duration: 300, waiting: 0.3, rise: 4 };
const ICON = { duration: 420, grows: 1.16 };
const TICK = { fade: 240, draw: 380 };

/** Plays it from the start. `over` never settles if it's stopped first. */
export function playJobs(card: HTMLElement): { over: Promise<void>; stop: () => void } {
  const style = getComputedStyle(card);
  const out = style.getPropertyValue("--move-out");
  const across = style.getPropertyValue("--move-across");
  const find = (what: string, inside: HTMLElement = card) => inside.querySelector<HTMLElement>(`[data-${what}]`)!;

  const running: Animation[] = [];
  const timers: ReturnType<typeof setTimeout>[] = [];
  const flying: HTMLElement[] = [];
  const move = (el: Element, frames: Keyframe[] | PropertyIndexedKeyframes, options: KeyframeAnimationOptions) => {
    running.push(el.animate(frames, { fill: "both", ...options }));
  };

  // Everything is measured before anything is put in.
  const number = find("left");
  const place = card.getBoundingClientRect();
  const middle = (el: HTMLElement) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2 - place.left, y: r.top + r.height / 2 - place.top };
  };
  const from = middle(number);
  const jobs = [...card.querySelectorAll<HTMLElement>("[data-job]")].map((el) => ({
    el,
    to: middle(find("amount", el)),
  }));

  number.textContent = dollars(PAYCHEQUE);
  let left = PAYCHEQUE;
  jobs.forEach(({ el, to }, n) => {
    const leaves = AT.start + n * AT.next;
    const lands = leaves + AT.land;
    const { amount } = JOBS[n]!;
    left -= amount;
    const now = left;
    timers.push(setTimeout(() => rollTo(number, dollars(now), -1), leaves));

    // Sideways and down are on two elements, with a curve each.
    const flyer = document.createElement("div");
    const chip = document.createElement("span");
    flyer.className = "flying-dollars";
    flyer.setAttribute("aria-hidden", "true");
    chip.className = "bg-brand text-white";
    chip.textContent = dollars(amount);
    flyer.append(chip);
    card.append(flyer);
    flying.push(flyer);
    const timing = { duration: FLIGHT.duration, delay: leaves };
    move(flyer, { transform: [`translateX(${from.x}px)`, `translateX(${to.x}px)`] }, { ...timing, easing: out });
    move(
      chip,
      [
        { transform: `translate(-50%, -50%) translateY(${from.y}px) scale(0.7)` },
        { transform: `translate(-50%, -50%) translateY(${from.y + (to.y - from.y) * 0.4}px) scale(${FLIGHT.grows})`, offset: 0.45 },
        { transform: `translate(-50%, -50%) translateY(${to.y}px) scale(${FLIGHT.lands})` },
      ],
      { ...timing, easing: across },
    );
    move(flyer, [{ opacity: 0 }, { opacity: 1, offset: 0.12 }, { opacity: 1, offset: 0.82 }, { opacity: 0 }], timing);

    move(
      find("fills", el),
      { opacity: [JOB.waiting, 1], transform: [`translateY(${JOB.rise}px)`, "none"] },
      { duration: JOB.duration, delay: lands, easing: out },
    );
    move(find("amount", el), { opacity: [0, 1] }, { duration: JOB.duration, delay: lands, easing: "ease" });
    move(
      find("icon", el),
      [{ transform: "none" }, { transform: `scale(${ICON.grows})`, offset: 0.35 }, { transform: "none" }],
      { duration: ICON.duration, delay: lands, easing: "ease", fill: "none" },
    );
  });
  move(find("done"), { opacity: [0, 1] }, { duration: TICK.fade, delay: AT.done, easing: "ease" });
  move(
    card.querySelector("[data-tick]")!,
    { strokeDasharray: ["1", "1"], strokeDashoffset: ["1", "0"] },
    { duration: TICK.draw, delay: AT.done, easing: across },
  );

  const clear = () => {
    timers.forEach(clearTimeout);
    flying.forEach((el) => el.remove());
    running.forEach((a) => a.cancel());
  };
  const over = new Promise<void>((resolve) => {
    Promise.all(running.map((a) => a.finished)).then(
      () => resolve(),
      () => {}, // stopped
    );
  });
  return { over, stop: clear };
}
