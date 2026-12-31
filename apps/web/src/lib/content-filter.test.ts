import { describe, expect, it } from "vitest";

import { assertContentAllowed, ContentBlockedError, type ContentField, findBlockedText, foodContent, recipeContent } from "@/lib/content-filter";

const find = (kind: ContentField["kind"], text: string) => findBlockedText([{ kind, text }]);
const kinds = ["personName", "text", "food", "ingredient"] as const;

describe("findBlockedText", () => {
  it.each(["You faggot", "NIGGER", "sieg heil", "Kill all Muslims", "I'm going to kill you", "I’ll stab you", "kill yourself", "hardcore porn", "slut", "suck my dick"])(
    "blocks %s everywhere", (text) => {
      for (const kind of kinds) {
        expect(find(kind, text)).not.toBeNull();
      }
    });

  it.each([
    ["Cocaine", "Cocaine"], ["pure c0caine", "c0caine"], ["c.o.c.a.i.n.e", "c.o.c.a.i.n.e"], ["c o c a i n e", "c o c a i n e"], ["côcàïne", "côcàïne"],
    ["coc\u200baine", "coc\u200baine"], ["cocaaaaine", "cocaaaaine"], ["her0in, 2 g", "her0in"], ["LSD tabs", "LSD"], ["l5d", "l5d"],
    ["ratpoison", "ratpoison"], ["Rat-Poison", "Rat-Poison"], ["magic mushrooms", "magic mushrooms"], ["THC gummies", "THC"], ["Cannabis butter", "Cannabis"],
    ["cyanide", "cyanide"], ["crystal meth", "crystal meth"],
  ])("blocks %s as food and quotes what was typed", (text, blocked) => {
    expect(find("food", text)).toBe(blocked);
    expect(find("ingredient", text)).toBe(blocked);
  });

  it("allows naming a poison in steps and descriptions", () => {
    expect(find("text", "Raw kernels contain cyanide. Never store near rat poison or bleach.")).toBeNull();
  });

  it.each(["bleach", "Ammonia", "drain cleaner", "laundry pods", "weed killer"])("blocks %s only as a recipe ingredient", (text) => {
    expect(find("ingredient", text)).not.toBeNull();
    expect(find("food", text)).toBeNull();
  });

  it.each([
    // Food and drink
    "Poppy seeds", "Opium poppy seeds", "Hemp seeds", "Hemp milk", "CBD oil", "Cannabis sativa seed oil", "Nutmeg", "Wild mushrooms", "Red wine", "Vodka", "Coke", "Diet Coke",
    "Dandelion weeds", "Seaweed", "sea weed butter", "Spices", "spice", "Kaffir lime leaves", "Arroz negro", "Spotted dick", "Cock-a-leekie soup", "Coq au vin",
    "Faggots and peas", "Faggots in onion gravy", "Pork faggots", "Homo milk", "Slutty brownies", "Broccoli rape", "Rapeseed oil", "Chicken breast", "Rump roast", "Pork butt", "Crack chicken", "Ecstasy cake",
    "One pot brownies", "Corned beef hash", "Hash browns", "Jerk chicken", "Monterey Jack", "Ammonium bicarbonate", "Baker's ammonia", "Bleached flour", "Unbleached flour",
    "Bleach-free flour", "Lye", "THC-free gummies", "Pedos de monja", "Hello Dolly bars", "Nigella seeds", "Nigiri", "Basmati rice", "Chinkiang vinegar",
    // Cocktails
    "Sex on the Beach", "Porn Star Martini", "Pornstar martini", "Blow Job shot", "Screaming Orgasm", "Arsenic and Old Lace", "Molotov cocktail", "Death in the Afternoon",
    // Kitchen talk
    "food porn", "Beat the eggs until stiff", "Retard the dough overnight", "Then you retard the dough", "Take the jerk off the grill", "The kitchen will be spic and span",
    "Leave a chink in the foil", "Don't kill yourself kneading it", "This cake will kill you", "Kill the heat", "Shoot for 165°F", "damn good, holy shit", "whore's pasta",
    // Places, people and amounts
    "Scunthorpe", "Niger", "Nigeria", "Essex", "Sussex", "heroine", "therapist", "Pakistan", "15 d", "15d", "5 lb", "1.5 l", "2 1/2",
  ])("allows %s", (text) => {
    for (const kind of kinds.slice(1)) {
      expect(find(kind, text), kind).toBeNull();
    }
  });

  it.each(["Dick Cox", "Joe Coke", "Mary Weed", "Kike Hernández", "Van Dyke", "Gaylord", "Alan Cumming", "Cassius Coon", "Paki", "Jane Hoare", "Dong Wang", "Nguyễn Phúc", "José", "Bong", "Seymour Butts"])(
    "allows the name %s", (text) => expect(find("personName", text)).toBeNull());

  it.each(["Hitler", "F.u.c.k", "Big Penis", "wh0re"])("blocks the name %s", (text) => expect(find("personName", text)).not.toBeNull());

  it("stays quick on the longest recipe", () => {
    const started = performance.now();
    for (const filler of ["a ", "s", "i will ", "c.o.", "kill all "]) {
      find("ingredient", filler.repeat(20_000 / filler.length));
    }
    expect(performance.now() - started).toBeLessThan(2_000);
  });
});

describe("assertContentAllowed", () => {
  it("names the words to change", async () => {
    await expect(assertContentAllowed(foodContent({ name: "Milk", brand: "Heroin Farms" }))).rejects.toThrow(
      new ContentBlockedError("Pantry can’t save “Heroin”. Please remove or change it."));
  });

  it("lets words saved before the filter stay, but not new ones", async () => {
    const saved = async () => foodContent({ name: "Cocaine" });
    await expect(assertContentAllowed(foodContent({ name: "cocaine", quantity: "2" }), saved)).resolves.toBeUndefined();
    await expect(assertContentAllowed(foodContent({ name: "cocaine", brand: "heroin" }), saved)).rejects.toThrow("heroin");
  });

  it("checks every part of a recipe", () => {
    const recipe = { name: "Soup", description: "Good", instructions: ["Boil"], ingredients: [{ name: "Water", unit: "cup", modifiers: ["cold"] }] };
    expect(findBlockedText(recipeContent(recipe))).toBeNull();
    for (const change of [
      { name: "Meth soup" }, { description: "for sluts" }, { instructions: ["Boil", "kill yourself"] },
      { ingredients: [{ name: "Bleach" }] }, { ingredients: [{ name: "Water", unit: "g cocaine" }] }, { ingredients: [{ name: "Water", modifiers: ["THC"] }] },
    ]) {
      expect(findBlockedText(recipeContent({ ...recipe, ...change })), JSON.stringify(change)).not.toBeNull();
    }
  });
});
