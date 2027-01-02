import type { FoodArtName } from "@pantry/shared/food-art";

import type { ShelfTone } from "@/theme/colors";

export type GuideStep = {
  href: "/recipes" | "/pantry" | "/meal-planner" | "/grocery-list" | "/home";
  /** The tab's own name. */
  tab: string;
  title: string;
  intro: string;
  tone: ShelfTone;
  foods: FoodArtName[];
  /** Done one after another. Names buttons by their labels in the app, so keep the two the same. */
  actions: { title: string; detail: string }[];
  /** Another way to do it, or something worth knowing. It has no number because it isn't part of the sequence. */
  tip: { lead: string; detail: string };
};

/** The same five steps as the web guide (`FirstUseGuide.tsx`), with this app's own controls. */
export const guideSteps: GuideStep[] = [
  {
    href: "/recipes",
    tab: "Recipes",
    title: "Save a recipe",
    intro: "Start your recipe book with something you like to cook.",
    tone: "recipes",
    foods: ["bowl", "books", "basil"],
    actions: [
      { title: "Tap + on Recipes", detail: "Choose “Import from link, photo or text”." },
      { title: "Tap Import", detail: "Add your link, photo or text first. Pantry turns it into a draft." },
      { title: "Tap Save", detail: "Fix anything that looks wrong first. It goes into your recipe book, ready to plan." },
    ],
    tip: { lead: "Rather type it in?", detail: "Tap + and choose “Write a recipe”." },
  },
  {
    href: "/pantry",
    tab: "Pantry",
    title: "Stock your pantry",
    intro: "Tell Pantry what you have, and it can show what you’re ready to cook.",
    tone: "pantry",
    foods: ["beans", "rice", "oil"],
    actions: [
      { title: "Tap + on Pantry", detail: "Choose “Import from a photo”, then add a photo of your groceries. Just been shopping? Choose “Scan a receipt” instead." },
      { title: "Tap Find items", detail: "Pantry lists what it sees. Fix names and amounts, and untick anything you don’t want." },
      { title: "Tap Add to pantry", detail: "They go onto your pantry shelves." },
    ],
    tip: { lead: "Just one thing to add?", detail: "Tap + and choose “Add an item”. Pantry guesses a use-by date for fresh food, and can remind you before it’s due." },
  },
  {
    href: "/meal-planner",
    tab: "Planner",
    title: "Plan your week",
    intro: "Put recipes and other meals on the days you want them.",
    tone: "planner",
    foods: ["pot", "carrots", "milk"],
    actions: [
      { title: "Pick a day", detail: "Tap it in the week at the top." },
      { title: "Tap Add a meal", detail: "Choose a recipe. Having leftovers or takeout? Choose “A meal without a recipe”. Your plan saves as you go." },
      { title: "Tap Add to list", detail: "When the week looks right, send its ingredients to a grocery list." },
    ],
    tip: { lead: "Making it again?", detail: "Tap ••• on a meal to copy it to other days." },
  },
  {
    href: "/grocery-list",
    tab: "Groceries",
    title: "Go shopping",
    intro: "Your list groups what you need and checks it against your pantry.",
    tone: "groceries",
    foods: ["greens", "bread", "apple"],
    actions: [
      { title: "Open a list", detail: "Don’t have one yet? Tap New list." },
      { title: "Fill your list", detail: "Type in “Add an item”, or tap + to add this week’s plan or a recipe." },
      { title: "Tick things off", detail: "Tap each item as it goes in your cart." },
      { title: "Move it to your pantry", detail: "Tap Add to pantry to move what you’ve ticked, even if the list isn’t finished. Or tap Scan receipt to add everything you bought." },
    ],
    tip: { lead: "More than one list?", detail: "Tap the list’s name at the top to switch, or to start a new one." },
  },
  {
    href: "/home",
    tab: "Home",
    title: "Cook what you have",
    intro: "Home brings it all together each day.",
    tone: "home",
    foods: ["pasta", "tomatoes", "oil"],
    actions: [
      { title: "Open a recipe", detail: "Choose one planned for Today, or one under “Cook from your pantry”." },
      { title: "Tap Start cooking", detail: "Follow it a step at a time while the screen stays on." },
      { title: "Tap Mark as cooked", detail: "Check what’s left of each ingredient, so your pantry stays right." },
    ],
    tip: { lead: "Using things up?", detail: "Use soon shows food near its date. Anything past its date is under Expired." },
  },
];
