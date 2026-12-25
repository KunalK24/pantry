/**
 * Which drawing stands for a food or recipe on Pantry's shelves. The drawings themselves live in
 * apps/web/src/components/FoodArt.tsx, and `pnpm --filter @pantry/web food-art:export` copies them to the mobile app.
 */
export const foodArtNames = [
  "apple", "avocado", "bacon", "bag", "banana", "basil", "beans", "blueberries", "books", "bottle", "bowl", "bread", "broccoli",
  "butter", "can", "carrots", "cauliflower", "cheese", "chicken", "chilies", "chips", "chocolate", "coffee", "cookies", "corn",
  "crackers", "cucumber", "eggplant", "eggs", "fish", "flour", "garlic", "grapes", "greens", "jalapenos", "jar", "lemons", "limes",
  "meat", "milk", "mushrooms", "nuts", "oil", "onion", "oranges", "pasta", "peas", "pepper", "pot", "potatoes", "pretzel", "rice",
  "salt", "sausage", "shrimp", "spice", "strawberries", "sweetPotatoes", "tomatoCan", "tomatoes", "tortillas", "tub",
] as const;
export type FoodArtName = (typeof foodArtNames)[number];

/** A plain paper bag. It claims nothing about what is inside, so it is safe for any food without its own drawing. */
export const unknownFoodArt: FoodArtName = "bag";

// The first match wins, so narrower names come before the foods they contain: "chicken stock" is a jar, not a chicken.
// List a food only when the drawing really looks like it. A plain bag is better than a wrong picture.
// Fresh vegetables, herbs and fruit are the exception: they borrow the closest one, such as leafy greens for celery.
const keywords: [FoodArtName, string[]][] = [
  ["tomatoCan", ["(?:canned|tinned|crushed|diced|stewed) (?:\\w+ )?tomato", "tomato(?:es)? (?:paste|sauce|puree|soup)", "passata", "marinara"]],
  ["can", ["canned", "tinned", "can of", "tin of", "soup", "pumpkin puree"]],
  // Names that read as a different food further down.
  ["pepper", ["bell pepper"]],
  ["greens", ["mustard greens", "green onion", "spring onion"]],
  ["carrots", ["(?:spaghetti|butternut|acorn) squash"]],
  ["flour", ["(?:almond|coconut|rice|corn|chickpea|oat|potato|tapioca) flour"]],
  ["jar", ["mayo", "mayonnaise"]],
  ["tub", ["(?:potato|pasta|macaroni|egg|tuna|chicken|fruit) salad"]],
  // Made from a food, but no longer looking like it.
  ["bag", [
    "cake", "cupcake", "cheesecake", "muffin", "brownie", "pie", "donut", "doughnut", "pastr(?:y|ies)", "croissant", "cand(?:y|ies)", "gum",
    "gumm(?:y|ies)", "jell ?y beans?", "jell-?o", "pudding", "granola bar", "protein bar", "cereal bar", "nugget", "onion ring", "extract", "starch",
    "cornstarch", "baking powder", "baking soda", "yeast", "sugar", "protein powder", "cocoa powder", "milk powder", "powdered milk", "cream of tartar",
    "cake mix", "pancake mix", "bouillon", "stock cube", "stuffing", "rice cake", "rice paper", "tea", "flavou?red", "dog food", "cat food", "popcorn",
    "vanilla bean", "(?:pumpkin|sunflower) seed", "fruit snack", "dried fruit", "(?:egg|spring) roll", "bread ?crumb", "peanut butter cup", "mints",
  ]],
  ["pretzel", ["pretzel"]],
  ["crackers", ["cracker", "matzo", "saltine"]],
  ["chips", ["(?:tortilla|potato|corn|pita|kale|banana|veggie) chip", "(?<!chocolate )chips", "crisps", "doritos", "cheetos", "nachos"]],
  ["oil", ["oil"]],
  ["jar", ["stock", "broth", "(?:peanut|almond|cashew|nut|apple|cookie) butter", "nutella", "jam", "jelly", "marmalade", "preserves", "honey", "syrup", "molasses", "salsa", "pesto", "mustard", "tahini", "pickle", "pickled \\w+", "relish", "olives?", "capers?", "sauerkraut", "kimchi", "chutney", "miso", "curry paste", "(?:pasta|spaghetti|alfredo|pizza|enchilada) sauce", "apple ?sauce", "sun-?dried tomato", "artichoke hearts?"]],
  ["salt", ["salt"]],
  ["spice", ["(?:garlic|onion|chill?i|curry|mustard) powder", "dried (?:basil|parsley|cilantro|mint|dill|herb|chive)", "ground (?:ginger|coriander|cumin|cloves?)", "spice", "seasoning", "cinnamon", "cumin", "paprika", "turmeric", "oregano", "thyme", "rosemary", "nutmeg", "cayenne", "allspice", "cardamom", "garam masala", "lemon pepper", "(?:black|white|ground) pepper", "peppercorn", "(?:pepper|chill?i|chile) flake", "(?:celery|fennel|dill|coriander|caraway) seed"]],
  ["bottle", ["(?:lemon|lime) juice", "vinegar", "soy sauce", "tamari", "fish sauce", "hot sauce", "oyster sauce", "worcestershire(?: sauce)?", "(?:bbq|barbecue|teriyaki) sauce", "sriracha", "ketchup", "wine", "beer", "vanilla", "salad dressing", "(?:ranch|caesar|italian) dressing", "ginger ale", "plum sauce"]],
  ["milk", ["chocolate milk"]],
  ["tub", ["yogh?urt", "sour cream", "cream cheese", "cottage cheese", "ricotta", "mascarpone", "margarine", "hummus", "guacamole", "ice cream", "gelato", "sorbet", "creme fraiche", "crème fraîche"]],
  ["milk", ["milk", "buttermilk", "cream", "half (?:and|&) half", "creamer", "juice", "kefir", "lemonade"]],
  ["cookies", ["cookie", "biscuit", "ginger ?snap"]],
  ["chocolate", ["chocolate"]],
  ["coffee", ["coffee", "espresso"]],
  ["nuts", ["nut", "peanut", "almond", "walnut", "cashew", "pecan", "pistachio", "hazelnut", "macadamia", "trail mix"]],
  ["pasta", ["mac (?:and|&|n) cheese", "pasta", "spaghetti", "noodle", "macaroni", "penne", "linguine", "fettuccine", "rigatoni", "fusilli", "lasagn[ae]", "ramen", "udon", "soba", "vermicelli", "orzo"]],
  ["tortillas", ["tortilla", "pita", "naan", "flatbread", "roti", "chapati"]],
  ["bread", ["bread", "breads?", "loaf", "loaves", "toast", "sourdough", "brioche", "buns?", "(?:dinner|bread|burger|hot dog) rolls?"]],
  ["flour", ["flour", "oat", "oatmeal", "cereal", "corn ?flake", "granola", "muesli", "couscous", "bulgur", "barley", "farro", "wheat", "semolina"]],
  ["cauliflower", ["cauliflower"]],
  ["broccoli", ["broccoli", "broccolini"]],
  ["peas", ["peas?", "snow peas?", "edamame", "green bean", "runner bean"]],
  ["beans", ["bean", "lentil", "chickpea", "garbanzo", "dal", "daal"]],
  ["rice", ["rice", "quinoa"]],
  ["mushrooms", ["mushroom", "portobello", "shiitake", "cremini"]],
  ["sausage", ["sausage", "chorizo", "bratwurst", "hot dog", "frankfurter", "salami", "pepperoni", "kielbasa"]],
  ["bacon", ["bacon", "pancetta", "prosciutto"]],
  ["chicken", ["chicken", "turkey"]],
  ["meat", ["beef", "steak", "pork", "lamb", "veal", "ham", "brisket", "sirloin", "ribeye", "short ribs?", "spare ?ribs?"]],
  ["shrimp", ["shrimp", "prawn"]],
  ["fish", ["fish", "salmon", "tuna", "cod", "tilapia", "trout", "halibut", "sardine", "anchov(?:y|ies)", "mackerel", "haddock", "snapper", "sea bass"]],
  ["eggplant", ["eggplant", "aubergine"]],
  ["eggs", ["egg"]],
  ["cheese", ["cheese", "cheddar", "parmesan", "mozzarella", "feta", "gouda", "brie", "gruy[eè]re", "provolone", "(?:monterey|pepper) jack"]],
  ["greens", ["spinach", "lettuce", "kale", "chard", "arugula", "rocket", "greens", "bok choy", "pak choi", "watercress", "romaine", "salad", "cabbage", "celery", "celeriac", "asparagus", "leek", "scallion", "brussels? sprout", "sprout", "fennel", "endive", "radicchio", "artichoke", "okra", "kohlrabi", "vegetable", "veggie", "veg"]],
  ["butter", ["butter", "ghee"]],
  ["cucumber", ["cucumber", "zucchini", "courgette"]],
  ["basil", ["basil", "parsley", "cilantro", "coriander", "mint", "herb", "dill", "chive", "tarragon", "sage"]],
  ["lemons", ["lemon"]],
  ["limes", ["lime"]],
  ["oranges", ["orange", "clementine", "tangerine", "mandarin", "satsuma", "grapefruit"]],
  ["tomatoes", ["tomato"]],
  ["sweetPotatoes", ["sweet potato", "yam"]],
  ["potatoes", ["potato"]],
  ["carrots", ["carrot", "parsnip", "squash", "pumpkin"]],
  ["garlic", ["garlic", "ginger"]],
  ["onion", ["onion", "shallot", "beet", "beetroot", "radish", "turnip", "rutabaga", "swede"]],
  ["jalapenos", ["jalape[nñ]o", "serrano", "green chill?(?:i|y|ies|e)"]],
  ["chilies", ["chill?i(?:es)?", "chile", "chill?i pepper", "thai pepper"]],
  ["pepper", ["pepper", "capsicum"]],
  ["corn", ["corn", "sweetcorn"]],
  ["avocado", ["avocado"]],
  ["banana", ["banana", "plantain"]],
  ["strawberries", ["strawberr(?:y|ies)", "raspberr(?:y|ies)"]],
  ["blueberries", ["blueberr(?:y|ies)", "blackberr(?:y|ies)"]],
  ["grapes", ["grape"]],
  ["apple", ["apple", "pear", "peach", "nectarine", "apricot", "plum", "mango", "cherr(?:y|ies)", "berr(?:y|ies)", "fruit"]],
];

// Dishes, for recipe covers only: these say what a meal is made of, not what a packet on a shelf looks like.
const dishes: [FoodArtName, string[]][] = [
  ["bowl", ["soup", "stew", "curr(?:y|ies)", "chill?i", "bowl", "porridge", "stir[ -]fry", "chowder", "ramen", "pho"]],
  ["eggs", ["omelett?e", "frittata", "quiche", "shakshuka", "pancake", "waffle", "crepe"]],
  ["cheese", ["pizza", "quesadilla", "fondue"]],
  ["meat", ["burger", "meatball", "meatloaf"]],
  ["pasta", ["carbonara", "bolognese", "gnocchi", "alfredo", "pad thai"]],
  ["rice", ["risotto", "biryani", "pilaf", "paella"]],
  ["tortillas", ["taco", "burrito", "enchilada", "fajita", "wrap"]],
  ["bread", ["sandwich", "bruschetta", "panini"]],
  ["flour", ["cake", "muffin", "pie", "scone", "crumble", "pastr(?:y|ies)"]],
];

// Whole words only, allowing a plural, so "ham" does not match "champagne" or "pea" match "peanut".
const compile = (table: typeof keywords) => table.map(([art, words]) =>
  [art, new RegExp(`(?<![a-zà-ÿ])(?:${words.join("|")})(?:s|es)?(?![a-zà-ÿ])`, "gi")] as const);
const foodPatterns = compile(keywords);
const dishPatterns = compile(dishes);

/** Null when no drawing truly shows this food; callers that need one use `unknownFoodArt`. */
export function foodArtFor(name: string): FoodArtName | null {
  const art = foodPatterns.find(([, pattern]) => name.search(pattern) >= 0)?.[0];
  return art && art !== unknownFoodArt ? art : null;
}

/** Up to `limit` different drawings for these foods, in order. Foods without one share a single bag, placed last. */
export function shelfArt(names: readonly string[], limit: number): FoodArtName[] {
  const found = names.map(foodArtFor);
  const known: FoodArtName[] = [...new Set(found.filter((art) => art !== null))];
  return (found.includes(null) ? [...known, unknownFoodArt] : known).slice(0, limit);
}

/** Up to two drawings that stand in for a recipe without a photo. */
export function recipeArt(name: string): FoodArtName[] {
  const found: { art: FoodArtName; index: number }[] = [];
  // Blanking out each match stops one phrase counting twice: "peanut butter" is a jar, not also nuts and butter.
  let rest = name;
  for (const [art, pattern] of [...foodPatterns, ...dishPatterns]) {
    const index = rest.search(pattern);
    // How a food is packed says nothing about a meal, so "cake" and "soup" are left for the dishes to read.
    if (index < 0 || art === unknownFoodArt || art === "can") { continue; }
    rest = rest.replace(pattern, (match) => " ".repeat(match.length));
    if (!found.some((entry) => entry.art === art)) { found.push({ art, index }); }
  }
  const art = found.sort((left, right) => left.index - right.index).map(({ art }) => art);
  return art.length ? art.slice(0, 2) : ["pot"];
}

/** Cover colours from the landing page. A recipe keeps the same one everywhere. */
export const coverTones = ["#a04d38", "#1d4435", "#ebd5a3", "#5d3e48", "#cfdccb", "#e8c3ad"] as const;

export function coverTone(id: string): (typeof coverTones)[number] {
  return coverTones[[...id].reduce((sum, character) => sum + character.charCodeAt(0), 0) % coverTones.length];
}
