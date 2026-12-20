-- AlterTable
ALTER TABLE "RecipeIngredient" ADD COLUMN "position" INTEGER NOT NULL DEFAULT 0;

-- Recover the entered order for existing recipes. Ingredient IDs are cuids, which
-- start with a timestamp and counter. Prisma creates nested rows last to first, so
-- descending ID order is the order in which the ingredients were entered.
UPDATE "RecipeIngredient" AS target
SET "position" = ordered."position"
FROM (
  SELECT
    "recipeId",
    "ingredientId",
    ROW_NUMBER() OVER (
      PARTITION BY "recipeId"
      ORDER BY "ingredientId" COLLATE "C" DESC
    ) - 1 AS "position"
  FROM "RecipeIngredient"
) AS ordered
WHERE target."recipeId" = ordered."recipeId"
  AND target."ingredientId" = ordered."ingredientId";

-- CreateIndex
CREATE INDEX "RecipeIngredient_ingredientId_idx" ON "RecipeIngredient"("ingredientId");
