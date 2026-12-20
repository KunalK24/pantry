ALTER TABLE "GroceryList" ADD COLUMN "shoppingCycle" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "GroceryItem" ADD COLUMN "purchaseInstanceId" TEXT;
UPDATE "GroceryItem" SET "purchaseInstanceId" = gen_random_uuid()::text;
ALTER TABLE "GroceryItem" ALTER COLUMN "purchaseInstanceId" SET NOT NULL;
ALTER TABLE "GroceryItem" ALTER COLUMN "purchaseInstanceId" SET DEFAULT gen_random_uuid()::text;

CREATE TABLE "GroceryPantryTransfer" (
  "id" TEXT NOT NULL,
  "groceryListId" TEXT NOT NULL,
  "shoppingCycle" INTEGER NOT NULL,
  "purchaseInstanceId" TEXT NOT NULL,
  "lineKey" TEXT NOT NULL,
  "pantryItemId" TEXT,
  "quantity" TEXT NOT NULL,
  "unit" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "GroceryPantryTransfer_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "GroceryPantryTransfer_groceryListId_shoppingCycle_purchaseInstanceId_key"
ON "GroceryPantryTransfer"("groceryListId", "shoppingCycle", "purchaseInstanceId");
CREATE INDEX "GroceryPantryTransfer_pantryItemId_idx" ON "GroceryPantryTransfer"("pantryItemId");

ALTER TABLE "GroceryPantryTransfer" ADD CONSTRAINT "GroceryPantryTransfer_groceryListId_fkey"
FOREIGN KEY ("groceryListId") REFERENCES "GroceryList"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "GroceryPantryTransfer" ADD CONSTRAINT "GroceryPantryTransfer_pantryItemId_fkey"
FOREIGN KEY ("pantryItemId") REFERENCES "PantryItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;
