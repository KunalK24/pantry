# Pantry style

## The kitchen shelf

Pantry looks like a kitchen shelf on web and mobile: colour-block walls, a wooden plank, and flat food drawings standing on it. Each section keeps one shelf colour so people know where they are.

| Section | Shelf | Text on it |
| --- | --- | --- |
| Home, account, sign-in | Forest green `#1d4435` | Cream |
| Recipes, and Cook from your pantry on Home | Terracotta `#a04d38` | White |
| Pantry | Mustard cream `#ebd5a3` | Ink |
| Planner | Plum `#5d3e48` | Cream |
| Today, on Home | Linen `#ebe3d0` | Ink |
| Friends, on Home | Clay pink `#e8c3ad` | Ink |
| Groceries | Sage `#cfdccb` | Ink |

- Drawings follow real data where they can: a location's shelf shows what is stored there, a recipe without a photo shows its main ingredients, and the grocery shelf fills as items are ticked. `packages/shared/src/food-art.ts` picks the drawing for a name.
- Show a food's drawing only when it really looks like that food. Anything else gets the plain paper bag (`unknownFoodArt`), because a wrong picture is worse than none. When adding a word to `food-art.ts`, add a test for it and for names that contain it ("rice vinegar" is a bottle).
- "Use soon" and "Expired" are separate shelves: mustard for food that is still good, blush for food past its date. Split them with `splitExpiring`.
- Fresh vegetables, herbs and fruit are the exception: they borrow the closest drawing, such as leafy greens for okra.
- The web planner is a shelf for each day, read across in pairs (Monday and Tuesday, then Wednesday and Thursday), with Sunday centered under them, in one column below 64rem. Each day lists its meals in one column, with the meal type as a label. Do not draw a slot for every meal type: most days have one or two meals.
- Home sections keep their coloured wall and plank whether empty or full. Recipe cards stand on the plank in a cream frame. Recipe cards are warm cream (`--recipe-card` on the web, `colors.recipeCard` on mobile) everywhere; form cards and dialog bodies stay white. On the web there is no food beside them, and `HomeFoodRow` draws the food in empty sections at the size it has in the Home header.
- Friends have no page of their own. Home shows what they shared in the last week, Recipes has a **My recipes / From friends** switch, and Account is where people are added and removed. Sharing is a small, plain switch beside the actions on each recipe's own page (no coloured card, so it does not read as a warning), and the **Shared with friends** filter finds what is shared. Say "shared with friends", never "public". On a friend's recipe say "Shared by", never "From" or "By", so the friend is not taken for its author; the source line credits where it came from.
- Account opens with who is signed in and what they have saved, then **Friends**, then **Settings**, then Delete account on its own. Web and mobile keep the same order.
- A staple is assumed, never measured. Say so wherever it counts ("Assumes 2 staples", "One of your staples, so assumed on hand") and never show it as a pantry amount. On a grocery list it goes under **Check at home first**, the same as anything else that may already be at home.
- The guide (web `FirstUseGuide.tsx`, mobile `guide/steps.ts`) names controls by their exact labels. When a label or flow changes, update its step on that platform. Number only what is done in order; put another way to do it, or something worth knowing, in the step’s tip.
- Recipes on a grocery list are names and amounts only, without drawings.
- Drawings are decoration. Hide them from screen readers and never use one as the only label.
- Food only moves when it first lands on a shelf, and not at all when the person asks for reduced motion.
- Shelves go in headers, summaries and empty states, including the header of a dialog, sheet or menu. Keep what is below that header plain so forms and lists stay quick to use.
- On mobile, every sheet, menu and small dialog opens under a shelf in its section’s tone. Use `SheetHeader` for full sheets and `SheetTop` for bottom sheets and dialogs (`ui/sheet.tsx`), and `showActionMenu` for menus. Bottom sheets open through `BottomSheet`, which dims the page in place while the card slides up. Native alerts are only for confirmations and errors. Take the colour of selected chips, tabs and rows from `toneAccents`; the main action button stays green, except on terracotta headers, where it is mustard.
- On mobile, text boxes use `FormInput` (`ui/form.tsx`): warm paper with a tan border, white with a green border while typing.
- Mustard marks "ready to cook", "use soon" and the main action on a dark shelf. Terracotta marks expired items.

To add or change a drawing, edit `apps/web/src/components/FoodArt.tsx`, then run `pnpm --filter @pantry/web food-art:export` to update the mobile images. Do not edit `apps/mobile/assets/food` or `apps/mobile/src/theme/food-images.ts` by hand.

On mobile, use `ScreenHeader` for tab headers, `Shelf.tsx` for `FoodRow`, `Plank` and `EmptyShelf`, and `theme/colors.ts` for colours. Set the status bar with the `statusBarStyle` screen option; the `StatusBar` component has no effect in this iOS build.

## Web

Use the shared classes in `apps/web/src/app/globals.css` for new signed-in screens.

| Element | Standard |
| --- | --- |
| Page container | `.pantry-page` (72rem) for all main pages; add `.pantry-page-form` (48rem) for focused forms |
| Page header | `ShelfHeader` with the section's tone; put the page's main actions inside it |
| Page gutters | Provided by `SignedInShell`; do not add another horizontal page gutter |
| Page title | `.pantry-page-title` (Georgia, 2.25–3.5rem) |
| Header to content | `.pantry-page-content` (2rem) |
| Major sections | 2rem between sections; 1rem between cards |
| Main actions | `.pantry-button-primary`, `.pantry-button-secondary`, `.pantry-button-destructive` |
| Dialog | `.pantry-dialog` (42rem); compact picker 36rem; long form 48rem |
| Dialog close | `.pantry-dialog-close`, with a visible “Close” label |
| Loading area | `.pantry-loading` with `role="status"` |

Recipe titles should sit below page titles in the type hierarchy.

For editable dialogs, route Close, Cancel, and Escape through the same close request. If a draft has changes, offer **Keep editing** and **Discard changes** before closing. Keep focus on the confirmation when it opens and return focus to the original control when it closes. Dialogs that only select existing items can close immediately.
