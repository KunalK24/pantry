/** Store sections in the order most people walk a grocery store. */
export const aisles = ["Produce", "Meat & fish", "Dairy & eggs", "Bakery", "Pantry staples", "Spices & baking", "Frozen", "Drinks", "Other"] as const;
export type Aisle = (typeof aisles)[number];

// Checked in this order, so "frozen peas" lands in Frozen and "peanut butter" in Pantry staples, not Dairy.
const keywords: [Aisle, string[]][] = [
  ["Frozen", ["frozen", "ice cream", "popsicle"]],
  ["Spices & baking", [
    "spice", "cinnamon", "cumin", "paprika", "turmeric", "oregano", "thyme", "rosemary", "nutmeg", "cayenne", "chili powder",
    "curry powder", "pepper flakes", "peppercorn", "black pepper", "salt", "baking soda", "baking powder", "yeast", "vanilla",
    "flour", "sugar", "cocoa", "chocolate chip", "cornstarch", "bay leaf", "bay leaves",
  ]],
  // Before staples, so "coffee beans" is a drink rather than beans.
  ["Drinks", ["coffee", "tea", "juice", "soda", "sparkling water", "wine", "beer"]],
  ["Pantry staples", [
    "peanut butter", "almond butter", "rice", "pasta", "spaghetti", "noodle", "oats", "oatmeal", "cereal", "quinoa", "couscous",
    "lentil", "chickpea", "beans", "canned", "tomato paste", "tomato sauce", "passata", "stock", "broth", "oil", "vinegar",
    "soy sauce", "honey", "maple syrup", "jam", "mustard", "ketchup", "mayonnaise", "mayo", "salsa", "nuts", "almond", "walnut",
    "cashew", "pecan", "peanut", "seeds", "raisin", "crackers", "chips", "tortilla chip", "coconut milk",
  ]],
  ["Bakery", ["bread", "baguette", "bagel", "bun", "roll", "tortilla", "pita", "naan", "croissant", "muffin"]],
  ["Dairy & eggs", ["milk", "buttermilk", "butter", "cheese", "cheddar", "parmesan", "mozzarella", "feta", "yogurt", "yoghurt", "cream", "egg", "ghee"]],
  ["Meat & fish", [
    "chicken", "beef", "pork", "lamb", "turkey", "bacon", "sausage", "ham", "steak", "mince", "salmon", "tuna",
    "cod", "shrimp", "prawn", "fish", "tofu", "tempeh",
  ]],
  ["Produce", [
    "apple", "banana", "lemon", "lime", "orange", "berry", "berries", "grape", "melon", "mango", "pineapple", "peach", "pear",
    "avocado", "tomato", "potato", "onion", "shallot", "garlic", "ginger", "carrot", "celery", "cucumber", "zucchini", "squash",
    "pepper", "chili", "jalapeño", "jalapeno", "lettuce", "spinach", "kale", "cabbage", "broccoli", "cauliflower", "mushroom",
    "corn", "peas", "green bean", "asparagus", "herb", "basil", "parsley", "cilantro", "coriander", "mint", "dill", "scallion",
    "spring onion", "leek", "sweet potato", "beet", "radish", "salad", "eggplant", "aubergine",
  ]],
];

function matches(name: string, keyword: string) {
  // Whole words with an optional plural, so "egg" finds "eggs" but not "eggplant", and "tea" skips "teaspoon".
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z])${escaped}(s|es)?($|[^a-z])`, "u").test(name);
}

/** Guesses which store section an item is in from its name. Unknown names go to "Other". */
export function aisleFor(name: string): Aisle {
  const normalized = name.toLowerCase();
  for (const [aisle, words] of keywords) {
    if (words.some((word) => matches(normalized, word))) return aisle;
  }
  return "Other";
}
