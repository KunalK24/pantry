import { parseIngredientDetails, titleCaseIngredientName } from "@/lib/ingredient-normalization";

/** What a recipe or pantry wording refers to, for matching and for showing on a grocery list. */
export type IngredientIdentity = {
  /** Equal for every wording of the same ingredient. For matching only, not for display. */
  normalizedName: string;
  displayName: string;
  /** A unit written in the name, such as "clove" in "Garlic Cloves, Minced". */
  unitInName: string | null;
};

const words = (text: string) => new Set(text.trim().split(/\s+/u));

const PREPARATIONS = words(`
  beaten boiled chiffonaded chopped cored cracked crumbled crushed cubed deveined diced drained grated halved
  hulled husked juiced julienned mashed melted minced packed peeled pitted quartered rinsed seeded shaved shelled
  shredded shucked sifted sliced slivered smashed softened squeezed stemmed thawed toasted torn trimmed undrained
  washed zested
`);
const PREPARATION_ADVERBS = words("coarsely finely freshly gently lightly loosely roughly thickly thinly tightly very well");
const SIZES = words("small medium large extra-large jumbo big medium-size medium-sized large-size bite-size");
const QUALITIES = words("fresh ripe organic good-quality high-quality best-quality heaping heaped level scant generous");
/** Words that describe a product but do not name one, as in "boneless, skinless chicken thighs". */
const DESCRIPTORS = new Set([...SIZES, ...QUALITIES, ...words(`
  boneless skinless bone-in skin-on dried frozen canned raw cooked smoked unsalted salted unsweetened sweetened
  low-sodium reduced-sodium low-fat fat-free lean dry
`)]);
/** A note with one of these words changes what to buy, so it stays part of the ingredient. */
const PRODUCT_NOTE = /\b(?:canned|frozen|dried|smoked|boneless|skinless|bone-in|skin-on|unsalted|unsweetened|gluten-free|(?:low|reduced)[- ]sodium|(?:low|non)[- ]?fat|fat-free)\b/u;
const NOTE_OPENING = /^(?:about|approximately|as needed|at|cut|divided|for|from|if|in|into|more|optional|or|plus|preferably|see|such as|to|white and|with)\b/u;
const NOTE_ENDING = /\b(?:only|parts?|removed|reserved|separated)$/u;
const TRAILING_NOTE = /\s+(?:about|as needed|at room temperature|cut (?:in|into)|divided|for|if (?:needed|desired)|optional|plus|preferably|such as|to (?:garnish|serve|taste)|or (?:more|to taste))\b.*$/u;

/** Preparation words that name a different product, not just a way of cutting it. */
const PREPARED_PRODUCT = /^(?:crushed (?:tomato|pineapple|ice)|diced tomatoes$|mashed potato(?:es)? flakes|minced (?:beef|lamb|meat|pork|turkey)|shredded (?:coconut|wheat)|sliced (?:almonds?|bread)|small curd)/u;
const FRESH_PRODUCT = /\b(?:breadcrumbs?|gnocchi|linguine|mozzarella|noodles?|pasta|ravioli|ricotta|tortellini|yeast)$/u;

/** First words of "A or B thing" where A only makes sense with the last word of B. */
const SHARED_NOUN_MODIFIERS = words(`
  almond apple avocado beef black brown canola chicken coconut corn dark flour golden grapeseed green kosher lemon
  light lime low-fat napa oat olive orange peanut pinto pork red rice safflower savoy sea skim soy sunflower sweet
  turkey vegetable white whole wine yellow
`);

const LEAFY_INGREDIENTS = "basil|bay|cilantro|curry|kale|lettuce|mint|oregano|parsley|rosemary|sage|spinach|thyme";
const UNITS_BEFORE_NAME = /^(bunch|ear|handful|head|knob|piece|slice|sprig|stalk)(?:es|s)?\s+(?:of\s+)?(?=\S)/u;
const UNITS_AFTER_NAME = /^(.+?)\s+(bunch|sprig|stalk)(?:es|s)?$/u;

const IRREGULAR_SINGULARS: ReadonlyMap<string, string> = new Map([
  ["chile", "chili"], ["chiles", "chili"], ["chilies", "chili"], ["chilli", "chili"], ["chillies", "chili"],
  ["cookies", "cookie"], ["brownies", "brownie"], ["smoothies", "smoothie"], ["pies", "pie"],
  ["leaves", "leaf"], ["loaves", "loaf"], ["halves", "half"], ["knives", "knife"],
]);
const SAME_IN_PLURAL = words("asparagus citrus couscous hummus molasses swiss");

/** Other names for one thing to buy, written the way `matchingName` leaves them. */
const SAME_INGREDIENT: ReadonlyMap<string, string> = new Map(Object.entries({
  "green onion": ["scallion", "spring onion"],
  "chickpea": ["garbanzo bean", "garbanzo"],
  "flour": ["all purpose flour", "ap flour", "plain flour"],
  "sugar": ["granulated sugar", "white sugar", "white granulated sugar", "granulated white sugar"],
  "powdered sugar": ["confectioners sugar", "confectioner sugar", "icing sugar"],
  "brown sugar": ["light brown sugar"],
  "salt": ["table salt", "fine salt"],
  "kosher salt": ["coarse kosher salt", "diamond crystal kosher salt", "morton kosher salt"],
  "sea salt": ["fine sea salt"],
  "black pepper": ["ground pepper", "black peppercorn"],
  "red pepper flake": ["crushed red pepper", "chili flake", "red chili flake", "hot red pepper flake"],
  "extra virgin olive oil": ["evoo"],
  "vegetable oil": ["neutral oil", "neutral cooking oil"],
  "sesame oil": ["asian sesame oil"],
  "white vinegar": ["white distilled vinegar", "distilled white vinegar", "distilled vinegar"],
  "rice vinegar": ["unseasoned rice vinegar", "rice wine vinegar"],
  "chicken stock": ["chicken broth"],
  "beef stock": ["beef broth"],
  "vegetable stock": ["vegetable broth"],
  "mayonnaise": ["mayo"],
  "heavy cream": ["heavy whipping cream", "whipping cream"],
  "corn on the cob": ["corn cob", "ear corn"],
  "vanilla extract": ["vanilla", "pure vanilla extract"],
  "chipotle in adobo": ["chipotle pepper in adobo", "chipotle chili in adobo", "chipotle pepper in adobo sauce", "chipotle in adobo sauce"],
  "bell pepper": ["sweet bell pepper"],
  "boneless skinless chicken thigh": ["skinless boneless chicken thigh"],
  "boneless skinless chicken breast": ["skinless boneless chicken breast"],
} satisfies Record<string, string[]>).flatMap(([name, others]) => others.map((other) => [other, name] as const)));

const GROUND_SPICE = /^ground ((?:black |white )?pepper|allspice|cardamom|cayenne|cinnamon|coriander|cumin|nutmeg|paprika|turmeric)$/u;
const NAMED_CHILI = /\b(habanero|jalapeno|poblano|serrano) (?:pepper|chili)$/u;
const NAMED_CHEESE = /\b(asiago|brie|cheddar|cotija|feta|gouda|gruyere|halloumi|manchego|monterey jack|mozzarella|parmesan|pepper jack|provolone|ricotta) cheese$/u;

const collapse = (text: string) => text.trim().replace(/\s+/gu, " ");
const isPreparationWord = (word: string) => PREPARATIONS.has(word) || PREPARATION_ADVERBS.has(word);

function isNote(segment: string): boolean {
  return !segment || !PRODUCT_NOTE.test(segment) && (
    NOTE_OPENING.test(segment) || NOTE_ENDING.test(segment) || segment.split(" ").some((word) => PREPARATIONS.has(word)));
}

/** Keep the first choice of "A or B", completed from B when A is only an adjective. */
function firstChoice(name: string): string {
  const [first, second] = name.split(/\s+or\s+/u);
  if (!second) {
    return name;
  }
  const firstWords = first.split(" ");
  const secondWords = second.split(" ");
  if (firstWords.every((word) => DESCRIPTORS.has(word))) {
    const named = secondWords.findIndex((word) => !DESCRIPTORS.has(word));
    return secondWords.slice(Math.max(named, 0)).join(" ");
  }
  return secondWords.length > 1 && SHARED_NOUN_MODIFIERS.has(firstWords.at(-1) ?? "")
    ? `${first} ${secondWords.slice(1).join(" ")}`
    : first;
}

/** Drop size, quality, and preparation words around the ingredient, but never the whole name. */
function trimDescription(name: string): string {
  let remaining = name.split(" ");
  while (remaining.length > 1) {
    const [word, next] = remaining;
    const phrase = remaining.join(" ");
    if (PREPARED_PRODUCT.test(phrase) || word === "fresh" && FRESH_PRODUCT.test(phrase)) {
      break;
    }
    const isAdverb = PREPARATION_ADVERBS.has(word) && (word === "freshly" || isPreparationWord(next));
    if (!PREPARATIONS.has(word) && !SIZES.has(word) && !QUALITIES.has(word) && !isAdverb && word !== "and" &&
      !(word === "whole" && SIZES.has(next))) {
      break;
    }
    remaining = remaining.slice(1);
  }
  while (remaining.length > 1 && (isPreparationWord(remaining.at(-1)!) || remaining.at(-1) === "and")) {
    remaining = remaining.slice(0, -1);
  }
  return remaining.join(" ");
}

function splitUnitInName(name: string): { name: string; unit: string | null } {
  if (/^(?:cloves? (?:of )?garlic|garlic cloves?)$/u.test(name)) {
    return { name: "garlic", unit: "clove" };
  }
  const stick = name.match(/^sticks?\s+(?:of\s+)?(.*\bbutter)$/u);
  if (stick) {
    return { name: stick[1], unit: "stick" };
  }
  const celery = name.match(/^(celery) (?:rib|stalk|stick)s?$/u);
  if (celery) {
    return { name: celery[1], unit: "stalk" };
  }
  const leaves = name.match(new RegExp(`^((?:.+ )?(?:${LEAFY_INGREDIENTS})) (leaf|leaves|sprigs?)$`, "u"));
  // Bay and curry leaves are sold by that name.
  if (leaves && !/\b(?:bay|curry)$/u.test(leaves[1])) {
    return { name: leaves[1], unit: leaves[2].startsWith("sprig") ? "sprig" : "leaf" };
  }
  const before = name.match(UNITS_BEFORE_NAME);
  if (before) {
    return { name: name.slice(before[0].length), unit: before[1] };
  }
  const after = name.match(UNITS_AFTER_NAME);
  return after ? { name: after[1], unit: after[2] } : { name, unit: null };
}

export function singular(word: string): string {
  const irregular = IRREGULAR_SINGULARS.get(word);
  if (irregular) {
    return irregular;
  }
  if (word.length < 4 || SAME_IN_PLURAL.has(word) || !word.endsWith("s") || /(?:ss|us|is)$/u.test(word)) {
    return word;
  }
  if (word.endsWith("ies")) {
    return `${word.slice(0, -3)}y`;
  }
  return /(?:ch|sh|x|ss|zz|o)es$/u.test(word) ? word.slice(0, -2) : word.slice(0, -1);
}

function matchingName(displayName: string): string {
  const plain = displayName.normalize("NFD").replace(/\p{M}/gu, "").replace(/['’".]/gu, "").replace(/[-‐–]/gu, " ");
  // "Pepper" is the spice. "Peppers" are not.
  if (collapse(plain) === "pepper") {
    return "black pepper";
  }
  const name = collapse(plain).split(" ").map(singular).join(" ")
    .replace(GROUND_SPICE, "$1").replace(NAMED_CHILI, "$1").replace(NAMED_CHEESE, "$1");
  return SAME_INGREDIENT.get(name) ?? (name === "pepper" ? "peppers" : name);
}

function identify(name: string, unit: string): IngredientIdentity {
  const { normalizedName } = parseIngredientDetails(name.replace(/\*[^*]*\*?/gu, " "), { unit: unit || null });
  const productNotes: string[] = [];
  const withoutParentheses = normalizedName.replace(/\(([^()]*)\)?/gu, (_, note: string) => {
    const kept = collapse(note);
    if (PRODUCT_NOTE.test(kept)) {
      productNotes.push(kept);
    }
    return " ";
  });
  const segments = withoutParentheses.split(/[,;]/u).map(collapse).filter(Boolean);
  while (segments.length > 1 && segments[0].split(" ").every((word) => DESCRIPTORS.has(word))) {
    segments.splice(0, 2, `${segments[0]} ${segments[1]}`);
  }
  const [base = normalizedName, ...notes] = segments;
  productNotes.push(...notes.filter((note) => !isNote(note)));

  const described = trimDescription(firstChoice(collapse(base.replace(TRAILING_NOTE, "")) || base));
  // A size can hide a unit, as in "large garlic cloves", and a unit can hide a preparation.
  const { name: ingredient, unit: unitInName } = splitUnitInName(described);
  const displayName = trimDescription(ingredient);
  return {
    normalizedName: matchingName([...productNotes, displayName].join(" ")),
    displayName: titleCaseIngredientName([displayName, ...productNotes].join(", ")),
    unitInName,
  };
}

// Every recipe and pantry item is read again for each calculation, mostly with the same names.
const MAX_REMEMBERED = 5000;
const remembered = new Map<string, IngredientIdentity>();

/** Read which ingredient a name refers to, ignoring preparation, purpose, size, and plural wording. */
export function identifyIngredient(name: string, unit?: string | null): IngredientIdentity {
  const cleanUnit = collapse(unit ?? "").toLowerCase();
  const cacheKey = JSON.stringify([name, cleanUnit]);
  const known = remembered.get(cacheKey);
  if (known) {
    return known;
  }
  const identity = identify(name, cleanUnit);
  if (remembered.size >= MAX_REMEMBERED) {
    remembered.clear();
  }
  remembered.set(cacheKey, identity);
  return identity;
}
