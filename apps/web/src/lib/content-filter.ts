import {
  ALLOWED_PHRASES, HARMFUL_SUBSTANCES, HOUSEHOLD_CHEMICALS, OFFENSIVE_NAMES, OFFENSIVE_WORDS, OFFENSIVE_WORDS_EXCEPT_IN_NAMES,
} from "@/lib/blocked-words";

/**
 * How strictly text is checked. "text" is for prose such as recipe steps, where naming a poison can be safety advice.
 * "food" is anything someone keeps, buys or cooks, and "ingredient" is what goes into a recipe.
 */
type ContentKind = "personName" | "text" | "food" | "ingredient";
export type ContentField = { kind: ContentKind; text: string | null | undefined };

/** Text that Pantry does not allow. The message can be shown to the person as it is. */
export class ContentBlockedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContentBlockedError";
  }
}

/** Characters people swap for a letter. */
const LOOKALIKES: Partial<Record<string, string>> = { a: "a4@", e: "e3", i: "i1!", l: "l1", o: "o0", s: "s5$", t: "t7" };
const MIN_SPACED_LETTERS = 4;

const letterPattern = (letter: string) => `[${LOOKALIKES[letter] ?? letter}]`;

/** Allows one mark between letters, and stretched letters. A doubled letter is left alone, since it often makes another word. */
function wordPattern(word: string): string {
  return (word.match(/(.)\1*/gu) ?? []).map((run) => {
    const letter = letterPattern(run[0]);
    return run.length === 1 ? `${letter}(?:${letter}{2,})?` : `${letter}{${run.length},}`;
  }).join("[._*-]?");
}

function compile(entries: readonly string[]): RegExp {
  const patterns = entries.flatMap((entry) => {
    const whole = entry.split(" ").map(wordPattern).join("[\\s._-]*");
    // "c o c a i n e". Shorter words spelled out like this are more likely to be something else.
    const isSpelledOut = !entry.includes(" ") && entry.length >= MIN_SPACED_LETTERS;
    return isSpelledOut ? [whole, Array.from(entry, letterPattern).join("[\\s._*-]+")] : [whole];
  });
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${patterns.join("|")})[s5$z]?(?![\\p{L}\\p{N}])`, "gu");
}

const offensive = [...OFFENSIVE_WORDS, ...OFFENSIVE_WORDS_EXCEPT_IN_NAMES];
const patterns: Record<ContentKind, RegExp> = {
  personName: compile([...OFFENSIVE_WORDS, ...OFFENSIVE_NAMES]),
  text: compile(offensive),
  food: compile([...offensive, ...HARMFUL_SUBSTANCES]),
  ingredient: compile([...offensive, ...HARMFUL_SUBSTANCES, ...HOUSEHOLD_CHEMICALS]),
};

/** Lower case, without accents, apostrophes or invisible characters. `starts` maps each character back to the original. */
function simplify(text: string) {
  let simple = "";
  const starts: number[] = [];
  let position = 0;
  for (const character of text) {
    const kept = character.normalize("NFKD").toLowerCase().replace(/[\p{M}\p{Cf}'’‘`]/gu, "");
    simple += kept;
    starts.push(...Array<number>(kept.length).fill(position));
    position += character.length;
  }
  return { simple, starts };
}

type BlockedMatch = { key: string; text: string };

function findBlocked({ kind, text }: ContentField): BlockedMatch[] {
  if (!text) {
    return [];
  }
  const { simple, starts } = simplify(text);
  const checked = ALLOWED_PHRASES.reduce((current, phrase) => current.replace(phrase, (match) => "\u0001".repeat(match.length)), simple);
  return [...checked.matchAll(patterns[kind])]
    // An amount such as "15d" is not a word with swapped letters.
    .filter(([match]) => (match.match(/\p{L}/gu) ?? []).length >= 2)
    .map((match) => ({
      key: match[0],
      text: text.slice(starts[match.index], (starts[match.index + match[0].length - 1] ?? text.length) + 1),
    }));
}

/** The first blocked words in the text, as they were typed, or null when all of it is allowed. */
export function findBlockedText(fields: ContentField[]): string | null {
  return fields.flatMap(findBlocked)[0]?.text ?? null;
}

/**
 * Throws when the text has words Pantry does not allow. Pass what is already saved when changing something,
 * so words from before the filter do not stop other edits. It is only read when something is blocked.
 */
export async function assertContentAllowed(fields: ContentField[], readSaved?: () => Promise<ContentField[]>): Promise<void> {
  const blocked = fields.flatMap(findBlocked);
  if (!blocked.length) {
    return;
  }
  const saved = new Set((await readSaved?.() ?? []).flatMap(findBlocked).map(({ key }) => key));
  const added = blocked.find(({ key }) => !saved.has(key));
  if (added) {
    throw new ContentBlockedError(`Pantry can’t save “${added.text}”. Please remove or change it.`);
  }
}

type FoodContent = {
  name: string;
  quantity?: string | null;
  unit?: string | null;
  brand?: string | null;
  modifiers?: string[];
  location?: string | null;
};

/** Everything written about one food. */
export function foodContent({ name, quantity, unit, brand, modifiers = [], location }: FoodContent, kind: "food" | "ingredient" = "food"): ContentField[] {
  return [name, quantity, unit, brand, ...modifiers, location].map((text) => ({ kind, text }));
}

export function recipeContent(recipe: { name: string; description?: string | null; instructions: string[]; ingredients: FoodContent[] }): ContentField[] {
  return [
    { kind: "food", text: recipe.name },
    ...[recipe.description, ...recipe.instructions].map((text) => ({ kind: "text" as const, text })),
    ...recipe.ingredients.flatMap((ingredient) => foodContent(ingredient, "ingredient")),
  ];
}

export function contentBlockedResponse(error: ContentBlockedError, headers?: HeadersInit): Response {
  return Response.json({ error: error.message, code: "CONTENT_BLOCKED" }, { status: 422, headers });
}
