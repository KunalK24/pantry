-- AlterTable
ALTER TABLE "GroceryItem" ALTER COLUMN "purchaseInstanceId" SET DEFAULT gen_random_uuid()::text;
