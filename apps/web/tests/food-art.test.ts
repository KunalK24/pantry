import { describe, expect, it } from "vitest";

import { coverTone, coverTones, foodArtFor, recipeArt, shelfArt } from "@pantry/shared/food-art";

describe("food drawings", () => {
  it.each([
    ["Chicken stock", "jar"],
    ["Chicken thighs", "chicken"],
    ["Black pepper", "spice"],
    ["Red bell peppers", "pepper"],
    ["Canned tomatoes", "tomatoCan"],
    ["Cherry tomatoes", "tomatoes"],
    ["Peanut butter", "jar"],
    ["Butter", "butter"],
    ["Pretzels", "pretzel"],
    ["Roasted peanuts", "nuts"],
    ["Bananas", "banana"],
    ["Ribeye steak", "meat"],
    ["Chicken sausage", "sausage"],
    ["Cream cheese", "tub"],
    ["Greek yogurt", "tub"],
    ["Green beans", "peas"],
    ["Black beans", "beans"],
    ["Canned black beans", "can"],
    ["Chocolate milk", "milk"],
    ["Orange juice", "milk"],
    ["Corn tortillas", "tortillas"],
    ["Tortilla chips", "chips"],
    ["Strawberries", "strawberries"],
    ["Sweet potatoes", "sweetPotatoes"],
    ["Potatoes", "potatoes"],
    ["Rice vinegar", "bottle"],
    ["Rice noodles", "pasta"],
    ["Hamburger buns", "bread"],
    ["Garlic powder", "spice"],
    ["Kosher salt", "salt"],
    ["Limes", "limes"],
    ["Olive oil", "oil"],
    ["Kalamata olives", "jar"],
    ["Swiss chard", "greens"],
    ["Orange bell pepper", "pepper"],
    ["Pepper jack", "cheese"],
    ["Corn flakes", "flour"],
    ["Chocolate chips", "chocolate"],
    ["Salt and vinegar chips", "chips"],
    ["Chicken noodle soup", "can"],
    ["Pasta sauce", "jar"],
    // Fresh produce without its own drawing borrows the closest one.
    ["Celery", "greens"],
    ["Red cabbage", "greens"],
    ["Green onions", "greens"],
    ["Frozen vegetables", "greens"],
    ["Butternut squash", "carrots"],
    ["Spaghetti squash", "carrots"],
    ["Fresh ginger", "garlic"],
    ["Beets", "onion"],
    ["Pears", "apple"],
    // Things made from produce still do not look like it.
    ["Vegetable oil", "oil"],
    ["Vegetable broth", "jar"],
    ["Ginger ale", "bottle"],
    ["Celery salt", "salt"],
    ["Cherry tomatoes on the vine", "tomatoes"],
  ])("draws %s as %s", (name, art) => {
    expect(foodArtFor(name)).toBe(art);
  });

  it("matches whole words only", () => {
    expect(foodArtFor("Champagne")).toBeNull();
    expect(foodArtFor("Pineapple")).toBeNull();
    expect(foodArtFor("Beetle")).toBeNull();
  });

  it.each(["Carrot cake", "Apple pie", "Pumpkin seeds", "Brown sugar", "Corn starch", "Vanilla extract", "Rice cakes", "Dog food", "Tofu"])(
    "draws nothing in particular for %s, rather than the wrong food", (name) => {
      expect(foodArtFor(name)).toBeNull();
    });

  it("puts each drawing on a shelf once, with one plain bag last for unknown foods", () => {
    expect(shelfArt(["Eggs", "Mystery", "Egg whites", "Something else", "Milk"], 5)).toEqual(["eggs", "milk", "bag"]);
    expect(shelfArt(["Mystery"], 1)).toEqual(["bag"]);
    expect(shelfArt(["Eggs", "Milk", "Rice"], 2)).toEqual(["eggs", "milk"]);
  });

  it("shows up to two ingredients from a recipe name, in the order they are named", () => {
    expect(recipeArt("Potato Carrot Soup")).toEqual(["potatoes", "carrots"]);
    expect(recipeArt("Grandma's Special")).toEqual(["pot"]);
    expect(recipeArt("Peanut Butter Cookies")).toEqual(["jar", "cookies"]);
    expect(recipeArt("Lemon Cake")).toEqual(["lemons", "flour"]);
    expect(recipeArt("Roast Chicken and Potatoes")).toEqual(["chicken", "potatoes"]);
    expect(recipeArt("Beef Tacos")).toEqual(["meat", "tortillas"]);
  });

  it("keeps the same cover colour for a recipe", () => {
    expect(coverTone("recipe-1")).toBe(coverTone("recipe-1"));
    expect(coverTones).toContain(coverTone(""));
  });
});
