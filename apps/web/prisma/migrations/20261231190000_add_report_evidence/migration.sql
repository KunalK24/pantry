-- Lets a report be closed with a note, or locked as evidence.
ALTER TABLE "ContentReport" ADD COLUMN "closedAt" TIMESTAMP(3),
ADD COLUMN "closingNote" TEXT,
ADD COLUMN "heldAt" TIMESTAMP(3);

-- A private copy of the reported photo.
CREATE TABLE "ReportPhoto" (
    "reportId" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "mimeType" TEXT NOT NULL,

    CONSTRAINT "ReportPhoto_pkey" PRIMARY KEY ("reportId")
);

-- Saved copies hidden while a report is locked as evidence.
CREATE TABLE "RecipeHold" (
    "recipeId" TEXT NOT NULL,
    "reportId" TEXT NOT NULL,

    CONSTRAINT "RecipeHold_pkey" PRIMARY KEY ("recipeId","reportId")
);

CREATE INDEX "RecipeHold_reportId_idx" ON "RecipeHold"("reportId");

ALTER TABLE "ReportPhoto" ADD CONSTRAINT "ReportPhoto_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "ContentReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RecipeHold" ADD CONSTRAINT "RecipeHold_recipeId_fkey" FOREIGN KEY ("recipeId") REFERENCES "Recipe"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RecipeHold" ADD CONSTRAINT "RecipeHold_reportId_fkey" FOREIGN KEY ("reportId") REFERENCES "ContentReport"("id") ON DELETE CASCADE ON UPDATE CASCADE;
