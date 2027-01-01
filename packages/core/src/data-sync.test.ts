import { test } from "node:test";
import assert from "node:assert/strict";
import { createWriteQueue, fetchAllPages, PAGE_SIZE, type WriteResult } from "./data-sync";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const OK: WriteResult = { error: null };

function recorder() {
  const log: string[] = [];
  const errors: string[] = [];
  const queue = createWriteQueue((ctx, message) => errors.push(`${ctx}: ${message}`));
  const write = (name: string, ms: number, result: WriteResult = OK) => async () => {
    log.push(`start ${name}`);
    await wait(ms);
    log.push(`end ${name}`);
    return result;
  };
  return { log, errors, queue, write };
}

test("a row waits for the new category it points to", async () => {
  const { log, queue, write } = recorder();
  void queue.run("category", { key: "pets" }, write("category", 30));
  void queue.run("expense", { key: "e1", after: ["pets"] }, write("expense", 1));
  await queue.settled();
  assert.deepEqual(log, ["start category", "end category", "start expense", "end expense"]);
});

test("rows that share a category don't wait for each other", async () => {
  const { log, queue, write } = recorder();
  void queue.run("a", { key: "a", after: ["food"] }, write("a", 20));
  void queue.run("b", { key: "b", after: ["food", null, undefined] }, write("b", 20));
  await queue.settled();
  assert.deepEqual(log.slice(0, 2), ["start a", "start b"]);
});

test("changes to one row run in order, so the last one wins", async () => {
  const { log, queue, write } = recorder();
  for (const [name, ms] of [["50%", 30], ["55%", 5], ["60%", 1]] as const)
    void queue.run("rate", { key: "month" }, write(name, ms));
  await queue.settled();
  assert.deepEqual(log.filter((l) => l.startsWith("end")), ["end 50%", "end 55%", "end 60%"]);
});

test("an undo right after an add deletes the row it added", async () => {
  const rows = new Set<string>();
  const queue = createWriteQueue(() => {});
  void queue.run("insert", { key: "e1" }, async () => {
    await wait(20);
    rows.add("e1");
    return OK;
  });
  void queue.run("delete", { key: "e1" }, async () => {
    rows.delete("e1");
    return OK;
  });
  await queue.settled();
  assert.equal(rows.size, 0);
});

test("a failed write is reported and doesn't hold up the next", async () => {
  const { errors, log, queue, write } = recorder();
  void queue.run("first", { key: "k" }, write("first", 1, { error: { message: "nope" } }));
  void queue.run("second", { key: "k" }, () => Promise.reject(new Error("offline")));
  void queue.run("third", { key: "k" }, write("third", 1));
  await queue.settled();
  assert.deepEqual(errors, ["first: nope", "second: offline"]);
  assert.ok(log.includes("end third"));
});

test("dragging a slider saves the first step and the last, not every one", async () => {
  const { log, queue, write } = recorder();
  for (const v of [5, 10, 15, 20, 25])
    void queue.run("rate", { key: "month", replaces: true }, write(`${v}%`, 10));
  await queue.settled();
  assert.deepEqual(log, ["start 5%", "end 5%", "start 25%", "end 25%"]);
  void queue.run("rate", { key: "month", replaces: true }, write("30%", 1));
  await queue.settled();
  assert.equal(log.at(-1), "end 30%");
});

test("a request that never finishes doesn't block later saves or a refresh", async () => {
  const log: string[] = [];
  const queue = createWriteQueue(() => {}, 20);
  void queue.run("hangs", { key: "k" }, () => new Promise(() => {}));
  await queue.settled();
  await queue.run("next", { key: "k" }, async () => {
    log.push("next");
    return OK;
  });
  assert.deepEqual(log, ["next"]);
});

test("fetchAllPages reads past the per-request limit", async () => {
  for (const total of [0, 3, PAGE_SIZE - 1, PAGE_SIZE, PAGE_SIZE + 1, PAGE_SIZE * 2 + 50]) {
    const table = Array.from({ length: total }, (_, i) => i);
    const { data } = await fetchAllPages(async (from, to) => ({ data: table.slice(from, to + 1), error: null }));
    assert.deepEqual(data, table);
  }
});

test("fetchAllPages gives up on the first error instead of returning some of the rows", async () => {
  const r = await fetchAllPages<number, { message: string }>(async (from) =>
    from === 0 ? { data: Array(PAGE_SIZE).fill(1), error: null } : { data: null, error: { message: "timeout" } },
  );
  assert.deepEqual(r, { data: null, error: { message: "timeout" } });
});
