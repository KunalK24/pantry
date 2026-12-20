# Data models

The schema is `apps/web/prisma/schema.prisma`; this is an overview. Every user-owned record is deleted with its user.

## Accounts

- **User**: email and password hash. Sign-up needs an approved email (**ApprovedEmail**).
- **Session**: a signed-in browser or phone. Web uses a cookie; mobile sends the token as a bearer header.
- **PasswordResetToken**: a one-time, short-lived link sent by email.
- **AuthRateLimit**: counts attempts at sign-in, sign-up, and password reset.

## Recipes

- **Recipe**: name, description, meal type, time, servings, instructions, favorite.
- **RecipeIngredient**: one line of a recipe, in order (`position`), with quantity, unit, brand, modifiers, and package size. Points to an **Ingredient**.
- **Ingredient**: a normalized ingredient name shared across recipes, so "Scallions" and "green onion" match.
- **RecipeImage**: the recipe's photo and its small WebP copy (`thumbnail`, empty for older photos).

## Pantry

- **PantryItem**: something the user has, with quantity, unit, location, package size, and expiry date.

## Planning and cooking

- **WeeklyPlan**: one per user per week (Monday start), with a revision number that guards against overwriting changes made elsewhere.
- **PlannedMeal**: a recipe on a day, optionally in a meal slot and with planned servings.
- **CookedMeal**: a record that a meal was cooked, and the pantry stock it used, so it can be undone.

## Grocery lists

- **GroceryList**: a named list with a revision number and a shopping trip number.
- **GroceryListRecipe**: a recipe on the list, added by hand or from an imported weekly plan.
- **GroceryItem**: one line to buy. Calculated items are keyed by ingredient and unit; manual items have keys starting with `custom:`. Stores the user's quantity changes, whether it is checked, and whether it was removed.
- **GroceryPantryTransfer**: purchases already moved to the pantry this trip, so they are not added twice.

## Background work

- **AiJob**: an AI import (recipe or pantry photo) and its result, kept for a short time so the user can review it.
