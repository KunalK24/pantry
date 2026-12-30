/**
 * Which drawing stands for a food or recipe on Pantry's shelves. The drawings themselves live in
 * apps/web/src/components/FoodArt.tsx, and `pnpm --filter @pantry/web food-art:export` copies them to the mobile app.
 */
export const foodArtNames = [
  "apple", "avocado", "bacon", "bag", "bagel", "banana", "basil", "beans", "beer", "blueberries", "books", "bottle", "bowl",
  "bread", "broccoli", "brownie", "butter", "cake", "can", "candy", "carrots", "cauliflower", "cereal", "cheese", "chicken",
  "chilies", "chips", "chocolate", "coffee", "cookies", "corn", "crackers", "croissant", "cucumber", "cupcake", "donut",
  "eggplant", "eggs", "fish", "flour", "fries", "garlic", "granolaBar", "grapes", "greens", "gummies", "iceCream", "jalapenos",
  "jar", "jerky", "juice", "lemons", "limes", "marshmallows", "meat", "milk", "muffin", "mushrooms", "nuts", "oil", "onion",
  "oranges", "pancakes", "pasta", "peas", "pepper", "pie", "pineapple", "pizza", "popcorn", "popsicle", "pot", "potatoes",
  "pretzel", "pudding", "raisins", "rice", "riceCakes", "salt", "sausage", "shrimp", "smoothie", "soda", "spice", "spirits",
  "sportsDrink", "strawberries", "sweetPotatoes", "tea", "tomatoCan", "tomatoes", "tortillas", "tub", "waffles", "water",
  "watermelon", "wine",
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
  // Baking mixes and parts, and savory foods that share a dessert's name.
  ["bag", [
    "(?:cake|pancake|waffle|brownie|muffin|cupcake|pudding|jell-?o|smoothie) mix", "(?:pie|pizza) (?:crust|dough|shell|base|filling)", "popcorn (?:kernel|chicken|shrimp)",
    "pizza (?:roll|bite)", "bagel bites?", "waffle cone", "(?:gummy|chewable) vitamin", "vitamin gumm(?:y|ies)", "marshmallow (?:fluff|creme)", "krispies? treat",
    "(?:rose|blossom|coconut) water", "(?:iced|sweet) tea", "tea towel", "cotton candy", "toaster pastr(?:y|ies)",
  ]],
  ["jar", ["(?:vodka|caramel|pizza) sauce", "pancake syrup"]],
  ["bread", ["english muffin"]],
  // Names that read as a different food further down.
  ["pepper", ["bell pepper"]],
  ["greens", ["mustard greens", "green onion", "spring onion"]],
  ["carrots", ["(?:spaghetti|butternut|acorn) squash"]],
  ["flour", ["(?:almond|coconut|rice|corn|chickpea|oat|potato|tapioca|cake|pastry|bread|pizza) flour"]],
  ["jar", ["mayo", "mayonnaise"]],
  ["tub", ["(?:potato|pasta|macaroni|egg|tuna|chicken|fruit) salad"]],
  // Snacks, desserts and ready meals, before the flavors in their names: "strawberry ice cream", "chocolate donuts".
  ["popsicle", ["popsicle", "(?:ice|freeze|freezer) pop", "ice lolly", "ice lollies", "ice cream bar", "fudgsicle"]],
  ["iceCream", ["ice cream", "gelato", "sorbet", "sherbet", "frozen yogh?urt"]],
  ["smoothie", ["smoothie", "milkshake", "frappe"]],
  ["riceCakes", ["rice cake"]],
  ["cupcake", ["cupcake"]],
  ["cake", ["(?<!(?:fish|crab|salmon|potato|corn) )cake", "cheesecake"]],
  ["muffin", ["muffin"]],
  ["pie", ["(?<!(?:shepherd['’]?s|cottage|whoopie) )pie"]],
  ["donut", ["donut", "doughnut"]],
  ["brownie", ["brownie"]],
  ["croissant", ["croissant"]],
  ["popcorn", ["popcorn(?! (?:seasoning|salt))", "kettle corn", "caramel corn"]],
  ["granolaBar", ["(?:granola|protein|cereal|energy|breakfast|snack|oat|nut|clif) bar"]],
  ["gummies", ["gumm(?:y|ies|i)", "gumm(?:y|i) (?:bear|worm)", "fruit snack", "wine gum", "haribo", "sour patch kids?"]],
  ["chocolate", ["candy bar", "snickers", "kit ?kat", "twix", "hershey['’]?s"]],
  ["candy", ["cand(?:y|ies)", "toffee", "skittles", "starburst", "jolly rancher"]],
  ["cookies", ["cookie(?! butter)", "biscuit", "ginger ?snap"]],
  ["cereal", ["cereal(?! bar)", "corn ?flake", "frosted flake", "raisin bran", "cheerio", "froot loop", "rice krispie"]],
  ["bagel", ["bagel(?! (?:chip|seasoning))"]],
  ["soda", ["(?:root|ginger) beer", "ginger ale", "(?<!baking )soda(?! (?:bread|cracker))", "cola", "coke", "pepsi", "sprite", "fanta", "dr\\.? pepper", "mountain dew", "energy drink", "red bull", "seltzer", "(?:sparkling|tonic|soda) water"]],
  ["marshmallows", ["marshmallow"]],
  ["pudding", ["(?<!(?:yorkshire|black|white|bread) )pudding", "jell-?o", "custard(?! powder)", "flan", "panna cotta"]],
  ["jerky", ["jerky", "biltong"]],
  ["pizza", ["pizza(?! (?:sauce|cheese|seasoning|crust|dough|base))"]],
  ["fries", ["(?<!stir[ -])fries", "french fry"]],
  ["waffles", ["waffle"]],
  ["pancakes", ["pancake"]],
  // Made from a food, but no longer looking like it.
  ["bag", [
    "pastr(?:y|ies)", "gum", "jell ?y beans?", "nugget", "onion ring", "extract", "starch",
    "cornstarch", "baking powder", "baking soda", "yeast", "sugar", "protein powder", "cocoa powder", "milk powder", "powdered milk", "cream of tartar",
    "bouillon", "stock cube", "stuffing", "rice paper", "flavou?red", "dog food", "cat food",
    "vanilla bean", "(?:pumpkin|sunflower) seed", "dried fruit", "(?:egg|spring) roll", "bread ?crumb", "peanut butter cup", "mints",
  ]],
  ["pretzel", ["pretzel"]],
  ["crackers", ["cracker", "matzo", "saltine"]],
  ["chips", ["(?:tortilla|potato|corn|pita|kale|banana|veggie) chip", "(?<!chocolate )chips", "crisps", "doritos", "cheetos", "nachos"]],
  ["oil", ["oil"]],
  ["jar", ["stock", "broth", "(?:peanut|almond|cashew|nut|apple|cookie) butter", "nutella", "jam", "jelly", "marmalade", "preserves", "honey", "syrup", "molasses", "salsa", "pesto", "mustard", "tahini", "pickle", "pickled \\w+", "relish", "olives?", "capers?", "sauerkraut", "kimchi", "chutney", "miso", "curry paste", "(?:pasta|spaghetti|alfredo|pizza|enchilada) sauce", "apple ?sauce", "sun-?dried tomato", "artichoke hearts?"]],
  ["salt", ["salt"]],
  ["spice", ["(?:garlic|onion|chill?i|curry|mustard) powder", "dried (?:basil|parsley|cilantro|mint|dill|herb|chive)", "ground (?:ginger|coriander|cumin|cloves?)", "spice", "seasoning", "cinnamon", "cumin", "paprika", "turmeric", "oregano", "thyme", "rosemary", "nutmeg", "cayenne", "allspice", "cardamom", "garam masala", "lemon pepper", "(?:black|white|ground) pepper", "peppercorn", "(?:pepper|chill?i|chile) flake", "(?:celery|fennel|dill|coriander|caraway) seed"]],
  ["bottle", ["(?:lemon|lime) juice", "vinegar", "soy sauce", "tamari", "fish sauce", "hot sauce", "oyster sauce", "worcestershire(?: sauce)?", "(?:bbq|barbecue|teriyaki) sauce", "sriracha", "ketchup", "(?:cooking|rice|shaoxing) wine", "clam juice", "vanilla", "salad dressing", "(?:ranch|caesar|italian) dressing", "plum sauce"]],
  ["milk", ["chocolate milk"]],
  ["tub", ["yogh?urt", "sour cream", "cream cheese", "cottage cheese", "ricotta", "mascarpone", "margarine", "hummus", "guacamole", "creme fraiche", "crème fraîche"]],
  ["milk", ["milk", "buttermilk", "cream", "half (?:and|&) half", "creamer", "kefir"]],
  // After vinegars, sauces and cookies: "wine vinegar", "bourbon biscuits".
  ["juice", ["(?<!in (?:its own )?)juice", "lemonade", "(?<!hard )cider"]],
  ["sportsDrink", ["sports? drink", "gatorade", "powerade", "electrolyte drink"]],
  // Plain "water" only on its own, so "tuna in water" is still a fish.
  ["water", ["^water$", "(?:bottled|mineral|spring|drinking|still|filtered|vitamin) water", "water bottle"]],
  ["wine", ["wine", "champagne", "prosecco"]],
  ["beer", ["beer(?! bread)", "lager", "ale", "stout", "ipa", "hard cider"]],
  ["spirits", ["whiske?y", "bourbon", "vodka", "rum", "gin", "tequila", "brandy", "cognac", "liquor", "liqueur"]],
  ["tea", ["tea", "chai", "matcha"]],
  ["chocolate", ["chocolate"]],
  ["coffee", ["coffee", "espresso"]],
  ["nuts", ["nut", "peanut", "almond", "walnut", "cashew", "pecan", "pistachio", "hazelnut", "macadamia", "trail mix"]],
  ["pasta", ["mac (?:and|&|n) cheese", "pasta", "spaghetti", "noodle", "macaroni", "penne", "linguine", "fettuccine", "rigatoni", "fusilli", "lasagn[ae]", "ramen", "udon", "soba", "vermicelli", "orzo"]],
  ["tortillas", ["tortilla", "pita", "naan", "flatbread", "roti", "chapati"]],
  ["bread", ["bread", "breads?", "loaf", "loaves", "toast", "sourdough", "brioche", "buns?", "(?:dinner|bread|burger|hot dog) rolls?"]],
  ["raisins", ["raisin", "sultana"]],
  ["flour", ["flour", "oat", "oatmeal", "granola", "muesli", "couscous", "bulgur", "barley", "farro", "wheat", "semolina"]],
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
  ["watermelon", ["watermelon"]],
  ["pineapple", ["pineapple"]],
  ["apple", ["apple", "pear", "peach", "nectarine", "apricot", "plum", "mango", "cherr(?:y|ies)", "berr(?:y|ies)", "fruit"]],
];

// Dishes, for recipe covers only: these say what a meal is made of, not what a packet on a shelf looks like.
const dishes: [FoodArtName, string[]][] = [
  ["bowl", ["soup", "stew", "curr(?:y|ies)", "chill?i", "bowl", "porridge", "stir[ -]fry", "chowder", "ramen", "pho"]],
  ["eggs", ["omelett?e", "frittata", "quiche", "shakshuka", "crepe"]],
  ["cheese", ["quesadilla", "fondue"]],
  ["meat", ["burger", "meatball", "meatloaf"]],
  ["pasta", ["carbonara", "bolognese", "gnocchi", "alfredo", "pad thai"]],
  ["rice", ["risotto", "biryani", "pilaf", "paella"]],
  ["tortillas", ["taco", "burrito", "enchilada", "fajita", "wrap"]],
  ["bread", ["sandwich", "bruschetta", "panini"]],
  ["flour", ["scone", "crumble", "pastr(?:y|ies)"]],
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
