-- AlterTable
ALTER TABLE "GroceryItem" ALTER COLUMN "purchaseInstanceId" SET DEFAULT gen_random_uuid()::text;

-- RenameIndex
ALTER INDEX "GroceryPantryTransfer_groceryListId_shoppingCycle_purchaseInsta" RENAME TO "GroceryPantryTransfer_groceryListId_shoppingCycle_purchaseI_key";
