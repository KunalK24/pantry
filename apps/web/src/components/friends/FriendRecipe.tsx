"use client";

import { isFriendRecipeDetail, isSavedFriendRecipe, type FriendRecipeDetail } from "@pantry/shared/friends";
import { recipeImagePath } from "@pantry/shared/recipe";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { FriendAvatar } from "@/components/ProfileAvatar";
import { RecipeIngredients, RecipeSource, RecipeSteps, sectionHeading } from "@/components/RecipeContents";
import RecipeThumbnail from "@/components/RecipeThumbnail";
import { peekClientCache } from "@/lib/client-cache";
import { errorMessage, friendRequest } from "@/lib/friends-api";
import { formatLocalDate, getLocalWeekStart } from "@/lib/week";

import ReportDialog from "./ReportDialog";

/** A recipe a friend shares. It can be read here, and saved to plan, shop for or change. */
export default function FriendRecipe({ recipeId }: { recipeId: string }) {
  const router = useRouter();
  const path = `/api/friends/recipes/${recipeId}`;
  const [recipe, setRecipe] = useState<FriendRecipeDetail | null>(() => peekClientCache(path, isFriendRecipeDetail));
  const [error, setError] = useState<string | null>(null);
  const [requestNumber, setRequestNumber] = useState(0);
  const [saving, setSaving] = useState<"save" | "plan" | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    friendRequest(path, isFriendRecipeDetail, { signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) {
        setRecipe(result);
        setError(null);
      }
    }).catch((caught: unknown) => {
      if (!controller.signal.aborted) {
        setRecipe(null);
        setError(errorMessage(caught));
      }
    });
    return () => controller.abort();
  }, [path, requestNumber]);

  async function save(then: "save" | "plan") {
    if (saving) {
      return;
    }
    setSaving(then);
    setSaveError(null);
    try {
      const { recipeId: copyId } = await friendRequest(`${path}/save`, isSavedFriendRecipe, { method: "POST" });
      router.push(then === "plan"
        ? `/meal-planner?week=${formatLocalDate(getLocalWeekStart())}&recipeId=${encodeURIComponent(copyId)}`
        : `/recipes/${copyId}`);
    } catch (caught) {
      setSaveError(errorMessage(caught));
      setSaving(null);
    }
  }

  const facts = recipe ? [recipe.mealType, recipe.timeMinutes !== null ? `${recipe.timeMinutes} min` : null, recipe.servings !== null ? `Serves ${recipe.servings}` : null].filter(Boolean) : [];
  return (
    <div className="pantry-page">
      <Link className="mt-5 inline-flex rounded-lg text-sm font-bold text-[#35644f] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] max-sm:-mb-2 max-sm:mt-3 max-sm:py-2" href="/friends">← Back to Friends</Link>
      {error ? <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 px-5 py-5" role="alert">
        <p className="font-semibold text-red-800">{error}</p>
        <button className="mt-3 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800" onClick={() => { setError(null); setRequestNumber((current) => current + 1); }} type="button">Try again</button>
      </div> : !recipe ? <p className="pantry-loading mt-6" role="status">Loading recipe...</p> : (
        <article>
          <header className="mt-4 overflow-hidden rounded-[2rem] bg-[#a04d38] text-white lg:grid lg:grid-cols-[1.1fr_1fr]">
            {recipe.imageUrl ? (
              <Image alt={recipe.name} className="aspect-[16/10] h-full max-h-[32rem] w-full object-cover lg:order-last" height={675} src={recipeImagePath(recipe) ?? recipe.imageUrl} unoptimized width={1200} />
            ) : (
              <RecipeThumbnail className="aspect-[16/8] h-full w-full rounded-none! lg:order-last lg:aspect-[16/10]" id={recipe.id} name={recipe.name} />
            )}
            <div className="flex flex-col justify-center gap-4 p-6 sm:p-9">
              <Link className="flex w-fit items-center gap-2 rounded-full bg-[#fff4df] py-1 pl-1 pr-4 text-sm font-bold text-[#7d3422] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white" href={`/friends/${recipe.owner.id}`}>
                <FriendAvatar className="size-8 text-base" friend={recipe.owner} />
                <span className="[overflow-wrap:anywhere]">From {recipe.owner.name}</span>
              </Link>
              <div>
                {facts.length ? <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold capitalize">{facts.map((fact) => <span key={fact}>{fact}</span>)}</p> : null}
                <h1 className="pantry-page-title text-white! [overflow-wrap:anywhere]">{recipe.name}</h1>
                {recipe.description ? <p className="mt-4 max-w-2xl whitespace-pre-line text-base leading-7 sm:text-lg">{recipe.description}</p> : null}
                <RecipeSource className="mt-3 text-sm font-semibold" sourceUrl={recipe.sourceUrl} />
              </div>
            </div>
          </header>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {recipe.savedRecipeId ? <>
              <Link className="pantry-button-primary max-sm:w-full" href={`/recipes/${recipe.savedRecipeId}`}>Open your copy</Link>
              <p className="text-sm font-semibold text-[#5d6b61]">Saved to your recipe book.</p>
            </> : <>
              <button className="pantry-button-primary max-sm:w-full" disabled={saving !== null} onClick={() => void save("save")} type="button">{saving === "save" ? "Saving..." : "Save to my recipes"}</button>
              <button className="pantry-button-secondary max-sm:w-full" disabled={saving !== null} onClick={() => void save("plan")} type="button">{saving === "plan" ? "Saving..." : "Save and plan it"}</button>
            </>}
          </div>
          {saveError ? <p className="mt-3 text-sm font-semibold text-red-800" role="alert">{saveError}</p> : null}

          <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)]">
            <section aria-labelledby="friend-recipe-ingredients" className="h-fit rounded-[1.75rem] bg-[#f4ead0] p-5 sm:p-7">
              <h2 className={sectionHeading} id="friend-recipe-ingredients">Ingredients</h2>
              {recipe.availability.total ? <p className="mt-3 text-sm font-bold text-[#35644f]">{recipe.availability.available} of {recipe.availability.total} on hand</p> : null}
              <RecipeIngredients availability={recipe.availability.ingredients} ingredients={recipe.ingredients} />
            </section>
            <section aria-labelledby="friend-recipe-steps">
              <h2 className={sectionHeading} id="friend-recipe-steps">Instructions</h2>
              <RecipeSteps steps={recipe.instructions} />
              <button className="mt-10 rounded-lg py-2 text-sm font-bold text-[#9b4f40] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#9b4f40]" onClick={() => setReporting(true)} type="button">Report this recipe</button>
            </section>
          </div>
          {reporting ? <ReportDialog onClose={() => setReporting(false)} personName={recipe.owner.name} target={{ recipeId: recipe.id }} /> : null}
        </article>
      )}
    </div>
  );
}
