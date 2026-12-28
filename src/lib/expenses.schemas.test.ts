import assert from "node:assert/strict";
import { test } from "node:test";

import { AddExpenseInput, ExpensesInput } from "./expenses.schemas.ts";

const shopId = "8d0f7c2e-7a55-4c7a-9a53-0f5f3f1f2b11";
const expense = {
  shopId,
  amountCents: 100,
  category: "rent",
  supplier: " Landlord ",
  note: "",
  date: "2026-12-26",
};

test("a filled-in expense is accepted, and empty text is saved as nothing", () => {
  const parsed = AddExpenseInput.parse(expense);
  assert.equal(parsed.supplier, "Landlord");
  assert.equal(parsed.note, null);
});

test("amounts that aren't a positive number of whole cents are refused", () => {
  for (const amountCents of [0, -1, 1.5, 100_000_001]) {
    assert.equal(AddExpenseInput.safeParse({ ...expense, amountCents }).success, false);
  }
});

test("dates that don't exist and unknown categories are refused", () => {
  for (const date of ["2026-02-30", "2026-13-01", "26-12-26", "0001-01-01"]) {
    assert.equal(AddExpenseInput.safeParse({ ...expense, date }).success, false, date);
  }
  assert.equal(AddExpenseInput.safeParse({ ...expense, category: "fun" }).success, false);
});

test("a month has to be a real one", () => {
  assert.equal(ExpensesInput.safeParse({ shopId, month: "2026-13" }).success, false);
  assert.equal(ExpensesInput.safeParse({ shopId, month: "2026-12" }).success, true);
});
