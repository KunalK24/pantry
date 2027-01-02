-- Planned meals without a recipe, such as leftovers. Nothing already saved is changed.
-- AlterTable
ALTER TABLE "CookedMeal" ADD COLUMN "simpleMealId" TEXT;

-- CreateTable
CREATE TABLE "SimpleMeal" (
    "id" TEXT NOT NULL,
    "weeklyPlanId" TEXT NOT NULL,
    "dayOffset" INTEGER NOT NULL,
    "position" INTEGER NOT NULL,
    "mealSlot" TEXT,
    "name" TEXT NOT NULL,
    "ingredients" TEXT[] DEFAULT ARRAY[]::TEXT[],

    CONSTRAINT "SimpleMeal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SimpleMeal_weeklyPlanId_idx" ON "SimpleMeal"("weeklyPlanId");

-- CreateIndex
CREATE UNIQUE INDEX "CookedMeal_simpleMealId_key" ON "CookedMeal"("simpleMealId");

-- AddForeignKey
ALTER TABLE "SimpleMeal" ADD CONSTRAINT "SimpleMeal_weeklyPlanId_fkey" FOREIGN KEY ("weeklyPlanId") REFERENCES "WeeklyPlan"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CookedMeal" ADD CONSTRAINT "CookedMeal_simpleMealId_fkey" FOREIGN KEY ("simpleMealId") REFERENCES "SimpleMeal"("id") ON DELETE SET NULL ON UPDATE CASCADE;
