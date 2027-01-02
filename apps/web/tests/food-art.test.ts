import { describe, expect, it } from "vitest";

import { coverTone, coverTones, foodArtFor, recipeArt, shelfArt } from "@pantry/shared/food-art";

describe("food drawings", () => {
  it.each([
    ["Chicken stock", "broth"],
    ["Chicken thighs", "chicken"],
    ["Black pepper", "pepperShaker"],
    ["Red bell peppers", "redPepper"],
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
    ["Green beans", "greenBeans"],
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
    ["Garlic powder", "paleSpice"],
    ["Kosher salt", "salt"],
    ["Limes", "limes"],
    ["Olive oil", "oil"],
    ["Kalamata olives", "pickleJar"],
    ["Swiss chard", "greens"],
    ["Orange bell pepper", "pepper"],
    ["Pepper jack", "cheese"],
    ["Corn flakes", "cereal"],
    ["Chocolate chips", "chocolate"],
    ["Salt and vinegar chips", "chips"],
    ["Chicken noodle soup", "can"],
    ["Pasta sauce", "sauceJar"],
    // Fresh produce without its own drawing borrows the closest one.
    ["Celery root", "celery"],
    ["Nectarines", "peach"],
    ["Leeks", "greenOnions"],
    ["Frozen vegetables", "greens"],
    ["Parsnips", "carrots"],
    ["Spaghetti squash", "squash"],
    ["Turnips", "radishes"],
    ["Shallots", "onion"],
    ["Papaya", "mango"],
    ["Celery", "celery"], ["Asparagus", "asparagus"], ["Red cabbage", "cabbage"], ["Brussels sprouts", "cabbage"], ["Green onions", "greenOnions"], ["Scallions", "greenOnions"],
    ["Beets", "beets"], ["Beet greens", "greens"], ["Radishes", "radishes"], ["Zucchini", "zucchini"], ["Cucumbers", "cucumber"], ["Butternut squash", "squash"], ["Pumpkin", "pumpkin"],
    ["Fresh ginger", "ginger"], ["Yellow onions", "yellowOnion"], ["Red onions", "onion"], ["Green bell peppers", "greenPepper"], ["Yellow bell peppers", "pepper"],
    ["Pears", "pear"], ["Peaches", "peach"], ["Cherries", "cherries"], ["Plums", "plum"], ["Mangoes", "mango"], ["Kiwis", "kiwi"], ["Raspberries", "raspberries"], ["Coconut", "coconut"], ["Cantaloupe", "melon"],
    // Spices, and names that hold a spice's or a seed's word.
    ["Pepper", "pepperShaker"], ["Peppercorns", "pepperShaker"], ["Red pepper flakes", "spice"], ["Crushed red pepper", "spice"], ["Paprika", "spice"], ["Chili powder", "spice"],
    ["Turmeric", "goldSpice"], ["Curry powder", "goldSpice"], ["Cinnamon", "brownSpice"], ["Cinnamon sticks", "cinnamonSticks"], ["Cumin", "brownSpice"], ["Cloves", "brownSpice"],
    ["Garlic cloves", "garlic"], ["Cloves of garlic", "garlic"], ["Dried oregano", "driedHerbs"], ["Bay leaves", "driedHerbs"], ["Basil", "basil"], ["Pumpkin pie spice", "brownSpice"], ["Pumpkin pie", "pie"],
    ["Sesame seeds", "seeds"], ["Mustard seeds", "seeds"], ["Pumpkin seeds", "seeds"], ["Seedless grapes", "grapes"], ["Sesame seed oil", "oil"], ["Sunflower seed butter", "butter"],
    ["Poppy seed muffins", "muffin"], ["Sesame seed buns", "bread"], ["Red pepper hummus", "tub"], ["Red pepper jelly", "jam"], ["Roasted red peppers", "redPepper"], ["Green pepper", "greenPepper"],
    ["Fresh thyme", "basil"], ["Dried thyme", "driedHerbs"], ["Vanilla yogurt", "tub"], ["Vanilla", "vanilla"],
    // Each kind of jar, bottle and packet, rather than one that reads as peanut butter.
    ["Salsa", "sauceJar"], ["Spaghetti sauce", "sauceJar"], ["Alfredo sauce", "creamyJar"], ["Mayonnaise", "creamyJar"], ["Honey", "honey"], ["Maple syrup", "honey"], ["Strawberry jam", "jam"],
    ["Grape jelly", "jam"], ["Dijon mustard", "mustard"], ["Mustard powder", "goldSpice"], ["Honey mustard", "mustard"], ["Mustard greens", "greens"], ["Dill pickles", "pickleJar"], ["Hoisin sauce", "bottle"],
    ["Sugar", "sugar"], ["Brown sugar", "brownSugar"], ["Sugar snap peas", "peas"], ["Sugar cookies", "cookies"], ["Baking powder", "bakingPowder"], ["Cornstarch", "cornstarch"], ["Corn starch", "cornstarch"],
    ["Yeast", "yeast"], ["Cocoa powder", "cocoa"], ["Vanilla extract", "vanilla"], ["Vanilla ice cream", "iceCream"], ["Sprinkles", "sprinkles"],
    // Shellfish, tofu and fruits.
    ["Crab legs", "crab"], ["Lobster tails", "lobster"], ["Mussels", "clams"], ["Clam juice", "bottle"], ["Oyster sauce", "bottle"], ["Oyster mushrooms", "mushrooms"], ["Sea scallops", "scallops"], ["Scalloped potatoes", "potatoes"],
    ["Calamari", "squid"], ["Tofu", "tofu"], ["Pomegranate", "pomegranate"], ["Figs", "figs"], ["Fig jam", "jam"], ["Medjool dates", "dates"], ["Pomegranate juice", "juice"],
    // Made from the new produce, but no longer looking like it.
    ["Coconut milk", "milk"], ["Coconut oil", "oil"], ["Coconut flour", "flour"], ["Coconut aminos", "bottle"], ["Plum tomatoes", "tomatoes"], ["Plum sauce", "bottle"], ["Canned pumpkin", "can"],
    ["Mango chutney", "jar"], ["Peach yogurt", "tub"], ["Cherry pie", "pie"], ["Pickled beets", "pickleJar"], ["Pickled ginger", "pickleJar"],
    // Things made from produce still do not look like it.
    ["Vegetable oil", "oil"],
    ["Vegetable broth", "broth"],
    ["Ginger ale", "soda"],
    ["Celery salt", "salt"],
    ["Cherry tomatoes on the vine", "tomatoes"],
    // Snacks, drinks and desserts, including flavors and ingredients inside their names.
    ["Coke Zero", "soda"], ["Dr Pepper", "soda"], ["Root beer", "soda"], ["Sparkling water", "soda"], ["Baking soda", "bakingSoda"],
    ["Water", "water"], ["Bottled water", "water"], ["Tuna in water", "fish"], ["Water chestnuts", null], ["Coconut water", null],
    ["Blue Gatorade", "sportsDrink"], ["Apple juice boxes", "juice"], ["Lemon juice", "bottle"], ["Apple cider", "juice"], ["Apple cider vinegar", "bottle"],
    ["Red wine", "wine"], ["Champagne", "wine"], ["Red wine vinegar", "bottle"], ["Shaoxing wine", "bottle"],
    ["Beer", "beer"], ["Pale ale", "beer"], ["Hard cider", "beer"], ["Vodka", "spirits"], ["Vodka sauce", "sauceJar"], ["Bourbon biscuits", "cookies"],
    ["Cream soda", "soda"], ["Vanilla Coke", "soda"], ["Soda crackers", "crackers"], ["Honey Nut Cheerios", "cereal"], ["Cereal bars", "granolaBar"],
    ["Cinnamon raisin bagels", "bagel"], ["Peanut butter cookies", "cookies"], ["Cookie butter", "jar"], ["Oatmeal raisin cookies", "cookies"],
    ["Green tea", "tea"], ["Iced tea", null], ["Strawberry smoothie", "smoothie"],
    ["Strawberry ice cream", "iceCream"], ["Cookie dough ice cream", "iceCream"], ["Ice cream bars", "popsicle"], ["Popsicles", "popsicle"],
    ["Carrot cake", "cake"], ["Cheesecake", "cake"], ["Cake mix", "bakingMix"], ["Cake flour", "flour"], ["Crab cakes", null], ["Rice cakes", "riceCakes"],
    ["Cupcakes", "cupcake"], ["Blueberry muffins", "muffin"], ["English muffins", "bread"], ["Apple pie", "pie"], ["Pie crust", null],
    ["Glazed donuts", "donut"], ["Chocolate brownies", "brownie"], ["Croissants", "croissant"],
    ["Candy canes", "candy"], ["Candy bar", "chocolate"], ["Gummy bears", "gummies"], ["Fruit snacks", "gummies"], ["Chewing gum", null],
    ["Marshmallows", "marshmallows"], ["Chocolate pudding", "pudding"], ["Jello", "pudding"], ["Black pudding", null],
    ["Popcorn", "popcorn"], ["Popcorn kernels", null], ["Popcorn chicken", null], ["Peanut butter granola bars", "granolaBar"], ["Granola", "flour"],
    ["Beef jerky", "jerky"], ["Raisins", "raisins"], ["Raisin Bran", "cereal"], ["Raisin bread", "bread"],
    ["Frozen pepperoni pizza", "pizza"], ["Pizza sauce", "sauceJar"], ["Pizza dough", null], ["Sweet potato fries", "fries"],
    ["Frozen waffles", "waffles"], ["Pancakes", "pancakes"], ["Pancake syrup", "honey"], ["Pancake mix", "bakingMix"],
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

  it.each(["Puff pastry", "Chicken nuggets", "Almond extract", "Potato starch", "Dog food", "Tempeh"])(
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
    expect(recipeArt("Leftovers")).toEqual(["tub"]);
    expect(recipeArt("Left-over curry")).toEqual(["tub", "bowl"]);
    expect(recipeArt("Takeout")).toEqual(["bag"]);
    expect(recipeArt("Chinese take-away")).toEqual(["bag"]);
    expect(recipeArt("Canned food casserole")).toEqual(["pot"]);
    expect(recipeArt("Peanut Butter Cookies")).toEqual(["jar", "cookies"]);
    expect(recipeArt("Lemon Cake")).toEqual(["lemons", "cake"]);
    expect(recipeArt("Pepperoni Pizza")).toEqual(["sausage", "pizza"]);
    expect(recipeArt("Crab Cakes")).toEqual(["pot"]);
    expect(recipeArt("Irish Soda Bread")).toEqual(["bread"]);
    expect(recipeArt("Roast Chicken and Potatoes")).toEqual(["chicken", "potatoes"]);
    expect(recipeArt("Lemon Poppy Seed Muffins")).toEqual(["lemons", "seeds"]);
    expect(recipeArt("Beet and Goat Cheese Salad")).toEqual(["beets", "cheese"]);
    expect(recipeArt("Pumpkin Soup")).toEqual(["pumpkin", "bowl"]);
    expect(recipeArt("Beef Tacos")).toEqual(["meat", "tortillas"]);
  });

  it("keeps the same cover colour for a recipe", () => {
    expect(coverTone("recipe-1")).toBe(coverTone("recipe-1"));
    expect(coverTones).toContain(coverTone(""));
  });
});
