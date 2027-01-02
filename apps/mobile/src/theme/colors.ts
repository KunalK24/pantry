/** The app's light palette. The app is locked to light mode until there is a dark palette. */
export const colors = {
  background: "#fbfaf6",
  surface: "#ffffff",
  /** Recipe cards: warmer than the page, lighter than the cream lettering. */
  recipeCard: "#fff8ea",
  surfaceMuted: "#f0ede3",
  border: "#e5e1d8",
  text: "#1c2c24",
  textMuted: "#5d6b61",
  primary: "#1d4435",
  primarySoft: "#e4ede5",
  onPrimary: "#fff4df",
  accent: "#a04d38",
  mustard: "#ecc068",
  mustardSoft: "#f4ead0",
  /** A note on a recipe: its paper, the papers under it, the lines ruled on it, small print, and the writing. */
  note: "#f7dc94",
  noteLine: "#dfbd68",
  noteUnder: "#f0cf7c",
  noteMuted: "#5b4a20",
  pencil: "#45443f",
  plum: "#5d3e48",
  plumSoft: "#efe3e6",
  sage: "#cfdccb",
  plank: "#d18d55",
  plankEdge: "#a9643a",
  warning: "#7a4f16",
  warningSoft: "#f8e3b4",
  danger: "#a12f2f",
  dangerSoft: "#f8e9e5",
  /** Form fields: warm paper that turns white while it is being filled in. */
  field: "#faf6ea",
  fieldBorder: "#ddd4be",
  fieldFocus: "#35644f",
  label: "#334238",
} as const;

/** Each tab's shelf, plus Home's own: its wall, the disc behind the food, and text that reads on both. */
export const shelfTones = {
  home: { wall: "#1d4435", disc: "#2b5d48", text: "#fff4df", isDark: true },
  recipes: { wall: "#a04d38", disc: "#b45f48", text: "#ffffff", isDark: true },
  pantry: { wall: "#ebd5a3", disc: "#e2c07a", text: "#1c2c24", isDark: false },
  /** Today's meals and friends on Home; no tab has these. */
  today: { wall: "#ebe3d0", disc: "#f3eddf", text: "#1c2c24", isDark: false },
  friends: { wall: "#e8c3ad", disc: "#f0d3c2", text: "#1c2c24", isDark: false },
  planner: { wall: "#5d3e48", disc: "#714f5a", text: "#fff4df", isDark: true },
  groceries: { wall: "#cfdccb", disc: "#dfe9da", text: "#1c2c24", isDark: false },
} as const;
export type ShelfTone = keyof typeof shelfTones;

/** A section's colour inside its sheets and menus: `fill` for what is chosen, `soft` behind icons, `ink` on `soft`. */
const greenAccent = { fill: colors.primary, onFill: colors.onPrimary, soft: colors.primarySoft, ink: colors.primary };
export const toneAccents: Record<ShelfTone, { fill: string; onFill: string; soft: string; ink: string }> = {
  home: greenAccent,
  today: greenAccent,
  friends: greenAccent,
  recipes: { fill: colors.accent, onFill: "#ffffff", soft: "#f6e8e2", ink: colors.accent },
  pantry: { fill: colors.mustard, onFill: colors.text, soft: colors.mustardSoft, ink: colors.warning },
  planner: { fill: colors.plum, onFill: colors.onPrimary, soft: colors.plumSoft, ink: colors.plum },
  groceries: { fill: colors.primary, onFill: colors.onPrimary, soft: "#dfe9da", ink: colors.primary },
};
