-- Records cooked meals so pantry stock is used once and can be restored.
CREATE TABLE "CookedMeal" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "recipeId" TEXT,
    "servings" INTEGER,
    "plannedDate" DATE,
    "mealSlot" TEXT,
    "changes" JSONB NOT NULL,
    "cookedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CookedMeal_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CookedMeal_userId_plannedDate_idx" ON "CookedMeal"("userId", "plannedDate");

CREATE INDEX "CookedMeal_recipeId_idx" ON "CookedMeal"("recipeId");

ALTER TABLE "CookedMeal" ADD CONSTRAINT "CookedMeal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "CookedMeal" ADD CONSTRAINT "CookedMeal_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe"("id") ON DELETE SET NULL ON UPDATE CASCADE;
