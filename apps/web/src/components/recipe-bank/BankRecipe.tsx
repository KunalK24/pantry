"use client";

import { isBankRecipeDetail, isSavedBankRecipe, recipeBankCredit, recipeBankDisclaimer, type BankRecipeDetail } from "@pantry/shared/recipe-bank";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { RecipeIngredients, RecipeSource, RecipeSteps, sectionHeading } from "@/components/RecipeContents";
import RecipeHeroPhoto from "@/components/RecipeHeroPhoto";
import { clientFetch, invalidateClientCache, peekClientCache } from "@/lib/client-cache";
import { formatLocalDate, getLocalWeekStart } from "@/lib/week";

/** A recipe from Pantry's collection. It can be read here, and saved to plan, shop for or change. */
export default function BankRecipe({ recipeId }: { recipeId: string }) {
  const router = useRouter();
  const isFromHome = useSearchParams().get("from") === "home";
  const path = `/api/recipe-bank/${encodeURIComponent(recipeId)}`;
  const [recipe, setRecipe] = useState<BankRecipeDetail | null>(() => peekClientCache(path, isBankRecipeDetail));
  const [error, setError] = useState<string | null>(null);
  const [requestNumber, setRequestNumber] = useState(0);
  const [saving, setSaving] = useState<"save" | "plan" | null>(null);
  const [saveError, setSaveError] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    clientFetch(path, { signal: controller.signal }).then(async (response) => {
      const payload: unknown = await response.json().catch(() => null);
      if (controller.signal.aborted) {
        return;
      }
      if (!response.ok || !isBankRecipeDetail(payload)) {
        setRecipe(null);
        setError(response.status === 404 ? "This recipe is no longer available." : "Unable to load this recipe.");
        return;
      }
      setRecipe(payload);
      setError(null);
    }).catch((caught: unknown) => {
      if (!controller.signal.aborted && !(caught instanceof DOMException && caught.name === "AbortError")) {
        setError("Unable to load this recipe.");
      }
    });
    return () => controller.abort();
  }, [path, requestNumber]);

  async function save(then: "save" | "plan") {
    if (saving) {
      return;
    }
    setSaving(then);
    setSaveError(false);
    try {
      const response = await clientFetch(`${path}/save`, { method: "POST" });
      const payload: unknown = await response.json().catch(() => null);
      if (!response.ok || !isSavedBankRecipe(payload)) {
        throw new Error("Unable to save this recipe.");
      }
      router.push(then === "plan"
        ? `/meal-planner?week=${formatLocalDate(getLocalWeekStart())}&recipeId=${encodeURIComponent(payload.recipeId)}`
        : `/recipes/${payload.recipeId}`);
    } catch {
      setSaveError(true);
      setSaving(null);
    }
  }

  const facts = recipe ? [recipe.mealType, recipe.timeMinutes !== null ? `${recipe.timeMinutes} min` : null, recipe.servings !== null ? `Serves ${recipe.servings}` : null].filter(Boolean) : [];
  return (
    <div className="pantry-page">
      <Link className="mt-5 inline-flex rounded-lg text-sm font-bold text-[#35644f] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] max-sm:-mb-2 max-sm:mt-3 max-sm:py-2" href={isFromHome ? "/" : "/recipes?view=ideas"}>← Back to {isFromHome ? "Home" : "recipe ideas"}</Link>
      {error && !recipe ? <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 px-5 py-5" role="alert">
        <p className="font-semibold text-red-800">{error}</p>
        <button className="mt-3 rounded-lg border border-red-200 bg-white px-3 py-2 text-sm font-bold text-red-800" onClick={() => { invalidateClientCache([path]); setError(null); setRequestNumber((current) => current + 1); }} type="button">Try again</button>
      </div> : !recipe ? <p className="pantry-loading mt-6" role="status">Loading recipe...</p> : (
        <article>
          <header className="mt-4 overflow-hidden rounded-[2rem] bg-[#a04d38] text-white lg:grid lg:grid-cols-[1.1fr_1fr]">
            <RecipeHeroPhoto recipe={recipe} />
            <div className="flex flex-col justify-center p-6 sm:p-9">
              {facts.length ? <p className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-bold">{facts.map((fact) => <span className="first-letter:uppercase" key={fact}>{fact}</span>)}</p> : null}
              <h1 className="pantry-page-title text-white! [overflow-wrap:anywhere]">{recipe.name}</h1>
              {recipe.description ? <p className="mt-4 max-w-2xl text-base leading-7 sm:text-lg">{recipe.description}</p> : null}
              <RecipeSource className="mt-3 text-sm font-semibold" sourceUrl={recipe.sourceUrl} />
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
          {saveError ? <p className="mt-3 text-sm font-semibold text-red-800" role="alert">That didn’t save. Please try again.</p> : null}

          <div className="mt-10 grid gap-10 lg:grid-cols-[minmax(15rem,1fr)_minmax(0,2fr)]">
            <section aria-labelledby="idea-ingredients" className="h-fit rounded-[1.75rem] bg-[#f4ead0] p-5 sm:p-7">
              <h2 className={sectionHeading} id="idea-ingredients">Ingredients</h2>
              {recipe.availability.total ? <p className="mt-3 text-sm font-bold text-[#35644f]">{recipe.availability.available} of {recipe.availability.total} on hand</p> : null}
              <RecipeIngredients availability={recipe.availability.ingredients} ingredients={recipe.ingredients} />
            </section>
            <section aria-labelledby="idea-steps">
              <h2 className={sectionHeading} id="idea-steps">Instructions</h2>
              <RecipeSteps steps={recipe.instructions} />
              <p className="mt-10 max-w-2xl text-sm leading-6 text-[#5d6b61]">{recipeBankCredit} {recipeBankDisclaimer}</p>
            </section>
          </div>
        </article>
      )}
    </div>
  );
}
