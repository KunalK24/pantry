import { coverTone, recipeArt } from "@pantry/shared/food-art";

import { ScaledFoodRow } from "@/components/Shelf";

/** A recipe's photo. Without one, its main ingredients stand on a shelf. */
export default function RecipeThumbnail({ id, name, imageUrl, className = "" }: { id: string; name: string; imageUrl?: string | null; className?: string }) {
  return imageUrl ? (
    // Recipe covers are served by the application's authenticated image route.
    // eslint-disable-next-line @next/next/no-img-element
    <img alt="" className={`shrink-0 rounded-xl object-cover ${className}`} src={imageUrl} />
  ) : (
    <div aria-hidden="true" className={`flex shrink-0 flex-col justify-end overflow-hidden rounded-xl ${className}`} style={{ backgroundColor: coverTone(id) }}>
      <ScaledFoodRow className="h-[60%] justify-center gap-[4%] px-[8%]" foods={recipeArt(name)} />
      <div className="h-[9%] shrink-0 border-b-[0.15rem] border-[#a9643a] bg-[#d18d55]" />
    </div>
  );
}
