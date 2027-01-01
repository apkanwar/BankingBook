/**
 * Savings plan advice — turns the year's catch-up plan (see `savingsCatchUp`
 * in ./targets) into the one notification both apps show: "save N% for the
 * rest of the year to hit your goal", with an Apply action.
 *
 * Pure and shared so web and mobile word the advice identically and agree on
 * when it exists at all.
 */

import { round2 } from "./calc";
import { RATE_TOLERANCE, type CatchUpResult, type YearReach } from "./planning";

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const monthName = (mk: string): string =>
  MONTH_NAMES[Number(mk.slice(5, 7)) - 1] ?? mk;

/**
 *  ahead   — on pace already; a lower rate still hits the goal.
 *  capped  — this month is spent down to the most it can still save; the rest
 *            of the catch-up lands on later months. Not "ahead".
 *  behind  — completed months saved less than the goal asked for.
 *  onTrack — not behind, but the months are set off what the goal needs.
 *  goalOutOfReach — no monthly rate can reach the yearly goal any more
 *            (usually months overspent out of chequing); suggests a lower goal.
 *  goalBeaten — completed months are saving at least GOAL_RAISE_POINTS above
 *            the yearly goal; suggests a higher goal.
 */
export type SavingsAdviceTone =
  | "ahead"
  | "capped"
  | "behind"
  | "onTrack"
  | "goalOutOfReach"
  | "goalBeaten";

/** One remaining month of the plan: what it's set to and what it should be. */
export interface SavingsPlanAdviceMonth {
  /** YYYY-MM. */
  month: string;
  /** e.g. "December". */
  label: string;
  currentPercent: number;
  suggestedPercent: number;
}

export interface SavingsPlanAdvice {
  tone: SavingsAdviceTone;
  title: string;
  body: string;
  /** Recommended savings % for this month. */
  suggestedPercent: number;
  /** The rate this month is set to now. */
  currentPercent: number;
  /** The month the advice is for, e.g. "November". */
  monthLabel: string;
  /** Every month left in the year, from this one on, each with its own
   *  current and suggested rate — what Apply would change. */
  months: SavingsPlanAdviceMonth[];
  /** Identifies this exact recommendation — a dismissal is remembered against
   *  it, so a NEW recommendation can surface again. */
  key: string;
  /** What acting on it does: set the remaining months' rates (applyPlan), or
   *  lower the year's goal to `suggestedGoalPercent` (changeGoal). */
  action: "applyPlan" | "changeGoal";
  /** changeGoal only: the highest yearly goal still reachable. */
  suggestedGoalPercent?: number;
}

export interface SavingsPlanAdviceInput {
  catchUp: CatchUpResult | null;
  /** The real current month, YYYY-MM. */
  monthKey: string;
  /** The savings % this month is set to (override ?? yearly goal). */
  currentPercent: number;
  /** The savings % any remaining month is set to. Defaults to
   *  `currentPercent` for every month. */
  currentPercentFor?: (monthKey: string) => number;
  /** The yearly savings goal %. */
  goalPercent: number;
  /** This month's income — sizes the budget the rate change frees or takes. */
  monthIncome: number;
  /** Currency formatter (the apps pass formatCAD). */
  fmt: (n: number) => string;
  /** What the year can still reach (see `achievableYearPercent`). When the
   *  goal sits above it, the advice is to change the goal, not the rates. */
  reach?: YearReach | null;
}

const listMonths = (mks: string[]): string => {
  const names = mks.map(monthName);
  return names.length <= 1
    ? (names[0] ?? "")
    : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
};

/** Below this many points of difference the advice isn't worth surfacing. */
const MIN_DELTA = 0.5;

/** How many points above the yearly goal the year has to be saving before the
 *  advice suggests raising the goal. */
export const GOAL_RAISE_POINTS = 5;

export function savingsPlanAdvice(
  input: SavingsPlanAdviceInput,
): SavingsPlanAdvice | null {
  const { catchUp, monthKey, currentPercent, goalPercent, monthIncome, fmt } =
    input;
  if (!catchUp || catchUp.perMonth.length === 0) return null;
  const nowRow = catchUp.perMonth.find((m) => m.month === monthKey);
  if (!nowRow) return null;

  // Out of reach comes first: once the goal can't be met at any rate, telling
  // the user to save more each month is advice they can't act on.
  const reach = input.reach;
  if (reach && catchUp.yearIncome > 0 && goalPercent > reach.percent) {
    const year = monthKey.slice(0, 4);
    const cause =
      reach.drawdown > 0
        ? `${listMonths(reach.overspentMonths)} ` +
          `${reach.overspentMonths.length === 1 ? "is" : "are"} over budget by ` +
          `${fmt(reach.drawdown)}, paid from your chequing savings. `
        : "";
    return {
      tone: "goalOutOfReach",
      title: `Your ${year} Savings Goal Is Out of Reach`,
      body:
        cause +
        `The most ${year} can still save is ${reach.percent}% - change your ` +
        `yearly goal from ${goalPercent}% to ${reach.percent}%?`,
      suggestedPercent: nowRow.suggestedPercent,
      currentPercent,
      monthLabel: monthName(monthKey),
      months: [],
      key: `${monthKey}|goal|${goalPercent}->${reach.percent}`,
      action: "changeGoal",
      suggestedGoalPercent: reach.percent,
    };
  }

  // The mirror case: completed months are saving well above the goal. Suggest
  // the pace they're actually running at — never more than the year can still
  // reach — and only when that's a raise of at least GOAL_RAISE_POINTS.
  if (reach && reach.pacePercent !== null && catchUp.yearIncome > 0) {
    const raiseTo = Math.min(Math.floor(reach.pacePercent + 1e-9), reach.percent);
    if (raiseTo - goalPercent >= GOAL_RAISE_POINTS - 1e-9) {
      const year = monthKey.slice(0, 4);
      return {
        tone: "goalBeaten",
        title: `You're Beating Your ${year} Savings Goal`,
        body:
          `You've saved ${reach.pacePercent}% of your income so far this ` +
          `year, above your ${goalPercent}% goal. Raise your yearly goal ` +
          `from ${goalPercent}% to ${raiseTo}%?`,
        suggestedPercent: nowRow.suggestedPercent,
        currentPercent,
        monthLabel: monthName(monthKey),
        months: [],
        key: `${monthKey}|goal|${goalPercent}->${raiseTo}`,
        action: "changeGoal",
        suggestedGoalPercent: raiseTo,
      };
    }
  }

  // No income this year means nothing to save toward — any "rate" the plan
  // produced (0% everywhere) is noise, not advice.
  if (catchUp.requiredYearSavings <= 0) return null;

  const suggested = nowRow.suggestedPercent;
  // Two-directional: the plan reconciles what past months actually saved,
  // what payment plans commit ahead, and the yearly goal — and says so
  // whether that means saving more OR easing off. Only nagging when behind
  // would leave someone over-saving indefinitely with nothing to say so.
  const delta = round2(suggested - currentPercent);
  if (Math.abs(delta) <= MIN_DELTA) return null;
  // A higher rate only because it rounds up to a step: what's set is enough.
  const setTo = (mk: string) =>
    mk === monthKey ? currentPercent : (input.currentPercentFor?.(mk) ?? currentPercent);
  if (
    delta > 0 &&
    catchUp.perMonth.every((m) => setTo(m.month) >= m.exactPercent - RATE_TOLERANCE)
  )
    return null;

  // "Behind pace" is the honest gap: what completed months should have saved
  // vs. what they did. The full-year shortfall mostly counts months that
  // simply haven't happened yet.
  const behindPace = Math.max(0, catchUp.requiredToDate - catchUp.savedSoFar);
  const leftToSave = Math.max(0, catchUp.requiredYearSavings - catchUp.savedSoFar);
  // A month pinned at its own ceiling is spent out, not ahead — reading its
  // lower rate as "ahead of pace" would be exactly backwards.
  const capped = delta < 0 && nowRow.atCeiling;
  const easing = delta < 0 && !capped && behindPace <= 0;
  // Before the year's first month is done there's nothing to be ahead of: the
  // rate is only lower because investments will cover part of the goal. Speak
  // up if the month is set above the goal, not when it simply follows it.
  if (easing && catchUp.requiredToDate <= 0 && currentPercent <= goalPercent) return null;
  const laterRow = catchUp.perMonth.find((m) => m.month > monthKey);
  const budgetShift = round2((monthIncome * Math.abs(delta)) / 100);

  let tone: SavingsAdviceTone;
  let title: string;
  let body: string;
  if (easing) {
    tone = "ahead";
    title = "You're Ahead on Savings";
    body =
      `Saving ${suggested}% for the rest of the year still hits your ` +
      `${goalPercent}% goal - down from the ${currentPercent}% these months ` +
      `are set to, freeing ${fmt(budgetShift)} a month to spend.`;
  } else if (capped) {
    tone = "capped";
    title = `${monthName(monthKey)} Is Spent Down`;
    body =
      `${monthName(monthKey)} can save at most ${suggested}% now, down from ` +
      `the ${currentPercent}% it's set to.` +
      (laterRow
        ? ` The rest of the catch-up moves to the months that can absorb it: ` +
          `${laterRow.suggestedPercent}% from ${monthName(laterRow.month)} ` +
          `keeps your ${goalPercent}% yearly goal in reach.`
        : " There are no months left this year to move the rest to.");
  } else if (behindPace > 0 && delta < 0) {
    // Behind on the yearly goal, but this month is set above even the rate
    // the catch-up needs (usually an override over the goal). The ask is to
    // save LESS, so a "You're Behind" headline over a lower rate reads as a
    // contradiction.
    tone = "behind";
    title = `You Can Save Less in ${monthName(monthKey)}`;
    body =
      `You're ${fmt(behindPace)} behind pace on your ${goalPercent}% yearly ` +
      `goal, but ${currentPercent}% is more than you need to catch up. ` +
      `Saving ${suggested}% for the remaining months gets you back on ` +
      `track, freeing ${fmt(budgetShift)} a month to spend.`;
  } else if (behindPace > 0) {
    tone = "behind";
    title = "You're Behind on Savings";
    body =
      `You're ${fmt(behindPace)} behind pace on your ${goalPercent}% yearly ` +
      `goal, with ${fmt(leftToSave)} left to save this year. Saving ` +
      `${suggested}% for the remaining months gets you back on track` +
      (catchUp.unrecoverable > 0
        ? ` (${fmt(catchUp.unrecoverable)} can't be recovered this year)`
        : "") +
      ".";
  } else {
    tone = "onTrack";
    title = "Savings Plan Update";
    body =
      `${fmt(leftToSave)} left to save to hit your ${goalPercent}% yearly ` +
      `goal. Saving ${suggested}% for the remaining months keeps you on track.`;
  }

  return {
    tone,
    title,
    body,
    suggestedPercent: suggested,
    currentPercent,
    monthLabel: monthName(monthKey),
    months: catchUp.perMonth
      .filter((m) => m.month >= monthKey)
      .map((m) => ({
        month: m.month,
        label: monthName(m.month),
        currentPercent: setTo(m.month),
        suggestedPercent: m.suggestedPercent,
      })),
    key: `${monthKey}|${suggested}|${currentPercent}`,
    action: "applyPlan",
  };
}
