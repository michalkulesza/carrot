import { describe, expect, it } from "vitest";
import { applyFractionChip, isValidQuantity, parseRangedIngredient } from "../src/utils/ingredientUtils";
import { scaleIngredientQuantity } from "../src/utils/ingredientScaling";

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

describe("parseRangedIngredient", () => {
  it.each([
    ["1-2 tbsp oil", "1-2", "tbsp", "oil"],
    ["1.5-2,5 kg flour", "1.5-2,5", "kg", "flour"],
    ["½-⅝ kg chicken", "½-⅝", "kg", "chicken"],
    ["1½-2 tbsp oil", "1½-2", "tbsp", "oil"],
    ["1 ½ - 2 1/2 tbsp oil", "1 ½ - 2 1/2", "tbsp", "oil"],
    ["1/2–3/4 tsp salt", "1/2–3/4", "tsp", "salt"],
    ["1⁄2—1 tsp salt", "1⁄2—1", "tsp", "salt"],
    ["1 to 2 tbsp oil", "1 to 2", "tbsp", "oil"],
    ["1 TO 2 tbsp oil", "1 TO 2", "tbsp", "oil"],
    ["  1 1/2 to 2 cup milk ", "1 1/2 to 2", "cup", "milk"],
  ])("parses %j", (text, qty, unit, name) => {
    expect(parseRangedIngredient(text)).toEqual({ qty, unit, name });
  });

  it.each(["2-3 eggs", "2 tbsp oil", "", "tbsp oil", "1- tbsp oil"])("returns null for %j", (text) => {
    expect(parseRangedIngredient(text)).toBeNull();
  });

  it("keeps the amount out of the name after scaling a ranged ingredient", () => {
    const scaled = scaleIngredientQuantity("1-1.2 kg (2-2.5lb) chicken thighs", 0.5);
    const parsed = parseRangedIngredient(scaled);

    expect(parsed).not.toBeNull();
    expect(parsed?.unit).toBe("kg");
    expect(parsed?.qty).toMatch(/^[\d½¼¾⅓⅔⅛⅜⅝⅞./ ]+-[\d½¼¾⅓⅔⅛⅜⅝⅞./ ]+$/);
    expect(parsed?.name).toMatch(/^\(/);
    expect(parsed?.name).toContain("chicken thighs");
  });
});

describe("scaleIngredientQuantity per-piece weights", () => {
  it.each([
    [
      "1-1.2 kg (2-2.5lb) thighs (4-5 pieces), ~220-250g / 7 – 8 oz each (Note 1)",
      "½-0.6 kg (1-1¼lb) thighs (2-2½ pieces), ~220-250g / 7 – 8 oz each (Note 1)",
    ],
    ["4 chicken thighs, 200g / 7 oz each", "2 chicken thighs, 200g / 7 oz each"],
    ["4 thighs (200g / 7 oz each)", "2 thighs (200g / 7 oz each)"],
    ["4 thighs (200g / 7oz) each", "2 thighs (200g / 7oz) each"],
    ["4 thighs, 200g (7 oz) each", "2 thighs, 200g (7 oz) each"],
    ["4 thighs, 200g / 7 oz per piece", "2 thighs, 200g / 7 oz per piece"],
    ["4 x 200g / 7 oz thighs", "2 x 200g / 7 oz thighs"],
    ["1 kg / 2 lb potatoes", "½ kg / 1 lb potatoes"],
    ["potatoes, 500g / 1 lb", "potatoes, 250g / ½ lb"],
    ["1 kg / 2 lb thighs, 200g / 7 oz each", "½ kg / 1 lb thighs, 200g / 7 oz each"],
    ["1 kg / 2 lb thighs (200g each)", "½ kg / 1 lb thighs (200g each)"],
  ])("scales %j by 0.5", (input, expected) => {
    expect(scaleIngredientQuantity(input, 0.5)).toBe(expected);
  });

  it("returns the input unchanged at scale 1", () => {
    const input = "1 kg / 2 lb thighs, 200g / 7 oz each";

    expect(scaleIngredientQuantity(input, 1)).toBe(input);
  });
});

describe("scaleIngredientQuantity bracketed per-piece amounts", () => {
  it.each([
    ["2 x 400g (14 oz) tins", "1 x 400g (14 oz) tins", "4 x 400g (14 oz) tins"],
    ["2 x 400g (800g) tins", "1 x 400g (400g) tins", "4 x 400g (1600g) tins"],
    ["2 x 400g (240g drained) tins", "1 x 400g (120g drained) tins", "4 x 400g (480g drained) tins"],
    ["1 x 400g (14 oz) tin", "½ x 400g (14 oz) tin", "2 x 400g (14 oz) tin"],
    ["2 x 400g (28 oz) tins", "1 x 400g (14 oz) tins", "4 x 400g (56 oz) tins"],
    ["2 x 500g (1 lb) packs", "1 x 500g (1 lb) packs", "4 x 500g (1 lb) packs"],
    ["2 x 400ml (14 oz) cans", "1 x 400ml (14 oz) cans", "4 x 400ml (14 oz) cans"],
    ["2 x 200-250g (7-9 oz) steaks", "1 x 200-250g (7-9 oz) steaks", "4 x 200-250g (7-9 oz) steaks"],
    ["2 x 400g (14 oz / 0.4 kg) tins", "1 x 400g (14 oz / 0.4 kg) tins", "4 x 400g (14 oz / 0.4 kg) tins"],
    ["2 × 400g (14oz) tins", "1 × 400g (14oz) tins", "4 × 400g (14oz) tins"],
    ["1 kg (2 lb) potatoes", "½ kg (1 lb) potatoes", "2 kg (4 lb) potatoes"],
  ])("scales %j", (input, half, double) => {
    expect(scaleIngredientQuantity(input, 0.5)).toBe(half);
    expect(scaleIngredientQuantity(input, 2)).toBe(double);
  });
});
