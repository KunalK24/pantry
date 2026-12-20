-- A small WebP copy for lists and cards. Null until made; the full photo is served instead.
ALTER TABLE "RecipeImage" ADD COLUMN "thumbnail" BYTEA;
