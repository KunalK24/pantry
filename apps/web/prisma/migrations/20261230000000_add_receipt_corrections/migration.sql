-- CreateTable
CREATE TABLE "ReceiptCorrection" (
    "id" TEXT NOT NULL,
    "store" TEXT NOT NULL,
    "receiptText" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "isLeftOut" BOOLEAN NOT NULL DEFAULT false,
    "unit" TEXT,
    "packageQuantity" TEXT,
    "packageUnit" TEXT,
    "location" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "ReceiptCorrection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ReceiptCorrection_userId_store_receiptText_key" ON "ReceiptCorrection"("userId", "store", "receiptText");

-- AddForeignKey
ALTER TABLE "ReceiptCorrection" ADD CONSTRAINT "ReceiptCorrection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
