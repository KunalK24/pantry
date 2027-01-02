# Data models

The schema is `apps/web/prisma/schema.prisma`; this is an overview. Every user-owned record is deleted with its user.

## Accounts

- **User**: email and password hash. Sign-up needs an approved email (**ApprovedEmail**).
- **Session**: a signed-in browser or phone. Web uses a cookie; mobile sends the token as a bearer header.
- **PasswordResetToken**: a one-time, short-lived link sent by email.
- **AuthRateLimit**: counts attempts at sign-in, sign-up, and password reset.

## Friends

- **Friendship**: two rows per pair, one for each person, so "my friends" is always a lookup by `userId`.
- **FriendInvite**: a one-time link that expires after 7 days. Only a hash of its token is stored. Each person has at most 20 open, and a new one replaces the oldest.
- **UserBlock**: someone who can no longer connect with the person who blocked them.
- **ContentReport**: a reported recipe or person, with a copy of the content as it was. It outlives the recipe and the accounts.

## Recipes

- **Recipe**: name, description, meal type, time, servings, instructions (can be empty), favorite.
  `savedFromRecipeId` marks a copy: of a friend's recipe, or of one from Pantry's own collection, which is a file and not a table ([recipe-bank.md](recipe-bank.md)).
  `notes` are up to three private reminders for the owner. Friends never see or copy them, and editing the recipe leaves them alone.
- **RecipeShare**: exists while friends can see the recipe. It is separate so sharing does not change when the recipe was last edited.
- **RecipeIngredient**: one line of a recipe, in order (`position`), with quantity, unit, brand, modifiers, and package size. Points to an **Ingredient**.
- **Ingredient**: a normalized ingredient name shared across recipes, so "Scallions" and "green onion" match.
- **RecipeImage**: the recipe's photo and its small WebP copy (`thumbnail`, empty for older photos). `isFromSource` marks an older picture copied from an imported page, which friends do not see.

## Pantry

- **PantryItem**: something the user has, with quantity, unit, location, package size, and expiry date.
- **Staple**: a food the person says they always have, such as salt. It has a name but no amount. Recipes count it as on hand, grocery lists ask to check it at home, and cooking only subtracts it if it is also a pantry item. Names must match exactly after normalizing, so "salt" does not cover "salted butter" or "kosher salt". Nobody has staples until they add them.

## Planning and cooking

- **WeeklyPlan**: one per user per week (Monday start), with a revision number that guards against overwriting changes made elsewhere.
- **PlannedMeal**: a recipe on a day, optionally in a meal slot and with planned servings.
- **SimpleMeal**: a meal planned without a recipe, such as leftovers: a name, a day, an optional meal slot and an optional list of ingredients as they were typed. An amount in one, such as "1 cup yogurt", is read when it is needed for groceries or the pantry. It is saved with the rest of the week and keeps its id when the week is saved again.
- **CookedMeal**: a record that a meal was cooked (or a meal without a recipe was done), and the pantry stock it used, so it can be undone. It points to a recipe or a SimpleMeal.

## Grocery lists

- **GroceryList**: a named list with a revision number and a shopping trip number.
- **GroceryListRecipe**: a recipe on the list, added by hand or from an imported weekly plan.
- **GroceryItem**: one line to buy. Calculated items are keyed by ingredient and unit; manual items have keys starting with `custom:`. Stores the user's quantity changes, whether it is checked, and whether it was removed.
- **GroceryPantryTransfer**: purchases already moved to the pantry this trip, so they are not added twice.

## Background work

- **AiUsage**: what an account's AI imports cost in a month, one row for each kind of import. Costs are in millionths of a US dollar. An import that times out counts as an estimate, since it can still be billed.
- **AiJob**: a short-lived record that a saved receipt leaves for a day, holding only how many items were saved, so the same save cannot run twice. AI imports no longer leave one.
- **ReceiptCorrection**: what someone decided about a receipt line at a store: the name, unit, size and place to use, or to leave it out. Only what they changed is set, and never how many they bought. `receiptText` is the printed wording in lower case without spaces or punctuation. Private to that person.
