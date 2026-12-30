/** Store sections in the order most people walk a grocery store. */
export const aisles = ["Produce", "Meat & fish", "Dairy & eggs", "Bakery", "Pantry staples", "Spices & baking", "Frozen", "Drinks", "Other"] as const;
export type Aisle = (typeof aisles)[number];

// Checked in this order, so "frozen peas" lands in Frozen and "peanut butter" in Pantry staples, not Dairy.
const keywords: [Aisle, string[]][] = [
  ["Frozen", ["frozen", "ice cream", "popsicle"]],
  // Names that contain another section's word, such as the "garlic" in "garlic powder".
  ["Spices & baking", [
    "garlic powder", "onion powder", "ground ginger", "ground coriander", "white pepper", "red pepper flake", "allspice",
    "cardamom", "seasoning", "dried basil", "dried parsley", "dried dill", "dried mint",
  ]],
  ["Pantry staples", [
    "vinegar", "fish sauce", "oyster sauce", "hot sauce", "worcestershire", "cooking wine", "shaoxing", "in adobo",
    "breadcrumb", "bread crumb", "panko", "sriracha", "gochujang", "hoisin", "tahini",
  ]],
  ["Bakery", ["flour tortilla", "corn tortilla"]],
  ["Dairy & eggs", ["almond milk", "oat milk", "soy milk", "pepper jack", "half and half"]],
  ["Produce", ["lime juice", "lemon juice", "green bean", "snap pea", "lettuce"]],
  ["Spices & baking", [
    "spice", "cinnamon", "cumin", "paprika", "turmeric", "oregano", "thyme", "rosemary", "nutmeg", "cayenne", "chili powder",
    "curry powder", "pepper flakes", "peppercorn", "black pepper", "salt", "baking soda", "baking powder", "yeast", "vanilla",
    "flour", "sugar", "cocoa", "chocolate chip", "cornstarch", "bay leaf", "bay leaves",
  ]],
  // Before staples, so "coffee beans" is a drink rather than beans.
  ["Drinks", ["coffee", "tea", "juice", "soda", "sparkling water", "wine", "beer"]],
  ["Pantry staples", [
    "peanut butter", "almond butter", "rice", "pasta", "spaghetti", "noodle", "oats", "oatmeal", "cereal", "quinoa", "couscous",
    "oat", "lentil", "chickpea", "beans", "canned", "tomato paste", "tomato sauce", "passata", "stock", "broth", "oil", "vinegar",
    "soy sauce", "honey", "maple syrup", "jam", "mustard", "ketchup", "mayonnaise", "mayo", "salsa", "nuts", "sesame seed", "almond", "walnut",
    "cashew", "pecan", "peanut", "seeds", "raisin", "crackers", "chips", "tortilla chip", "coconut milk",
  ]],
  ["Bakery", ["bread", "baguette", "bagel", "bun", "roll", "tortilla", "pita", "naan", "croissant", "muffin"]],
  ["Dairy & eggs", ["milk", "buttermilk", "butter", "cheese", "cheddar", "parmesan", "mozzarella", "feta", "ricotta", "monterey jack", "gruyere", "provolone", "parmigiano", "pecorino", "cotija", "yogurt", "yoghurt", "cream", "egg", "ghee"]],
  ["Meat & fish", [
    "chicken", "beef", "pork", "lamb", "turkey", "brisket", "bacon", "sausage", "ham", "steak", "mince", "salmon", "tuna",
    "cod", "shrimp", "prawn", "fish", "tofu", "tempeh",
  ]],
  ["Produce", [
    "apple", "banana", "lemon", "lime", "orange", "berry", "berries", "strawberry", "strawberries", "blueberry", "blueberries",
    "raspberry", "raspberries", "blackberry", "blackberries", "grape", "melon", "watermelon", "mango", "pineapple", "peach", "pear",
    "avocado", "tomato", "potato", "onion", "shallot", "garlic", "ginger", "carrot", "celery", "cucumber", "zucchini", "squash",
    "pepper", "chili", "jalapeño", "jalapeno", "lettuce", "spinach", "kale", "cabbage", "broccoli", "cauliflower", "mushroom",
    "corn", "peas", "green bean", "asparagus", "herb", "basil", "parsley", "cilantro", "coriander", "mint", "dill", "scallion",
    "spring onion", "leek", "sweet potato", "beet", "radish", "salad", "eggplant", "aubergine",
  ]],
];

export function hasKeyword(name: string, keyword: string): boolean {
  // Whole words with an optional plural, so "egg" finds "eggs" but not "eggplant", and "tea" skips "teaspoon".
  const escaped = keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z])${escaped}(s|es)?($|[^a-z])`, "u").test(name);
}

/** Guesses which store section an item is in from its name. Unknown names go to "Other". */
export function aisleFor(name: string): Aisle {
  const normalized = name.trim().toLowerCase();
  // On its own this is the seasoning, while "red pepper" and "serrano pepper" are produce.
  if (normalized === "pepper") return "Spices & baking";
  for (const [aisle, words] of keywords) {
    if (words.some((word) => hasKeyword(normalized, word))) return aisle;
  }
  return "Other";
}

/** Splits items into store sections, in store order, with each section sorted by name. */
export function groupByAisle<T extends { name: string }>(items: T[]): { title: Aisle; items: T[] }[] {
  const groups = new Map<Aisle, T[]>();
  for (const item of items) {
    const aisle = aisleFor(item.name);
    groups.set(aisle, [...groups.get(aisle) ?? [], item]);
  }
  return aisles.flatMap((title) => {
    const group = groups.get(title);
    return group ? [{ title, items: group.sort((left, right) => left.name.localeCompare(right.name)) }] : [];
  });
}
