import { randomUUID } from "node:crypto";

import type { FriendRecipeDetail, FriendRecipePage } from "@pantry/shared/friends";
import { recipeMealTypes } from "@pantry/shared/recipe";

import { Prisma } from "@/generated/prisma/client";
import { ContentBlockedError, findBlockedText, recipeContent } from "@/lib/content-filter";
import { calculateIngredientAvailability, calculateRecipeAvailability, indexPantry } from "@/lib/grocery-list";
import { takePage } from "@/lib/page-cursor";
import { prisma } from "@/lib/prisma";
import { notHeld } from "@/lib/report-evidence";
import { withoutPhotoMetadata } from "@/lib/recipe-thumbnail";
import type { FriendRecipeQuery, ShareRecipesInput } from "@/schemas/friends";
import { FriendError, friendSelect, notCopiedFrom, sharedWith, toFriend } from "@/services/friend-service";
import { listPantryItems } from "@/services/pantry-item-service";
import { listedRecipeSelect, serializeListedRecipe } from "@/services/recipe-service";
import { recipeSearchFilter, summarizeRecipe } from "@/services/recipe-summary-service";
import { getStapleNames } from "@/services/staple-service";

const friendRecipeSelect = {
  ...listedRecipeSelect,
  image: { select: { updatedAt: true, isFromSource: true } },
  share: { select: { recipeId: true, sharedAt: true } },
  user: { select: friendSelect },
} satisfies Prisma.RecipeSelect;

type FriendRecipeRow = Prisma.RecipeGetPayload<{ select: typeof friendRecipeSelect }>;

/** Leaves out what is private to the owner, and any photo that belongs to the site a recipe was imported from. */
function toFriendRecipe({ user, share, image, ...row }: FriendRecipeRow, seenAt: Date | null) {
  const sharedAt = share?.sharedAt ?? new Date(0);
  return {
    ...serializeListedRecipe({ ...row, share, image: image?.isFromSource ? null : image }),
    isFavorite: false,
    sharedAt,
    owner: toFriend(user),
    isNew: !seenAt || sharedAt > seenAt,
  };
}

async function findFriendRecipes(userId: string, where: Prisma.RecipeWhereInput) {
  const [me, rows] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { friendsSeenAt: true } }),
    prisma.recipe.findMany({ where: { AND: [sharedWith(userId), where] }, select: friendRecipeSelect }),
  ]);
  return rows.map((row) => toFriendRecipe(row, me?.friendsSeenAt ?? null));
}

/** Friends' recipes for Home, newest shared first, without any this person has already saved. */
export async function listUnsavedFriendRecipes(userId: string) {
  const [recipes, saved] = await Promise.all([
    findFriendRecipes(userId, notCopiedFrom(userId)),
    prisma.recipe.findMany({ where: { userId, savedFromRecipeId: { not: null } }, select: { savedFromRecipeId: true } }),
  ]);
  const savedIds = new Set(saved.map(({ savedFromRecipeId }) => savedFromRecipeId));
  return recipes.filter(({ id }) => !savedIds.has(id))
    .sort((left, right) => right.sharedAt.getTime() - left.sharedAt.getTime() || left.id.localeCompare(right.id));
}

/** Friends' recipes, newest shared first, checked against this person's own pantry. */
export async function listFriendRecipes(userId: string, query: FriendRecipeQuery): Promise<FriendRecipePage> {
  const [recipes, pantryItems, staples] = await Promise.all([
    findFriendRecipes(userId, {
      AND: [notCopiedFrom(userId), recipeSearchFilter(query.q), query.friendId ? { userId: query.friendId } : {}],
    }),
    listPantryItems(userId),
    getStapleNames(userId),
  ]);
  const pantry = indexPantry(pantryItems, staples);
  const page = takePage(recipes, ({ id, sharedAt }) => [-sharedAt.getTime(), id], query);
  return {
    recipes: page.rows.map((recipe) => ({ ...summarizeRecipe(recipe, pantry), owner: recipe.owner, isNew: recipe.isNew })),
    nextCursor: page.nextCursor,
    total: recipes.length,
  };
}

const savedCopy = (userId: string, savedFromRecipeId: string) => prisma.recipe.findUnique({
  where: { userId_savedFromRecipeId: { userId, savedFromRecipeId } },
  select: { id: true },
});

export async function getFriendRecipe(userId: string, recipeId: string): Promise<FriendRecipeDetail> {
  const [row, pantryItems, staples, copy] = await Promise.all([
    prisma.recipe.findFirst({
      where: { id: recipeId, ...sharedWith(userId) },
      select: { ...friendRecipeSelect, instructions: true, sourceUrl: true },
    }),
    listPantryItems(userId),
    getStapleNames(userId),
    savedCopy(userId, recipeId),
  ]);
  if (!row) {
    throw new FriendError("not_found");
  }
  const { instructions, sourceUrl, ...listed } = row;
  const recipe = toFriendRecipe(listed, null);
  const pantry = indexPantry(pantryItems, staples);
  const { available, total } = calculateRecipeAvailability(recipe, pantry);
  return {
    id: recipe.id,
    name: recipe.name,
    description: recipe.description,
    mealType: recipeMealTypes.find((mealType) => mealType === recipe.mealType) ?? null,
    timeMinutes: recipe.timeMinutes,
    servings: recipe.servings,
    isFavorite: false,
    imageUrl: recipe.imageUrl,
    imageVersion: recipe.imageVersion,
    instructions,
    sourceUrl,
    ingredients: recipe.ingredients,
    owner: recipe.owner,
    availability: { ingredients: calculateIngredientAvailability(recipe, pantry), available, total },
    savedRecipeId: copy?.id ?? null,
  };
}

const sharedContentSelect = {
  name: true, description: true, instructions: true, sourceUrl: true,
  ingredients: { select: {
    quantity: true, unit: true, brand: true, modifiers: true, ingredient: { select: { name: true } },
  } },
} satisfies Prisma.RecipeSelect;

/** Everything a friend would read, including the address of the site it came from. */
function sharedContent({ sourceUrl, ingredients, ...recipe }: Prisma.RecipeGetPayload<{ select: typeof sharedContentSelect }>) {
  return [
    ...recipeContent({ ...recipe, ingredients: ingredients.map(({ ingredient, ...line }) => ({ ...line, name: ingredient.name })) }),
    { kind: "text" as const, text: sourceUrl },
  ];
}

/** Copies a friend's recipe into this person's own book. Saving it twice returns the first copy. */
export async function saveFriendRecipe(userId: string, recipeId: string): Promise<string> {
  const existing = await savedCopy(userId, recipeId);
  if (existing) {
    return existing.id;
  }
  const original = await prisma.recipe.findFirst({
    // A join would send the photo as JSON text, which is larger than the photo itself.
    relationLoadStrategy: "query",
    where: { id: recipeId, ...sharedWith(userId) },
    include: { ingredients: { include: { ingredient: true } }, image: true },
  });
  if (!original) {
    throw new FriendError("not_found");
  }
  if (findBlockedText(sharedContent(original))) {
    throw new ContentBlockedError("This recipe has words Pantry doesn’t allow, so it can’t be saved.");
  }
  const image = original.image && !original.image.isFromSource ? original.image : null;
  const ingredients = original.ingredients.map((line) => ({ line, ingredientId: randomUUID() }));

  try {
    const [, copy] = await prisma.$transaction([prisma.ingredient.createMany({
      data: ingredients.map(({ line: { ingredient }, ingredientId }) =>
        ({ id: ingredientId, name: ingredient.name, normalizedName: ingredient.normalizedName })),
    }), prisma.recipe.create({
      data: {
        userId,
        savedFromRecipeId: original.id,
        savedFromUserId: original.userId,
        name: original.name,
        description: original.description,
        instructions: original.instructions,
        mealType: original.mealType,
        timeMinutes: original.timeMinutes,
        servings: original.servings,
        sourceUrl: original.sourceUrl,
        ingredients: {
          createMany: { data: ingredients.map(({ line: { position, quantity, unit, brand, modifiers, packageQuantity, packageUnit }, ingredientId }) =>
            ({ ingredientId, position, quantity, unit, brand, modifiers, packageQuantity, packageUnit })) },
        },
        ...(image ? { image: { create: {
          data: await withoutPhotoMetadata(image.data),
          mimeType: image.mimeType,
          thumbnail: image.thumbnail ? Uint8Array.from(image.thumbnail) : null,
        } } } : {}),
      },
      select: { id: true },
    })]);
    return copy.id;
  } catch (error) {
    // Two quick taps: the other request saved it first.
    const saved = error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002"
      ? await savedCopy(userId, recipeId) : null;
    if (!saved) {
      throw error;
    }
    return saved.id;
  }
}

/** Shows this person's own recipes to friends, or stops showing them. Returns how many are now shown. */
export async function shareRecipes(userId: string, { recipeIds, isShared }: ShareRecipesInput): Promise<number> {
  const ids = [...new Set(recipeIds)];
  const owned = await prisma.recipe.findMany({ where: { id: { in: ids }, userId, ...notHeld }, select: { id: true } });
  if (owned.length !== ids.length) {
    throw new FriendError("not_found");
  }
  if (isShared) {
    // Checked again here, because a recipe may have been saved before the filter. Ones already shared stay shared.
    const unshared = await prisma.recipe.findMany({ where: { id: { in: ids }, userId, share: null }, select: sharedContentSelect });
    for (const recipe of unshared) {
      const blocked = findBlockedText(sharedContent(recipe));
      if (blocked) {
        throw new ContentBlockedError(`“${recipe.name}” can’t be shared because it has “${blocked}” in it. Please remove or change that first.`);
      }
    }
    await prisma.recipeShare.createMany({ data: owned.map(({ id }) => ({ recipeId: id })), skipDuplicates: true });
  } else {
    await prisma.recipeShare.deleteMany({ where: { recipeId: { in: ids } } });
  }
  return prisma.recipe.count({ where: { userId, share: { isNot: null }, ...notHeld } });
}
