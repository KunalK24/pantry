import type { PantryLocation } from "./pantry";

/**
 * Everyday foods to offer while someone types a pantry item, by where they are usually kept.
 * Each is a name to save, then any other names that should find it. List what people buy, not how a recipe
 * prepares it: "Garlic", never "Garlic, Minced".
 */
const foods = {
  Fridge: `
    Milk, Whole Milk, 2% Milk|reduced fat milk, 1% Milk|low fat milk, Skim Milk|nonfat milk|fat free milk, Lactose-Free Milk, Chocolate Milk,
    Almond Milk, Oat Milk, Soy Milk, Buttermilk, Half And Half|half & half, Heavy Cream|whipping cream|heavy whipping cream|double cream,
    Coffee Creamer, Whipped Cream, Sour Cream, Crème Fraîche, Yogurt|yoghurt|plain yogurt, Greek Yogurt|greek yoghurt, Vanilla Yogurt, Kefir,
    Butter, Unsalted Butter, Salted Butter, Margarine, Eggs, Egg Whites,
    Cheddar Cheese, Sharp Cheddar, Mozzarella Cheese, Fresh Mozzarella, Parmesan Cheese|parmigiano reggiano, Pecorino Romano, Feta Cheese,
    Goat Cheese|chevre, Cream Cheese, Cottage Cheese, Ricotta Cheese, Mascarpone, Swiss Cheese, Provolone Cheese, Gouda Cheese, Brie Cheese,
    Blue Cheese|gorgonzola, Monterey Jack Cheese, Pepper Jack Cheese, American Cheese, Gruyère Cheese, Halloumi Cheese, Cotija Cheese,
    String Cheese, Shredded Cheese|mexican blend cheese, Paneer, Queso Fresco,

    Chicken|whole chicken, Chicken Breasts, Chicken Thighs, Chicken Wings, Chicken Drumsticks|chicken legs, Chicken Tenders, Ground Chicken|minced chicken,
    Rotisserie Chicken, Turkey, Turkey Breast, Ground Turkey|minced turkey, Deli Turkey|sliced turkey, Duck,
    Beef, Ground Beef|minced beef|hamburger meat, Steak, Sirloin Steak, Ribeye Steak, Flank Steak, Skirt Steak, Chuck Roast|pot roast, Stew Beef|beef stew meat,
    Beef Brisket, Beef Short Ribs, Corned Beef, Roast Beef,
    Pork, Pork Chops, Pork Tenderloin, Pork Shoulder|pork butt, Pork Belly, Pork Ribs|spare ribs|baby back ribs, Ground Pork|minced pork,
    Bacon, Turkey Bacon, Pancetta, Prosciutto, Ham, Sausage, Italian Sausage, Breakfast Sausage, Chorizo, Bratwurst, Hot Dogs|frankfurters, Salami, Pepperoni,
    Lamb, Ground Lamb|minced lamb, Lamb Chops,
    Salmon|salmon fillets, Smoked Salmon|lox, Tuna Steaks, Cod, Tilapia, Halibut, Trout, Sea Bass, Shrimp|prawns, Scallops, Crab, Lobster, Mussels, Clams, Squid|calamari,
    Tofu, Extra Firm Tofu, Silken Tofu, Tempeh, Seitan,

    Apples, Strawberries, Blueberries, Raspberries, Blackberries, Cherries, Grapes, Oranges, Clementines|mandarins|tangerines|cuties, Grapefruit,
    Lemons, Limes, Pears, Plums, Kiwis|kiwifruit, Pomegranate, Figs, Cranberries,
    Lettuce, Romaine Lettuce, Iceberg Lettuce, Spinach, Baby Spinach, Kale, Arugula|rocket, Mixed Greens|salad mix|spring mix|mixed salad greens,
    Collard Greens, Swiss Chard, Bok Choy|pak choi, Cabbage|green cabbage, Red Cabbage|purple cabbage, Napa Cabbage, Brussels Sprouts, Broccoli, Broccolini, Cauliflower,
    Carrots, Baby Carrots, Celery, Cucumbers, Zucchini|courgette, Yellow Squash|summer squash, Eggplant|aubergine, Bell Peppers|capsicum, Red Bell Peppers, Green Bell Peppers,
    Yellow Bell Peppers, Jalapeños, Serrano Peppers, Poblano Peppers, Habanero Peppers, Thai Chilies, Mushrooms|white mushrooms|button mushrooms,
    Cremini Mushrooms|baby bella mushrooms, Portobello Mushrooms, Shiitake Mushrooms, Asparagus, Green Beans|string beans|french beans, Snow Peas,
    Snap Peas|sugar snap peas, Corn On The Cob|ears of corn, Artichokes, Leeks, Green Onions|scallions|spring onions, Radishes, Beets|beetroot, Turnips, Parsnips, Fennel,
    Okra, Bean Sprouts, Coleslaw Mix, Ginger|ginger root, Lemongrass,
    Basil, Cilantro|coriander leaves, Parsley, Mint, Dill, Rosemary, Thyme, Sage, Chives,

    Hummus, Guacamole, Kimchi, Sauerkraut, Pickles|gherkins, Miso Paste, Fresh Pasta, Tortellini, Gnocchi, Pizza Dough, Pie Crust,
    Orange Juice, Kombucha, Cold Brew Coffee|iced coffee
  `,
  Freezer: `
    Frozen Peas, Frozen Corn, Frozen Spinach, Frozen Broccoli, Frozen Mixed Vegetables|frozen vegetables, Frozen Green Beans, Frozen Stir-Fry Vegetables,
    Frozen Cauliflower Rice, Edamame, Frozen Berries|frozen mixed berries, Frozen Strawberries, Frozen Blueberries, Frozen Mango, Frozen Fruit, Frozen Bananas,
    Frozen Shrimp|frozen prawns, Frozen Fish, Fish Sticks|fish fingers, Chicken Nuggets, Frozen Chicken, Frozen Meatballs, Veggie Burgers,
    Frozen Pizza, French Fries|frozen fries, Hash Browns, Tater Tots, Frozen Dumplings|potstickers|gyoza, Frozen Burritos, Frozen Waffles,
    Puff Pastry, Phyllo Dough|filo, Ice Cream, Sorbet, Popsicles|ice lollies, Ice|ice cubes
  `,
  Pantry: `
    Bananas, Avocados, Mangoes, Pineapple, Peaches, Nectarines, Apricots, Papaya, Plantains, Cantaloupe, Honeydew Melon, Watermelon, Coconut,
    Tomatoes, Cherry Tomatoes, Grape Tomatoes, Roma Tomatoes|plum tomatoes, Potatoes, Russet Potatoes|baking potatoes, Red Potatoes, Yukon Gold Potatoes|gold potatoes, Sweet Potatoes|yams,
    Onions, Yellow Onions, Red Onions, White Onions, Sweet Onions|vidalia onions, Pearl Onions, Shallots, Garlic, Butternut Squash, Acorn Squash, Spaghetti Squash, Pumpkin,

    Bread|sliced bread|sandwich bread, White Bread, Whole Wheat Bread|wholemeal bread, Sourdough Bread, Rye Bread, Baguette|french bread, Ciabatta, Bagels, English Muffins, Croissants,
    Hamburger Buns|burger buns, Hot Dog Buns, Dinner Rolls, Naan, Pita Bread|pitas, Tortillas, Flour Tortillas, Corn Tortillas, Taco Shells,

    Rice, White Rice, Brown Rice, Basmati Rice, Jasmine Rice, Arborio Rice|risotto rice, Sushi Rice, Wild Rice, Quinoa, Couscous, Bulgur, Farro, Barley, Polenta, Grits, Cornmeal,
    Oats, Rolled Oats|old fashioned oats, Quick Oats|instant oats, Steel Cut Oats, Oatmeal, Granola, Cereal|breakfast cereal, Cornflakes,
    Pasta, Spaghetti, Penne, Fettuccine, Linguine, Rigatoni, Fusilli|rotini, Macaroni|elbow pasta, Angel Hair Pasta, Orzo, Lasagna Noodles, Egg Noodles,
    Ramen Noodles|instant noodles, Rice Noodles, Udon Noodles, Soba Noodles, Mac And Cheese|macaroni and cheese,

    Black Beans, Kidney Beans, Pinto Beans, Cannellini Beans|white beans, Navy Beans, Refried Beans, Baked Beans, Chickpeas|garbanzo beans, Lentils, Red Lentils, Green Lentils, Split Peas,
    Canned Tomatoes, Diced Tomatoes, Crushed Tomatoes, Tomato Sauce|passata, Tomato Paste|tomato puree, Sun-Dried Tomatoes, Canned Corn, Canned Tuna|tinned tuna,
    Canned Salmon, Canned Chicken, Sardines, Anchovies, Coconut Milk, Coconut Cream, Canned Pumpkin|pumpkin puree, Canned Pineapple, Water Chestnuts, Green Chiles,
    Chipotle Peppers In Adobo|chipotles in adobo, Roasted Red Peppers, Artichoke Hearts, Olives, Black Olives, Green Olives|castelvetrano olives, Kalamata Olives, Capers,
    Chicken Broth|chicken stock, Beef Broth|beef stock, Vegetable Broth|vegetable stock, Bone Broth, Bouillon Cubes|stock cubes, Chicken Noodle Soup, Tomato Soup, Cream Of Mushroom Soup,

    Olive Oil, Extra Virgin Olive Oil|evoo, Vegetable Oil, Canola Oil|rapeseed oil, Avocado Oil, Coconut Oil, Sesame Oil, Peanut Oil, Sunflower Oil, Cooking Spray, Ghee,
    White Vinegar|distilled vinegar, Apple Cider Vinegar, Balsamic Vinegar, Red Wine Vinegar, White Wine Vinegar, Rice Vinegar,
    Soy Sauce, Tamari, Fish Sauce, Oyster Sauce, Hoisin Sauce, Teriyaki Sauce, Worcestershire Sauce, Hot Sauce, Sriracha, Gochujang, Sambal Oelek, Chili Crisp, Chili Oil,
    Ketchup, Mustard|yellow mustard, Dijon Mustard, Mayonnaise|mayo, Barbecue Sauce|bbq sauce, Ranch Dressing, Italian Dressing, Caesar Dressing, Salsa, Enchilada Sauce,
    Pasta Sauce|marinara|spaghetti sauce, Alfredo Sauce, Pesto, Curry Paste, Tahini, Cooking Wine,
    Peanut Butter, Almond Butter, Nutella|chocolate hazelnut spread, Jam|jelly|preserves, Strawberry Jam, Grape Jelly, Honey, Maple Syrup, Pancake Syrup, Agave Syrup|agave nectar, Molasses,

    Flour|all purpose flour|plain flour, Bread Flour, Whole Wheat Flour|wholemeal flour, Almond Flour, Coconut Flour, Self-Rising Flour|self raising flour, Masa Harina,
    Sugar|granulated sugar|white sugar, Brown Sugar|light brown sugar, Dark Brown Sugar, Powdered Sugar|confectioners sugar|icing sugar, Stevia,
    Baking Powder, Baking Soda|bicarbonate of soda, Yeast|active dry yeast, Cornstarch|corn starch|cornflour, Cocoa Powder, Chocolate Chips, Dark Chocolate, White Chocolate,
    Vanilla Extract|vanilla, Gelatin, Sprinkles, Marshmallows, Pancake Mix, Cake Mix, Brownie Mix, Sweetened Condensed Milk|condensed milk, Evaporated Milk, Powdered Milk|milk powder,
    Breadcrumbs|bread crumbs, Panko Breadcrumbs|panko, Croutons, Shredded Coconut|desiccated coconut, Protein Powder,

    Salt|table salt, Kosher Salt, Sea Salt, Black Pepper|pepper|ground pepper, Peppercorns, White Pepper, Garlic Powder, Garlic Salt, Onion Powder, Paprika, Smoked Paprika, Cumin|ground cumin, Chili Powder,
    Cayenne Pepper, Red Pepper Flakes|crushed red pepper|chili flakes, Oregano|dried oregano, Dried Basil, Dried Thyme, Dried Rosemary, Dried Parsley, Dried Dill, Bay Leaves, Italian Seasoning,
    Taco Seasoning, Everything Bagel Seasoning, Old Bay Seasoning, Curry Powder, Garam Masala, Turmeric, Ground Coriander, Coriander Seeds, Ground Ginger, Cinnamon|ground cinnamon,
    Cinnamon Sticks, Nutmeg, Cloves, Allspice, Cardamom, Star Anise, Fennel Seeds, Mustard Seeds, Cumin Seeds, Saffron, Pumpkin Pie Spice, Sesame Seeds, Poppy Seeds,

    Almonds, Walnuts, Pecans, Cashews, Peanuts, Pistachios, Hazelnuts, Macadamia Nuts, Pine Nuts, Mixed Nuts, Sunflower Seeds, Pumpkin Seeds|pepitas, Chia Seeds, Flaxseed|linseed, Hemp Seeds,
    Raisins|sultanas, Dried Cranberries|craisins, Dried Apricots, Dates|medjool dates, Prunes, Trail Mix,
    Crackers, Graham Crackers, Rice Cakes, Pretzels, Popcorn, Potato Chips|crisps, Tortilla Chips, Pita Chips, Granola Bars, Protein Bars, Cookies|biscuits, Beef Jerky, Applesauce|apple sauce,
    Seaweed|nori,

    Coffee, Coffee Beans, Ground Coffee, Instant Coffee, Tea|tea bags, Green Tea, Black Tea, Chamomile Tea, Matcha, Hot Chocolate Mix|hot cocoa, Water|bottled water,
    Sparkling Water|seltzer, Coconut Water, Soda|cola, Ginger Ale, Tonic Water, Lemonade, Apple Juice, Cranberry Juice, Lemon Juice, Lime Juice, Sports Drinks|electrolyte drinks,
    Red Wine, White Wine, Beer
  `,
} satisfies Partial<Record<PantryLocation, string>>;

export type BankIngredient = { name: string; otherNames: string[]; location: PantryLocation };

const readFoods = (list: string, location: PantryLocation): BankIngredient[] =>
  list.split(",").map((entry) => entry.trim()).filter(Boolean).map((entry) => {
    const [name, ...otherNames] = entry.split("|");
    return { name, otherNames, location };
  });

export const ingredientBank: readonly BankIngredient[] = [
  ...readFoods(foods.Fridge, "Fridge"), ...readFoods(foods.Freezer, "Freezer"), ...readFoods(foods.Pantry, "Pantry"),
];

/** Small letters without accents or punctuation, so "jalapeno" finds "Jalapeños". */
function plainText(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/['’]/gu, "").replace(/[^\p{L}\p{N}%]+/gu, " ").trim();
}

function singular(word: string): string {
  if (word.length < 4 || !word.endsWith("s") || /(?:ss|us|is)$/u.test(word)) return word;
  if (word.endsWith("ies")) return `${word.slice(0, -3)}y`;
  return word.replace(/(?<=ch|sh|x|ss|o)es$|s$/u, "");
}

/** The same for "Egg", "eggs" and "EGGS". */
const nameKey = (name: string) => plainText(name).split(" ").map(singular).join(" ");

const bankByKey = new Map(ingredientBank.flatMap((food) => [food.name, ...food.otherNames].map((name) => [nameKey(name), food] as const)));

/** The bank's entry for a name typed in full, by any of its names. */
export function findBankIngredient(name: string): BankIngredient | null {
  return bankByKey.get(nameKey(name)) ?? null;
}

export type IngredientSuggestion = {
  name: string;
  /** The other name that matched, such as "scallions" for Green Onions. Null when the name itself did. */
  matchedName: string | null;
  isInPantry: boolean;
};

type Searchable = { name: string; isInPantry: boolean; texts: { text: string; otherName: string | null }[] };

const bankSearch = ingredientBank.map((food) => ({
  food,
  texts: [{ text: plainText(food.name), otherName: null }, ...food.otherNames.map((otherName) => ({ text: plainText(otherName), otherName }))],
}));

/** How well a name fits what was typed: lower is better, and null does not fit. */
function matchRank(text: string, typed: string): number | null {
  if (text === typed) return 0;
  if (text.startsWith(typed)) return 1;
  const words = text.split(" ");
  return typed.split(" ").every((part) => words.some((word) => word.startsWith(part))) ? 2 : null;
}

/**
 * Foods to offer for what someone has typed so far. `pantryNames` are the items they have now. Those the bank knows are
 * marked, and the rest, such as a favourite brand, are offered as they wrote them.
 */
export function suggestIngredients(typed: string, pantryNames: readonly string[], limit: number): IngredientSuggestion[] {
  const plain = plainText(typed);
  if (!plain) return [];
  // "red onion" and "red onions" should both find Red Onions, and "garlics" Garlic.
  const wordings = [...new Set([plain, nameKey(typed)])];

  const ownFoods = new Map<string, string>();
  const inPantry = new Set<BankIngredient>();
  for (const name of pantryNames) {
    const known = findBankIngredient(name);
    if (known) inPantry.add(known);
    else ownFoods.set(nameKey(name), name);
  }
  const searchable: Searchable[] = [
    ...[...ownFoods.values()].map((name) => ({ name, isInPantry: true, texts: [{ text: plainText(name), otherName: null }] })),
    ...bankSearch.map(({ food, texts }) => ({ name: food.name, isInPantry: inPantry.has(food), texts })),
  ];

  return searchable.flatMap(({ name, isInPantry, texts }) => {
    const matches = texts.flatMap(({ text, otherName }) => wordings.flatMap((wording) => {
      const rank = matchRank(text, wording);
      // An exact other name beats a longer main name, but otherwise main names come first.
      return rank === null ? [] : [{ otherName, rank: rank * 2 + (otherName ? 1 : 0) }];
    }));
    if (!matches.length) return [];
    const best = matches.reduce((left, right) => right.rank < left.rank ? right : left);
    return [{ name, matchedName: best.otherName, isInPantry, rank: best.rank, words: name.split(" ").length }];
  })
    // Plain foods come before their kinds: Milk, then Whole Milk.
    .sort((left, right) => left.rank - right.rank || left.words - right.words || left.name.localeCompare(right.name))
    .slice(0, limit)
    .map(({ name, matchedName, isInPantry }) => ({ name, matchedName, isInPantry }));
}

export function isIngredientNamesResponse(value: unknown): value is { names: string[] } {
  return typeof value === "object" && value !== null && "names" in value && Array.isArray(value.names) &&
    value.names.every((name) => typeof name === "string");
}
