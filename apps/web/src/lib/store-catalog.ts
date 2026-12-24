/** One size a product is commonly sold in, such as a 2 lb bag. */
export type StorePack = {
  /** What the pack is called. Left out for items sold one at a time, such as onions. */
  name?: string;
  amount: string;
  unit: string;
};

export type StoreProduct = {
  /** The unit every amount is compared in: grams, milliliters, or one counted item. */
  base: string;
  /**
   * How much of the base unit one of each unit holds. "cup" also covers spoons and other volumes,
   * and "lb" covers other weights, when the base is something else.
   */
  units: Readonly<Record<string, string>>;
  /** Common sizes, smallest first. */
  packs: readonly StorePack[];
  /** Kept at home and used a little at a time, so a small need is only a reminder to check. */
  isStaple: boolean;
};

type Sizes = [name: string, ...sizes: string[]];

/** Read "2 lb" as an amount and a unit. */
function packs([name, ...sizes]: Sizes): StorePack[] {
  return sizes.map((size) => {
    const [, amount, unit] = /^(\S+)\s*(.*)$/u.exec(size)!;
    return { ...(name ? { name } : {}), amount, unit };
  });
}

const products = new Map<string, StoreProduct>();

function sell(names: string, product: StoreProduct) {
  names.split(",").forEach((name) => products.set(name.trim(), product));
}

/** Sold by weight but measured in cups and spoons. */
const byWeight = (names: string, gramsPerCup: string, sizes: Sizes, isStaple = false) =>
  sell(names, { base: "g", units: { cup: gramsPerCup }, packs: packs(sizes), isStaple });
const byVolume = (names: string, sizes: Sizes, isStaple = false) =>
  sell(names, { base: "ml", units: {}, packs: packs(sizes), isStaple });
const byItem = (names: string, units: Record<string, string>, sizes: Sizes = ["", "1"]) =>
  sell(names, { base: "", units, packs: packs(sizes), isStaple: false });

// Names are the `normalizedName` of `identifyIngredient`. Weights are usual kitchen averages, and
// sizes are common in US stores. Both are a guide: a shopper can still change any amount.

// Baking
byWeight("flour, bread flour, whole wheat flour", "120", ["bag", "2 lb", "5 lb"], true);
byWeight("sugar", "200", ["bag", "2 lb", "4 lb"], true);
byWeight("brown sugar, dark brown sugar", "213", ["bag", "1 lb", "2 lb"], true);
byWeight("powdered sugar", "113", ["bag", "1 lb", "2 lb"], true);
byWeight("cornstarch", "128", ["box", "16 oz"], true);
byWeight("baking powder", "192", ["can", "8 oz"], true);
byWeight("baking soda", "220", ["box", "16 oz"], true);
byWeight("cocoa powder, unsweetened cocoa powder", "85", ["container", "8 oz"], true);
byWeight("chocolate chip, semisweet chocolate chip", "170", ["bag", "12 oz"]);
byWeight("honey", "336", ["bottle", "12 oz", "24 oz"], true);
byVolume("maple syrup", ["bottle", "12 fl oz"], true);
byVolume("vanilla extract", ["bottle", "2 fl oz"], true);

// Salt and spices
byWeight("salt", "288", ["container", "26 oz"], true);
byWeight("kosher salt", "180", ["box", "3 lb"], true);
byWeight("sea salt", "240", ["container", "16 oz"], true);
byWeight("black pepper, white pepper", "110", ["jar", "3 oz"], true);
byWeight("cumin, paprika, smoked paprika, coriander, turmeric, cinnamon, cayenne, cayenne pepper, chili powder, " +
  "garlic powder, onion powder, ginger powder, curry powder, garam masala", "115", ["jar", "2 oz"], true);
byWeight("red pepper flake", "86", ["jar", "1.5 oz"], true);
byWeight("nutmeg, allspice, cardamom", "105", ["jar", "1.5 oz"], true);
byWeight("oregano, dried oregano, dried basil, dried thyme, dried parsley, dried rosemary, italian seasoning", "48",
  ["jar", "0.75 oz"], true);
byWeight("sesame seed, toasted sesame seed", "144", ["jar", "3 oz"], true);

// Grains and dry goods
byWeight("rice, white rice, long grain rice, long grain white rice, jasmine rice, basmati rice, brown rice, sushi rice", "185",
  ["bag", "2 lb", "5 lb"]);
byWeight("quinoa", "170", ["bag", "12 oz", "24 oz"]);
byWeight("lentil, red lentil, green lentil, brown lentil", "192", ["bag", "1 lb"]);
byWeight("oat, rolled oat, old fashioned oat, quick oat", "90", ["container", "18 oz", "42 oz"]);
byWeight("panko, panko breadcrumb", "50", ["box", "8 oz"]);
byWeight("breadcrumb, dry breadcrumb", "112", ["container", "15 oz"]);
byWeight("peanut, raw peanut, almond, sliced almond, cashew, walnut, pecan", "125", ["bag", "8 oz", "16 oz"]);
byWeight("peanut butter", "270", ["jar", "16 oz", "40 oz"]);

// Oils, vinegars, and sauces
byVolume("vegetable oil, canola oil, avocado oil", ["bottle", "16 fl oz", "48 fl oz"], true);
byVolume("olive oil, extra virgin olive oil", ["bottle", "16 fl oz", "32 fl oz"], true);
byVolume("sesame oil, toasted sesame oil", ["bottle", "5 fl oz"], true);
byVolume("white vinegar, apple cider vinegar", ["bottle", "16 fl oz", "32 fl oz"], true);
byVolume("rice vinegar, red wine vinegar, white wine vinegar, balsamic vinegar", ["bottle", "12 fl oz"], true);
byVolume("soy sauce, dark soy sauce, light soy sauce, low sodium soy sauce", ["bottle", "10 fl oz"], true);
byVolume("fish sauce, oyster sauce", ["bottle", "8 fl oz"], true);
byVolume("worcestershire sauce", ["bottle", "10 fl oz"], true);
byVolume("hot sauce, sriracha", ["bottle", "5 fl oz", "12 fl oz"], true);
byVolume("mayonnaise", ["jar", "15 fl oz", "30 fl oz"], true);
byWeight("ketchup", "272", ["bottle", "20 oz"], true);
byWeight("mustard, dijon mustard, yellow mustard", "250", ["jar", "8 oz"], true);
byWeight("gochujang", "300", ["tub", "16 oz"], true);
byWeight("tomato paste", "262", ["can", "6 oz"]);
byVolume("shaoxing wine", ["bottle", "25 fl oz"], true);

// Stock and dairy
byVolume("chicken stock, beef stock, vegetable stock", ["carton", "32 fl oz"]);
byVolume("milk, whole milk, 2% milk, skim milk", ["carton", "32 fl oz", "64 fl oz", "128 fl oz"]);
byVolume("buttermilk, half and half", ["carton", "16 fl oz", "32 fl oz"]);
byVolume("heavy cream", ["carton", "8 fl oz", "16 fl oz", "32 fl oz"]);
sell("butter, unsalted butter, salted butter", {
  base: "g", units: { cup: "226.796185", stick: "113.3980925" }, packs: packs(["box", "8 oz", "1 lb"]), isStaple: true,
});
byWeight("sour cream, yogurt, greek yogurt, plain yogurt, plain greek yogurt", "240", ["tub", "16 oz", "32 oz"]);
byWeight("cream cheese", "232", ["package", "8 oz"]);
byWeight("ricotta", "246", ["tub", "15 oz"]);
byWeight("cheddar, sharp cheddar, monterey jack, mozzarella, pepper jack, gruyere, provolone", "113", ["package", "8 oz", "16 oz"]);
byWeight("parmesan, parmigiano reggiano, pecorino romano", "90", ["package", "5 oz", "8 oz"]);
byWeight("feta, cotija", "140", ["package", "6 oz", "10 oz"]);
byItem("egg", {}, ["carton", "12", "18"]);

// Produce
sell("garlic", { base: "clove", units: { head: "11", bulb: "11" }, packs: packs(["", "1 head"]), isStaple: false });
byItem("green onion", { bunch: "6", stalk: "1", cup: "8" }, ["", "1 bunch"]);
sell("celery", { base: "stalk", units: { bunch: "8", head: "8", cup: "2" }, packs: packs(["", "1 bunch"]), isStaple: false });
sell("cilantro, parsley, flat leaf parsley, italian parsley, mint, dill, basil, thai basil", {
  base: "ml", units: { bunch: "236.5882365", handful: "59.147059125", sprig: "4.92892159375", leaf: "2.464460796875" },
  packs: packs(["", "1 bunch"]), isStaple: false,
});
byItem("onion, red onion, white onion, yellow onion, sweet onion", { cup: "1" });
byItem("bell pepper, red bell pepper, green bell pepper, yellow bell pepper, orange bell pepper", { cup: "1" });
byItem("carrot", { cup: "2" });
byItem("tomato, roma tomato", { cup: "1.5" });
byItem("cabbage, red cabbage, green cabbage, napa cabbage, savoy cabbage", { cup: "0.125", head: "1" });
byItem("lettuce, romaine lettuce, iceberg lettuce, butter lettuce", { cup: "0.125", head: "1" });
byItem("cauliflower, broccoli", { cup: "0.25", head: "1" });
byItem("lime juice", { cup: "8", lime: "1" }, ["", "1 lime"]);
byItem("lemon juice", { cup: "5", lemon: "1" }, ["", "1 lemon"]);

/** How a product is measured and sold, or undefined when Pantry does not know it. */
export function storeProduct(normalizedName: string): StoreProduct | undefined {
  return products.get(normalizedName);
}
