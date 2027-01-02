-- A recipe can have several notes. One already written becomes the first.
ALTER TABLE "Recipe" ALTER COLUMN "notes" SET DATA TYPE TEXT[]
  USING CASE WHEN "notes" IS NULL THEN ARRAY[]::TEXT[] ELSE ARRAY["notes"] END;
ALTER TABLE "Recipe" ALTER COLUMN "notes" SET DEFAULT ARRAY[]::TEXT[],
  ALTER COLUMN "notes" SET NOT NULL;
