import { describe, expect, it } from "vitest";
import { isValidQuantity } from "../src/utils/ingredientUtils";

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
