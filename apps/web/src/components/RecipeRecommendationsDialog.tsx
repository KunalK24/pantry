"use client";

import type { GroceryRecommendation } from "@pantry/shared/grocery";
import { recipeImagePath } from "@pantry/shared/recipe";
import { assumedStaplesText } from "@pantry/shared/staples";
import { useEffect, useRef, useState } from "react";

import DialogHeader from "@/components/DialogHeader";
import RecipeThumbnail from "@/components/RecipeThumbnail";

type RecipeRecommendationsDialogProps = {
  disabled: boolean;
  emptyMessage: string;
  onAddRecipe: (recipeId: string) => void;
  onOpen: () => void;
  recommendations: GroceryRecommendation[];
};

export default function RecipeRecommendationsDialog({
  disabled,
  emptyMessage,
  onAddRecipe,
  onOpen,
  recommendations,
}: RecipeRecommendationsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const firstAddRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const addedRecipeIdRef = useRef<string | null>(null);
  const [search, setSearch] = useState("");
  const filteredRecommendations = recommendations.filter((recommendation) =>
    recommendation.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  );

  useEffect(() => {
    const addedRecipeId = addedRecipeIdRef.current;

    if (
      addedRecipeId === null ||
      recommendations.some(
        (recommendation) => recommendation.recipeId === addedRecipeId,
      )
    ) {
      return;
    }

    addedRecipeIdRef.current = null;
    const frame = requestAnimationFrame(() => {
      (firstAddRef.current ?? closeRef.current)?.focus();
    });

    return () => cancelAnimationFrame(frame);
  }, [recommendations]);

  function openDialog() {
    setSearch("");
    onOpen();
    dialogRef.current?.showModal();
    requestAnimationFrame(() => {
      (searchRef.current ?? firstAddRef.current ?? closeRef.current)?.focus();
    });
  }

  function closeDialog() {
    dialogRef.current?.close();
  }

  function addRecipe(recipeId: string) {
    addedRecipeIdRef.current = recipeId;
    onAddRecipe(recipeId);
  }

  return (
    <>
      <button
        className="min-h-10 rounded-xl border border-[#ded9cf] bg-[#fbfaf6] px-4 text-sm font-bold text-[#35644f] transition-colors hover:bg-[#edf3ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:cursor-not-allowed disabled:opacity-50"
        disabled={disabled}
        onClick={openDialog}
        ref={triggerRef}
        type="button"
      >
        Recommend recipes
      </button>

      <dialog
        aria-describedby="recipe-recommendations-description"
        aria-labelledby="recipe-recommendations-title"
        className="pantry-dialog pantry-dialog-scroll"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            closeDialog();
          }
        }}
        onClose={() => triggerRef.current?.focus()}
        ref={dialogRef}
      >
        <div className="flex max-h-[min(42rem,calc(100dvh-2rem))] flex-col">
          <DialogHeader closeLabel="Close recipe recommendations" closeRef={closeRef} description="Recipes that need the fewest new ingredients appear first." descriptionId="recipe-recommendations-description" onClose={closeDialog} title="Recommended recipes" titleId="recipe-recommendations-title" tone="groceries" />

          <div className="min-h-28 flex-1 overflow-y-auto px-5 py-4">
            <label className="block pantry-label mb-0!" htmlFor="recommended-recipe-search">Search recipes</label>
            <input className="mt-2 mb-4 pantry-input" id="recommended-recipe-search" onChange={(event) => setSearch(event.target.value)} placeholder="Find a recipe by name" ref={searchRef} type="search" value={search} />
            {recommendations.length === 0 ? (
              <p className="text-sm font-semibold text-[#6f7a71]">
                {emptyMessage}
              </p>
            ) : filteredRecommendations.length === 0 ? (
              <p className="text-sm text-[#6f7a71]" role="status">No recipes match your search.</p>
            ) : (
              <ul className="space-y-3">
                {filteredRecommendations.map((recommendation, index) => {
                  const pantryCount = recommendation.pantryCoveredNames.length;
                  const groceryCount =
                    recommendation.groceryOverlapNames.length;
                  const covered = pantryCount + groceryCount;

                  return (
                    <li className="flex items-center gap-3 rounded-2xl border border-[#e5e1d8] bg-white p-3" key={recommendation.recipeId}>
                      <RecipeThumbnail className="h-16 w-16 sm:h-24 sm:w-24" id={recommendation.recipeId} imageUrl={recipeImagePath({ imageUrl: recommendation.imageUrl ?? null, imageVersion: recommendation.imageVersion }, "thumb")} name={recommendation.name} />
                      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 className="[font-family:Georgia,serif] text-lg font-bold text-[#24342b]">
                            {recommendation.name}
                          </h3>
                          <p className="mt-1 text-xs font-semibold text-[#35644f]">
                            {covered}/{recommendation.total} ready · {recommendation.missingNames.length} to buy{recommendation.assumedNames ? ` · ${assumedStaplesText(recommendation.assumedNames.length)}` : ""}
                          </p>
                          {recommendation.tentativePantryNames?.length ? (
                            <p className="mt-1 text-xs font-semibold text-[#9b5f34]">
                              Check package sizes
                            </p>
                          ) : null}
                        </div>
                        <button
                          className="pantry-button-primary shrink-0"
                          disabled={disabled}
                          onClick={() => addRecipe(recommendation.recipeId)}
                          ref={index === 0 ? firstAddRef : undefined}
                          type="button"
                        >
                          Add recipe
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </dialog>
    </>
  );
}
