"use client";

import { useEffect, useRef, useState } from "react";

import type { RecipeRecommendation } from "@/lib/grocery-list";
import RecipeThumbnail from "@/components/RecipeThumbnail";

type RecipeRecommendationsDialogProps = {
  disabled: boolean;
  emptyMessage: string;
  onAddRecipe: (recipeId: string) => void;
  recommendations: RecipeRecommendation[];
};

export default function RecipeRecommendationsDialog({
  disabled,
  emptyMessage,
  onAddRecipe,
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
    recommendation.recipe.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  );

  useEffect(() => {
    const addedRecipeId = addedRecipeIdRef.current;

    if (
      addedRecipeId === null ||
      recommendations.some(
        (recommendation) => recommendation.recipe.id === addedRecipeId,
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
        className="m-auto max-h-[min(42rem,calc(100dvh-2rem))] w-[min(40rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-[#ded9cf] bg-[#fbfaf6] p-0 text-[#24342b] shadow-[0_24px_60px_rgba(42,48,38,0.18)] backdrop:bg-[#24342b]/35"
        onClick={(event) => {
          if (event.target === event.currentTarget) {
            closeDialog();
          }
        }}
        onClose={() => triggerRef.current?.focus()}
        ref={dialogRef}
      >
        <div className="flex max-h-[min(42rem,calc(100dvh-2rem))] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-[#e5e1d8] px-5 py-4">
            <div>
              <h2
                className="[font-family:Georgia,serif] text-2xl font-bold text-[#24342b]"
                id="recipe-recommendations-title"
              >
                Recommended recipes
              </h2>
              <p
                className="mt-1 text-sm leading-6 text-[#6f7a71]"
                id="recipe-recommendations-description"
              >
                Recipes that need the fewest new ingredients appear first.
              </p>
            </div>
            <button
              aria-label="Close recipe recommendations"
              className="rounded-lg px-2 py-1 text-sm font-bold text-[#6f7a71] hover:bg-[#edf3ed] hover:text-[#35644f] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
              onClick={closeDialog}
              ref={closeRef}
              type="button"
            >
              Close
            </button>
          </div>

          <div className="min-h-28 flex-1 overflow-y-auto px-5 py-4">
            <label className="block text-xs font-bold uppercase tracking-[0.12em] text-[#6f7a71]" htmlFor="recommended-recipe-search">Search recipes</label>
            <input className="mt-2 mb-4 h-11 w-full rounded-lg border border-[#d8d3c8] bg-white px-3 text-sm font-semibold text-[#24342b] outline-none placeholder:text-[#a0a69e] focus:border-[#35644f]" id="recommended-recipe-search" onChange={(event) => setSearch(event.target.value)} placeholder="Find a recipe by name" ref={searchRef} type="search" value={search} />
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
                    <li className="flex items-center gap-3 rounded-2xl border border-[#e5e1d8] bg-white p-3" key={recommendation.recipe.id}>
                      <RecipeThumbnail className="h-20 w-20 sm:h-24 sm:w-24" id={recommendation.recipe.id} imageUrl={"imageUrl" in recommendation.recipe && typeof recommendation.recipe.imageUrl === "string" ? recommendation.recipe.imageUrl : null} name={recommendation.recipe.name} />
                      <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-3">
                        <div className="min-w-0 flex-1">
                          <h3 className="[font-family:Georgia,serif] text-lg font-bold text-[#24342b]">
                            {recommendation.recipe.name}
                          </h3>
                          <p className="mt-1 text-xs font-semibold text-[#35644f]">
                            {covered}/{recommendation.total} ready · {recommendation.missingNames.length} to buy
                          </p>
                          {recommendation.tentativePantryNames?.length ? (
                            <p className="mt-1 text-xs font-semibold text-[#9b5f34]">
                              Check package sizes
                            </p>
                          ) : null}
                        </div>
                        <button
                          className="min-h-10 shrink-0 rounded-xl bg-[#35644f] px-3 text-sm font-bold text-white transition-colors hover:bg-[#2d5644] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
                          onClick={() => addRecipe(recommendation.recipe.id)}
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
