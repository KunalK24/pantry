import { describe, expect, it } from "vitest";

import { identifyIngredient } from "@/lib/ingredient-identity";

const nameOf = (name: string, unit?: string) => identifyIngredient(name, unit).normalizedName;

describe("identifyIngredient", () => {
  it.each([
    ["Kosher Salt", ["Kosher Salt For Chicken", "Kosher Salt To Taste", "kosher salt, plus more for serving", "Coarse kosher salt"]],
    ["Cilantro", ["Finely Chopped Cilantro For Relish", "Cilantro, Torn Into Sprigs", "Fresh Cilantro, To Garnish", "cilantro leaves"]],
    ["Vegetable Oil", ["Vegetable Oil (for Grill)", "Vegetable Oil, Or Cooking Spray", "Vegetable Oil Or Cooking Spray, For Greasing", "Neutral Oil"]],
    ["White Distilled Vinegar", ["White Distilled Vinegar For Relish", "distilled white vinegar"]],
    ["Garlic", ["Garlic Cloves, Finely Grated", "garlic clove", "Garlic, Grated For Mayo", "3 large garlic cloves", "minced garlic"]],
    ["Lime", ["Limes", "large limes, halved"]],
    ["Lime Juice", ["Fresh Lime Juice", "freshly squeezed lime juice"]],
    ["Jalapeño Peppers", ["Jalapeno", "jalapeño, seeded and minced"]],
    ["Green Onion", ["Scallions (about 6), Thinly Sliced Into Matchsticks", "green-onion", "spring onions"]],
    ["Black Pepper", ["Pepper", "freshly cracked black pepper", "Ground black pepper"]],
    ["Eggs", ["egg", "large eggs, beaten"]],
    ["Tomatoes", ["tomato", "ripe tomatoes, chopped"]],
    ["Extra-Virgin Olive Oil", ["extra virgin olive oil", "EVOO"]],
    ["All-Purpose Flour", ["flour", "all purpose flour"]],
    ["Boneless, Skinless Chicken Thighs", ["boneless skinless chicken thighs, trimmed"]],
    ["Canned tomatoes", ["tomatoes, canned", "tomato (canned)"]],
    ["Shrimp", ["peeled and deveined shrimp", "shrimp, peeled and deveined"]],
    ["Avocado", ["Whole Medium Avocado"]],
    ["Ribeye", ["Ribeye, Or Thinly Sliced Shabu-Shabu Beef *see Note*"]],
  ])("reads other wordings of %s as the same ingredient", (name, others) => {
    expect(others.map((other) => [other, nameOf(other)])).toEqual(others.map((other) => [other, nameOf(name)]));
  });

  it.each([
    ["Red Onion", "White Onion"],
    ["Bell Peppers", "Black Pepper"],
    ["Peppers", "Pepper"],
    ["Olive Oil", "Extra Virgin Olive Oil"],
    ["Garlic", "Garlic Powder"],
    ["Lime", "Lime Juice"],
    ["Sesame Oil", "Sesame Seeds"],
    ["Tomatoes", "Canned Tomatoes"],
    ["Chicken Thighs, Bone-In", "Boneless Chicken Thighs"],
    ["Dried Basil", "Fresh Basil"],
    ["Unsalted Butter", "Salted Butter"],
    ["Fresh Mozzarella", "Mozzarella"],
    ["Peas", "Frozen Peas"],
    ["Water Chestnuts", "Water"],
    ["Corn", "Cornstarch"],
    ["Brown Sugar", "Dark Brown Sugar"],
  ])("keeps %s apart from %s", (left, right) => {
    expect(nameOf(left)).not.toBe(nameOf(right));
  });

  it.each([
    ["red or yellow onion", "Red Onion"],
    ["low-sodium chicken or vegetable stock", "Low-Sodium Chicken Stock"],
    ["butter or olive oil", "Butter"],
    ["fresh or frozen blueberries", "Blueberries"],
    ["Quesillo (or Oaxaca) Cheese", "Quesillo Cheese"],
  ])("takes the first choice of %j", (name, expected) => {
    expect(identifyIngredient(name).displayName).toBe(expected);
  });

  it.each([
    ["Red Fresno chillies, finely chopped", "Red Fresno Chillies"],
    ["guanciale, cut into 1/8 inch (3mm) cubes", "Guanciale"],
    ["freshly grated Parmigiano Reggiano", "Parmigiano Reggiano"],
    ["Flat-Cut Beef Brisket, Fat Trimmed To ¼\" Thick", "Flat-Cut Beef Brisket"],
    ["Strawberry Jam (about 1 Jar—we Used St. Dalfour Jam)", "Strawberry Jam"],
    ["beans, low sodium", "Beans, Low Sodium"],
    ["rib eye steak", "Rib Eye Steak"],
    ["half and half", "Half And Half"],
    ["Bay leaves", "Bay Leaves"],
    ["chopped", "Chopped"],
  ])("shows %j as %j", (name, expected) => {
    expect(identifyIngredient(name).displayName).toBe(expected);
  });

  it.each([
    ["Garlic Cloves, Finely Grated", "Garlic", "clove"],
    ["Sticks Salted Butter (softened)", "Salted Butter", "stick"],
    ["thyme sprigs", "Thyme", "sprig"],
    ["celery stalks, diced", "Celery", "stalk"],
    ["head of cabbage", "Cabbage", "head"],
    ["ground cloves", "Ground Cloves", null],
  ])("finds the unit in %j", (name, displayName, unitInName) => {
    expect(identifyIngredient(name)).toMatchObject({ displayName, unitInName });
  });

  it("reads its own display name as the same ingredient", () => {
    for (const name of ["Scallions", "tomatoes, canned", "Jalapeño Peppers", "Boneless, Skinless Chicken Thighs", "limes"]) {
      expect(nameOf(identifyIngredient(name).displayName)).toBe(nameOf(name));
    }
  });
});
