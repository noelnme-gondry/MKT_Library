import { expect, it } from "vitest";
import { readBudgetAmount, budgetInputRange, convertBudgetPeriod } from "./budgetInput";

it.each([
  [5973768.7, "KRW", "5,973,769", "179,213,061"],
  [29791640.3, "KRW", "29,791,640", "893,749,209"],
  [1200.234, "USD", "1,200.23", "36,007.02"],
])("uses the fixed daily source %f only for an exact displayed match", (fixed, currency, day, month) => {
  expect(convertBudgetPeriod(day, "daily", "monthly", currency, fixed)).toBe(month);
  expect(convertBudgetPeriod(month, "monthly", "daily", currency, fixed)).toBe(day);
  expect(convertBudgetPeriod("100", "daily", "monthly", currency, fixed)).toBe("3,000");
  expect(convertBudgetPeriod("", "daily", "monthly", currency, fixed)).toBe("");
});

it.each([
  ["KRW", "350000.00", 350000], ["KRW", "3,500,000.0", 3500000],
  ["KRW", " ₩35,000,000 ", 35000000], ["USD", "$35,000,000.25", 35000000.25],
  ["USD", "0.01", 0.01], ["USD", "1.2", 1.2],
])("reads %s %s without multiplying or rounding", (currency, raw, amount) => {
  expect(readBudgetAmount(raw, currency)).toEqual({ amount });
});

it.each(["", "  ", "0", "0.00", "-35,000,000", "35x000000", "35e6", "3,50,000", "1..2", "12.", "1.235", "9007199254740992"])("rejects %s in both currencies", raw => {
  for (const currency of ["KRW", "USD"]) expect(readBudgetAmount(raw, currency).error).toBeTruthy();
});

it("does not reinterpret the currency or trim excess precision", () => {
  expect(readBudgetAmount("1.25", "KRW").error).toBe("precision");
  expect(readBudgetAmount("1.230", "USD").error).toBe("precision");
  expect(readBudgetAmount("$1", "KRW").error).toBe("format");
  expect(readBudgetAmount("₩1", "USD").error).toBe("format");
});

it("uses both reachable endpoints in the displayed period without moving the planner limits", () => {
  const range = Object.freeze({ min: 29151323.499999996, max: 40392705 });
  expect(budgetInputRange(range, "daily", "KRW")).toMatchObject({ min: 29151324, max: 40392705, step: 1 });
  expect(budgetInputRange(range, "monthly", "KRW")).toMatchObject({ min: 874539705, max: 1211781150, step: 1 });
  expect(budgetInputRange(range, "daily", "USD")).toMatchObject({ min: 29151323.5, max: 40392705, step: 0.01 });
  expect(budgetInputRange({ min: 1.008, max: 2.999 }, "daily", "USD")).toMatchObject({ min: 1.01, max: 2.99 });
  expect(budgetInputRange({ min: 0.1, max: 0.9 }, "daily", "KRW").available).toBe(false);
  expect(budgetInputRange({ min: 235000 / 7, max: 235000 / 7 }, "daily", "KRW")).toMatchObject({ min: 33571, max: 33571, available: true });
});
