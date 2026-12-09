import { describe, expect, it } from "vitest";
import { applyFractionChip, isValidQuantity } from "../src/utils/ingredientUtils";

describe("isValidQuantity", () => {
  it.each([
    "", "  ", "2", "10", "0.5", "0,5", ".5", "1/2", "3/4", "1 1/2", "½", "1½", "1 ½", "1/2-1", "1-2", "1–2",
    "1 to 2", "1 1/2 - 2 1/2", "½ to 1", "0.5-1,5", " 1/2 ",
  ])("accepts %j", (qty) => {
    expect(isValidQuantity(qty)).toBe(true);
  });

  it.each([
    "1/", "/2", "1//2", "1/0", "1 1/0", ".", "1..5", "1.", "1-", "-1", "1 -", "to 2", "1 to", "abc", "1a", "1/2/3",
    "1 2", "1 1/2 1/2", "1.5 1/2", "--", "1,,5", "½½",
  ])("rejects %j", (qty) => {
    expect(isValidQuantity(qty)).toBe(false);
  });
});

describe("applyFractionChip", () => {
  it.each([
    ["", "1/2", "1/2"],
    ["  ", "1/4", "1/4"],
    ["1", "1/2", "1 1/2"],
    ["2", "3/4", "2 3/4"],
    ["1 1/4", "1/2", "1 1/2"],
    ["1 ½", "1/3", "1 1/3"],
    ["1½", "2/3", "1 2/3"],
    ["1.5", "1/2", "1 1/2"],
    ["1,25", "3/4", "1 3/4"],
    ["0.5", "1/4", "1/4"],
    ["1/4", "1/2", "1/2"],
    ["½", "3/4", "3/4"],
    ["1/2", "1/2", "1/2"],
    ["1 1/2", "1/2", "1 1/2"],
  ])("%j + %s -> %j", (qty, fraction, expected) => {
    expect(applyFractionChip(qty, fraction)).toBe(expected);
  });

  it.each(["1-2", "1 to 2", "abc", "1/2-1"])("leaves %j unchanged", (qty) => {
    expect(applyFractionChip(qty, "1/2")).toBe(qty);
  });

  it("gives the same result when tapped repeatedly", () => {
    const once = applyFractionChip("1", "1/4");
    expect(applyFractionChip(once, "1/4")).toBe(once);
    expect(applyFractionChip(applyFractionChip(once, "1/2"), "1/4")).toBe("1 1/4");
  });
});
