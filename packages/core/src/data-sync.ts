/**
 * How both apps talk to the database: writes that depend on each other land in
 * order, and reads get every row. No database client in here, so it's tested
 * without one.
 */

type Failure = { message: string };
export interface WriteResult {
  error: Failure | null;
}

export interface WriteQueue {
  /**
   * Run `write` once its turn comes, and report a failure as `ctx`. Writes
   * with the same `key` (usually the row's id) run one at a time, in the order
   * they were made, so the last change wins. `after` names keys this write
   * needs saved first without queueing behind it, e.g. the category a new
   * expense points to. Everything else runs in parallel.
   *
   * `replaces` marks a write that sets the whole value, like a setting: if a
   * newer one comes along while it's still waiting its turn, it's skipped. So
   * dragging a slider sends the first step and the last, not every one.
   */
  run: (
    ctx: string,
    order: { key: string; after?: (string | null | undefined)[]; replaces?: boolean },
    write: () => PromiseLike<WriteResult>,
  ) => Promise<void>;
  /** Resolves when every write made so far has finished (or is stuck). */
  settled: () => Promise<void>;
}

/** A request can hang for good on a bad connection. Past this, whatever is
 *  waiting for it goes ahead. */
const STUCK_AFTER_MS = 10_000;

export function createWriteQueue(
  onError: (ctx: string, message: string) => void,
  stuckAfterMs = STUCK_AFTER_MS,
): WriteQueue {
  // The latest write of each key, while it's still running.
  const latest = new Map<string, Promise<void>>();
  // These never reject: a failed write is reported, not thrown.
  const finished = async (writes: Promise<void>[]) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const stuck = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, stuckAfterMs);
    });
    await Promise.race([Promise.all(writes), stuck]);
    clearTimeout(timer);
  };
  // The newest whole-value write of each key that has one waiting.
  const newest = new Map<string, object>();
  return {
    run(ctx, { key, after = [], replaces = false }, write) {
      const first = [key, ...after].flatMap((k) => (k && latest.get(k)) || []);
      const me = {};
      if (replaces) newest.set(key, me);
      const done = (async () => {
        if (first.length > 0) await finished(first);
        if (replaces) {
          if (newest.get(key) !== me) return;
          newest.delete(key);
        }
        try {
          const { error } = await write();
          if (error) onError(ctx, error.message);
        } catch (e) {
          onError(ctx, e instanceof Error ? e.message : String(e));
        }
      })();
      latest.set(key, done);
      void done.then(() => {
        if (latest.get(key) === done) latest.delete(key);
      });
      return done;
    },
    async settled() {
      if (latest.size > 0) await finished([...latest.values()]);
    },
  };
}

/** Rows the API returns per request at most; more needs another request. */
export const PAGE_SIZE = 1000;

interface Page<T, E> {
  data: T[] | null;
  error: E | null;
}

/**
 * Every row of a query, however many there are. A plain select silently stops
 * at PAGE_SIZE. `page` must sort by something unique, or rows could repeat or
 * go missing between pages.
 */
export async function fetchAllPages<T, E>(
  page: (from: number, to: number) => PromiseLike<Page<T, E>>,
): Promise<Page<T, E>> {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE_SIZE - 1);
    if (error) return { data: null, error };
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE_SIZE) return { data: rows, error: null };
  }
}

/**
 * The book couldn't be read. Never carry on with what did load: the apps fill
 * in and save defaults (yearly goals, Auto-Plan schedules) for anything that
 * looks missing.
 */
export class BookLoadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "BookLoadError";
  }
}
