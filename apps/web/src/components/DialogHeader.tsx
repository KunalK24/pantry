import type { FoodArtName } from "@pantry/shared/food-art";
import type { ReactNode, Ref } from "react";

import { Plank, ScaledFoodRow, type ShelfTone } from "@/components/Shelf";

const toneFoods: Record<ShelfTone, readonly FoodArtName[]> = {
  home: ["oil", "tomatoes", "basil"],
  recipes: ["bowl", "books", "basil"],
  pantry: ["beans", "rice", "tomatoCan"],
  planner: ["pot", "carrots", "milk"],
  groceries: ["greens", "bread", "apple"],
  account: ["books", "jar"],
};

/** The coloured shelf at the top of a dialog, in the colours of the section it belongs to. */
export default function DialogHeader({ tone, title, titleId, description, descriptionId, foods = toneFoods[tone], closeText = "Close", closeLabel, closeRef, onClose, isCloseDisabled = false }: {
  tone: ShelfTone;
  title: string;
  titleId: string;
  description?: ReactNode;
  descriptionId?: string;
  /** Pass an empty list where food would be out of place. */
  foods?: readonly FoodArtName[];
  closeText?: string;
  /** What the button closes, for screen readers. */
  closeLabel?: string;
  closeRef?: Ref<HTMLButtonElement>;
  onClose: () => void;
  isCloseDisabled?: boolean;
}) {
  return (
    <header className={`shelf-${tone} shrink-0 bg-(--shelf) text-(--on-shelf)`}>
      <div className="relative isolate overflow-hidden px-5 sm:px-7">
        <div aria-hidden="true" className="shelf-disc" />
        <div className="flex items-start justify-between gap-4 pt-5">
          <div className="min-w-0 pb-5 pt-0.5">
            <h2 className="[font-family:Georgia,serif] text-[1.75rem] font-bold leading-[1.1] tracking-[-0.02em] [overflow-wrap:anywhere] sm:text-3xl" id={titleId}>{title}</h2>
            {description ? <p className="mt-2 text-sm leading-6" id={descriptionId}>{description}</p> : null}
          </div>
          <div className="flex shrink-0 items-start gap-5 self-stretch">
            {foods.length ? <ScaledFoodRow className="h-16 gap-1.5 self-end max-sm:hidden" foods={foods} /> : null}
            <button aria-label={closeLabel} className="pantry-dialog-close" disabled={isCloseDisabled} onClick={onClose} ref={closeRef} type="button">{closeText}</button>
          </div>
        </div>
      </div>
      <Plank slim />
    </header>
  );
}
