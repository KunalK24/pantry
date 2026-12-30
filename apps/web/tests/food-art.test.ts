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
    ["Orange juice", "juice"],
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
    ["Corn flakes", "cereal"],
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
    ["Ginger ale", "soda"],
    ["Celery salt", "salt"],
    ["Cherry tomatoes on the vine", "tomatoes"],
    // Snacks, drinks and desserts, including flavors and ingredients inside their names.
    ["Coke Zero", "soda"], ["Dr Pepper", "soda"], ["Root beer", "soda"], ["Sparkling water", "soda"], ["Baking soda", null],
    ["Water", "water"], ["Bottled water", "water"], ["Tuna in water", "fish"], ["Water chestnuts", null], ["Coconut water", null],
    ["Blue Gatorade", "sportsDrink"], ["Apple juice boxes", "juice"], ["Lemon juice", "bottle"], ["Apple cider", "juice"], ["Apple cider vinegar", "bottle"],
    ["Red wine", "wine"], ["Champagne", "wine"], ["Red wine vinegar", "bottle"], ["Shaoxing wine", "bottle"],
    ["Beer", "beer"], ["Pale ale", "beer"], ["Hard cider", "beer"], ["Vodka", "spirits"], ["Vodka sauce", "jar"], ["Bourbon biscuits", "cookies"],
    ["Cream soda", "soda"], ["Vanilla Coke", "soda"], ["Soda crackers", "crackers"], ["Honey Nut Cheerios", "cereal"], ["Cereal bars", "granolaBar"],
    ["Cinnamon raisin bagels", "bagel"], ["Peanut butter cookies", "cookies"], ["Cookie butter", "jar"], ["Oatmeal raisin cookies", "cookies"],
    ["Green tea", "tea"], ["Iced tea", null], ["Strawberry smoothie", "smoothie"],
    ["Strawberry ice cream", "iceCream"], ["Cookie dough ice cream", "iceCream"], ["Ice cream bars", "popsicle"], ["Popsicles", "popsicle"],
    ["Carrot cake", "cake"], ["Cheesecake", "cake"], ["Cake mix", null], ["Cake flour", "flour"], ["Crab cakes", null], ["Rice cakes", "riceCakes"],
    ["Cupcakes", "cupcake"], ["Blueberry muffins", "muffin"], ["English muffins", "bread"], ["Apple pie", "pie"], ["Pie crust", null],
    ["Glazed donuts", "donut"], ["Chocolate brownies", "brownie"], ["Croissants", "croissant"],
    ["Candy canes", "candy"], ["Candy bar", "chocolate"], ["Gummy bears", "gummies"], ["Fruit snacks", "gummies"], ["Chewing gum", null],
    ["Marshmallows", "marshmallows"], ["Chocolate pudding", "pudding"], ["Jello", "pudding"], ["Black pudding", null],
    ["Popcorn", "popcorn"], ["Popcorn kernels", null], ["Popcorn chicken", null], ["Peanut butter granola bars", "granolaBar"], ["Granola", "flour"],
    ["Beef jerky", "jerky"], ["Raisins", "raisins"], ["Raisin Bran", "cereal"], ["Raisin bread", "bread"],
    ["Frozen pepperoni pizza", "pizza"], ["Pizza sauce", "jar"], ["Pizza dough", null], ["Sweet potato fries", "fries"],
    ["Frozen waffles", "waffles"], ["Pancakes", "pancakes"], ["Pancake syrup", "jar"], ["Pancake mix", null],
    ["Bagels", "bagel"], ["Bagel chips", "chips"], ["Everything bagel seasoning", "spice"],
    ["Watermelon", "watermelon"], ["Pineapple", "pineapple"], ["Canned pineapple", "can"], ["Pineapple chunks in juice", "pineapple"],
  ])("draws %s as %s", (name, art) => {
    expect(foodArtFor(name)).toBe(art);
  });

  it("matches whole words only", () => {
    expect(foodArtFor("Hamper")).toBeNull();
    expect(foodArtFor("Ginseng")).toBeNull();
    expect(foodArtFor("Beetle")).toBeNull();
  });

  it.each(["Puff pastry", "Chicken nuggets", "Pumpkin seeds", "Brown sugar", "Corn starch", "Vanilla extract", "Dog food", "Tofu"])(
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
    expect(recipeArt("Lemon Cake")).toEqual(["lemons", "cake"]);
    expect(recipeArt("Pepperoni Pizza")).toEqual(["sausage", "pizza"]);
    expect(recipeArt("Crab Cakes")).toEqual(["pot"]);
    expect(recipeArt("Irish Soda Bread")).toEqual(["bread"]);
    expect(recipeArt("Roast Chicken and Potatoes")).toEqual(["chicken", "potatoes"]);
    expect(recipeArt("Beef Tacos")).toEqual(["meat", "tortillas"]);
  });

  it("keeps the same cover colour for a recipe", () => {
    expect(coverTone("recipe-1")).toBe(coverTone("recipe-1"));
    expect(coverTones).toContain(coverTone(""));
  });
});
