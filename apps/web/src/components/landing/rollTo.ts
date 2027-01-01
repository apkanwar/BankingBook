/**
 * Rolls a number over to another, only the characters that change: the old one
 * leaves as the new one arrives, through a little blur. Digits are matched from
 * the right, so ones always replace ones, and the $ and the rest glide along
 * when the number gets shorter. `line` holds nothing but the number.
 */
const ROLL = { duration: 340, easing: "cubic-bezier(0.33, 1, 0.68, 1)" };
const GLIDE = { duration: 220, easing: ROLL.easing };
const TRAVEL = 0.6; // em

/** `direction`: 1 rises (it grew), -1 falls (it shrank). */
export function rollTo(line: HTMLElement, text: string, direction: 1 | -1) {
  const at = line.getBoundingClientRect();
  // One box per character; a plain number gets them the first time.
  if (!line.querySelector("[data-digit]")) line.replaceChildren(...[...(line.textContent ?? "")].map(digit));
  const before = [...line.querySelectorAll<HTMLElement>("[data-digit]")].map((el) => ({
    el,
    left: el.getBoundingClientRect().left,
  }));

  const after: HTMLElement[] = [];
  const kept = new Map<HTMLElement, number>();
  const arrived: HTMLElement[] = [];
  const gone: { char: string; left: number }[] = [];
  // The $ stays the $, however many digits follow it.
  const sign = before[0]?.el.textContent === text[0] && !/\d/.test(text[0]!) ? before.shift() : undefined;
  if (sign) text = text.slice(1);
  const longest = Math.max(before.length, text.length);
  for (let k = 1; k <= longest; k++) {
    const old = before[before.length - k];
    const char = text[text.length - k];
    if (old && char === old.el.textContent) {
      after.unshift(old.el);
      kept.set(old.el, old.left);
      continue;
    }
    if (old) gone.push({ char: old.el.textContent ?? "", left: old.left });
    if (char !== undefined) {
      const el = digit(char);
      after.unshift(el);
      arrived.push(el);
    }
  }
  if (sign) {
    after.unshift(sign.el);
    kept.set(sign.el, sign.left);
  }
  // Ones still leaving keep leaving.
  const leaving = [...line.querySelectorAll("[data-leaving]")];
  line.replaceChildren(...after, ...leaving);

  for (const [el, left] of kept) {
    const by = left - el.getBoundingClientRect().left;
    if (Math.abs(by) > 0.5) el.animate({ transform: [`translateX(${by}px)`, "none"] }, GLIDE);
  }
  const hidden = (sign: number) => ({ transform: `translateY(${sign * TRAVEL}em)`, opacity: 0, filter: "blur(0.1em)" });
  for (const el of arrived) el.animate([hidden(direction), { transform: "none", opacity: 1, filter: "blur(0)" }], ROLL);
  for (const { char, left } of gone) {
    const el = digit(char);
    el.removeAttribute("data-digit");
    el.setAttribute("data-leaving", "");
    el.style.position = "absolute";
    el.style.left = `${left - at.left}px`;
    line.append(el);
    // Gone at 70%, so two never read as one smudge.
    el.animate(
      [{ transform: "none", opacity: 1, filter: "blur(0)" }, { opacity: 0, offset: 0.7 }, hidden(-direction)],
      ROLL,
    ).onfinish = () => el.remove();
  }
}

function digit(char: string): HTMLElement {
  const el = document.createElement("span");
  el.setAttribute("data-digit", "");
  el.style.display = "inline-block";
  el.textContent = char;
  return el;
}
