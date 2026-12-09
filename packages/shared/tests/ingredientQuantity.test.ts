import { describe, expect, it } from "vitest";
import { isValidQuantity, scaleBracketedEquivalent, stripBracketedEquivalent } from "../src/utils/ingredientUtils";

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

describe("scaleBracketedEquivalent", () => {
  it("scales the bracket by the quantity ratio", () => {
    expect(scaleBracketedEquivalent("(60ml) mirin", "1/4", "1/3")).toBe("(80ml) mirin");
    expect(scaleBracketedEquivalent("(60 ml) mirin", "1/4", "1/2")).toBe("(120 ml) mirin");
    expect(scaleBracketedEquivalent("(120g) flour", "1", "1 1/2")).toBe("(180g) flour");
    expect(scaleBracketedEquivalent("(30 g) butter", "1", "2")).toBe("(60 g) butter");
  });

  it("rounds to 5 from 20 up, else to whole numbers", () => {
    expect(scaleBracketedEquivalent("(60ml) mirin", "3", "1")).toBe("(20ml) mirin");
    expect(scaleBracketedEquivalent("(60ml) mirin", "4", "1")).toBe("(15ml) mirin");
    expect(scaleBracketedEquivalent("(10g) salt", "1", "1.5")).toBe("(15g) salt");
    expect(scaleBracketedEquivalent("(7ml) oil", "1", "1.5")).toBe("(11ml) oil");
  });

  it("leaves the name alone when it cannot scale", () => {
    expect(scaleBracketedEquivalent("(60ml) mirin", "1/4", "")).toBe("(60ml) mirin");
    expect(scaleBracketedEquivalent("(60ml) mirin", "1/4", "1/")).toBe("(60ml) mirin");
    expect(scaleBracketedEquivalent("(60ml) mirin", "", "1")).toBe("(60ml) mirin");
    expect(scaleBracketedEquivalent("(60ml) mirin", "1/4", "0")).toBe("(60ml) mirin");
    expect(scaleBracketedEquivalent("(60ml) mirin", "1/4", "1/4")).toBe("(60ml) mirin");
    expect(scaleBracketedEquivalent("mirin (60ml)", "1/4", "1/2")).toBe("mirin (60ml)");
    expect(scaleBracketedEquivalent("(2 sticks) butter", "1", "2")).toBe("(2 sticks) butter");
  });

  it("uses the first number of a range", () => {
    expect(scaleBracketedEquivalent("(60ml) mirin", "1/4", "1-2")).toBe("(240ml) mirin");
  });
});

describe("stripBracketedEquivalent", () => {
  it("removes the bracket and its trailing space", () => {
    expect(stripBracketedEquivalent("(60ml) mirin")).toBe("mirin");
    expect(stripBracketedEquivalent("(120 g) flour")).toBe("flour");
    expect(stripBracketedEquivalent("mirin")).toBe("mirin");
  });
});
