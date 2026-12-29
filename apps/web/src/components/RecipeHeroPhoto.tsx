import { recipeImagePath, type RecipeImage } from "@pantry/shared/recipe";
import Image from "next/image";

import RecipeThumbnail from "@/components/RecipeThumbnail";

/** The photo half of a recipe page's header. It is cropped to fill its half, so the panel looks the same whatever shape the photo is. */
export default function RecipeHeroPhoto({ recipe }: { recipe: RecipeImage & { id: string; name: string } }) {
  const src = recipeImagePath(recipe);
  return (
    // The photo is out of the flow, so on a wide screen the text sets the height and the photo covers all of it.
    <div className="relative aspect-[16/10] max-h-[32rem] w-full overflow-hidden lg:order-last lg:aspect-auto lg:max-h-none lg:min-h-[28rem]">
      {src ? <Image alt={recipe.name} className="absolute inset-0 h-full w-full object-cover" height={675} src={src} unoptimized width={1200} />
        : <RecipeThumbnail className="absolute inset-0 h-full w-full rounded-none!" id={recipe.id} name={recipe.name} />}
    </div>
  );
}
