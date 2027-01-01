import { test } from "node:test";
import assert from "node:assert/strict";
import { duplicateNote, findDuplicates } from "./import-duplicates";

const coffee = { date: "2026-11-05", amount: 5, description: "Starbucks" };
const notes = (...args: Parameters<typeof findDuplicates>) =>
  findDuplicates(...args).map((m) => m && duplicateNote(m));

test("the same date, amount and name is already in the book", () => {
  assert.deepEqual(notes([{ ...coffee, description: " STARBUCKS " }], [coffee]), ["Already in your book"]);
});

test("the same date and amount under another name only gets a note", () => {
  assert.deepEqual(notes([{ ...coffee, description: "Sbux 1234" }], [coffee]), [
    "Same date and amount as Starbucks",
  ]);
});

test("another day or amount is another purchase", () => {
  const rows = [{ ...coffee, date: "2026-11-06" }, { ...coffee, amount: 5.01 }];
  assert.deepEqual(notes(rows, [coffee]), [null, null]);
});

test("one expense matches one row: a second coffee that day is new", () => {
  assert.deepEqual(notes([coffee, coffee], [coffee]), ["Already in your book", null]);
  assert.deepEqual(notes([coffee, coffee], [coffee, coffee]), ["Already in your book", "Already in your book"]);
});

test("a row with the right name gets its expense before one without", () => {
  assert.deepEqual(notes([{ ...coffee, description: "Parking" }, coffee], [coffee]), [null, "Already in your book"]);
});

test("amounts match by the cent, and money in never matches", () => {
  const sum = { ...coffee, amount: 0.1 + 0.2 };
  assert.deepEqual(notes([sum], [{ ...coffee, amount: 0.3 }]), ["Already in your book"]);
  assert.deepEqual(notes([{ ...coffee, credit: true }, coffee], [coffee]), [null, "Already in your book"]);
});
