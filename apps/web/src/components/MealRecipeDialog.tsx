"use client";

import { recipeImagePath, type RecipeSummary } from "@pantry/shared/recipe";
import { MAX_SIMPLE_MEAL_NAME, simpleMealFrom, type SimpleMealText } from "@pantry/shared/simple-meal";
import { assumedStaplesText } from "@pantry/shared/staples";
import { useEffect, useRef, useState, type FormEvent } from "react";

import ActionIcon from "@/components/ActionIcon";
import DialogHeader from "@/components/DialogHeader";
import MealSlotChoice from "@/components/MealSlotChoice";
import RecipeThumbnail from "@/components/RecipeThumbnail";
import { ScaledFoodRow } from "@/components/Shelf";
import SimpleMealFields from "@/components/SimpleMealFields";
import type { MealSlot } from "@/lib/meal-slots";

type MealRecipeDialogProps = {
  dayLabel: string;
  mealSlot: MealSlot;
  open: boolean;
  recipes: RecipeSummary[];
  onAdd: (recipeId: string) => void;
  /** Plans a meal that has no recipe. */
  onAddSimple: (meal: SimpleMealText) => void;
  onChangeMealSlot: (slot: MealSlot) => void;
  onClose: () => void;
};

export default function MealRecipeDialog({
  dayLabel,
  mealSlot,
  open,
  recipes,
  onAdd,
  onAddSimple,
  onChangeMealSlot,
  onClose,
}: MealRecipeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const [search, setSearch] = useState("");
  const [mealType, setMealType] = useState("all");
  /** The meal without a recipe being written. Null while choosing a recipe. */
  const [simple, setSimple] = useState<(SimpleMealText & { typed: string }) | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const simpleButtonRef = useRef<HTMLButtonElement>(null);
  const filteredRecipes = recipes.filter((recipe) =>
    recipe.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()) &&
    (mealType === "all" || recipe.mealType === mealType),
  );

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (open && !dialog.open) {
      setSearch("");
      setMealType("all");
      setSimple(null);
      returnFocusRef.current =
        document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      dialog.showModal();
      requestAnimationFrame(() => {
        (searchRef.current ?? closeRef.current)?.focus();
      });
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  function closeDialog() {
    dialogRef.current?.close();
  }

  function handleClose() {
    onClose();
    returnFocusRef.current?.focus();
  }

  function startSimple() {
    setSimple({ name: search.trim().slice(0, MAX_SIMPLE_MEAL_NAME), ingredients: [], typed: "" });
    requestAnimationFrame(() => nameRef.current?.focus());
  }

  function backToRecipes() {
    setSimple(null);
    requestAnimationFrame(() => simpleButtonRef.current?.focus());
  }

  function submitSimple(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const meal = simple && simpleMealFrom(simple.name, simple.ingredients, simple.typed);
    if (meal) {
      onAddSimple(meal);
    }
  }

  return (
    <dialog
      aria-describedby="meal-recipe-dialog-description"
      aria-labelledby="meal-recipe-dialog-title"
      className="pantry-dialog pantry-dialog-compact pantry-dialog-scroll"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          closeDialog();
        }
      }}
      onClose={handleClose}
      ref={dialogRef}
    >
      <div className="flex max-h-[min(38rem,calc(100dvh-2rem))] flex-col">
        <DialogHeader closeLabel={simple ? "Close without adding" : "Close recipe picker"} closeRef={closeRef} description={simple ? <>For {dayLabel}.</> : <>Choose a recipe for {dayLabel}.</>} descriptionId="meal-recipe-dialog-description" foods={simple ? ["tub", "bag"] : undefined} onClose={closeDialog} title={simple ? "A meal without a recipe" : "Add meal"} titleId="meal-recipe-dialog-title" tone="planner" />

        {simple ? (
          <form className="flex min-h-0 flex-1 flex-col" onSubmit={submitSimple}>
            <div className="min-h-28 flex-1 space-y-5 overflow-y-auto px-5 py-4">
              <MealSlotChoice label="Plan it for" onChange={onChangeMealSlot} value={mealSlot} />
              <SimpleMealFields
                ingredients={simple.ingredients}
                name={simple.name}
                nameRef={nameRef}
                onChangeIngredients={(ingredients) => setSimple((current) => current && { ...current, ingredients })}
                onChangeName={(name) => setSimple((current) => current && { ...current, name })}
                onChangeTyped={(typed) => setSimple((current) => current && { ...current, typed })}
                typed={simple.typed}
              />
            </div>
            <div className="flex justify-between gap-3 border-t border-[#e5e1d8] px-5 py-4">
              <button className="pantry-button-secondary" onClick={backToRecipes} type="button">Back</button>
              <button className="pantry-button-primary" disabled={!simple.name.trim()} type="submit">Add to {dayLabel}</button>
            </div>
          </form>
        ) : (
        <div className="min-h-28 flex-1 overflow-y-auto px-5 py-4">
          <MealSlotChoice label="Plan it for" onChange={onChangeMealSlot} value={mealSlot} />
          <button
            className="mt-4 flex w-full items-center gap-3 rounded-xl bg-[#f7ecd2] p-3 text-left transition-colors hover:bg-[#f3e2b8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
            onClick={startSimple}
            ref={simpleButtonRef}
            type="button"
          >
            <span aria-hidden="true" className="flex size-12 shrink-0 items-end justify-center rounded-lg bg-[#ecc068] px-1 pb-1">
              <ScaledFoodRow className="h-9 w-full justify-center" foods={["bag"]} />
            </span>
            <span className="min-w-0 flex-1 text-sm font-bold text-[#24342b]">A meal without a recipe</span>
            <ActionIcon action="add" className="mr-1 size-5 shrink-0 text-[#35644f]" />
          </button>
          {recipes.length ? <>
          <label
            className="mt-4 block pantry-label mb-0!"
            htmlFor="meal-recipe-search"
          >
            Search recipes
          </label>
          <input
            className="mt-2 pantry-input"
            id="meal-recipe-search"
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Find a recipe by name"
            ref={searchRef}
            type="search"
            value={search}
          />
          <label
            className="mt-4 block pantry-label mb-0!"
            htmlFor="meal-recipe-type"
          >
            Recipe type
          </label>
          <select
            className="mt-2 pantry-input"
            id="meal-recipe-type"
            onChange={(event) => setMealType(event.target.value)}
            value={mealType}
          >
            <option value="all">All recipe types</option>
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
            <option value="snack">Snack</option>
            <option value="dessert">Dessert</option>
          </select>
          </> : null}
          {filteredRecipes.length === 0 ? (
            <p className="py-6 text-sm text-[#6f7a71]" role="status">
              {recipes.length === 0
                ? "No recipes yet. Add a recipe to use it in your meal plan."
                : "No recipes match these filters."}
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {filteredRecipes.map((recipe) => (
                <li
                  className="flex items-center gap-3 rounded-xl border border-[#e5e1d8] bg-white p-3"
                  key={recipe.id}
                >
                  <RecipeThumbnail className="h-16 w-16 shrink-0 sm:h-24 sm:w-24" id={recipe.id} imageUrl={recipeImagePath(recipe, "thumb")} name={recipe.name} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-[#24342b]">
                      {recipe.name}
                    </p>
                    <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs font-semibold text-[#78837b]">
                      {recipe.timeMinutes !== null ? <span>◷ {recipe.timeMinutes} min</span> : null}
                      <span>{recipe.ingredientCount} {recipe.ingredientCount === 1 ? "ingredient" : "ingredients"}</span>
                    </p>
                    {recipe.ingredientCount > 0 ? (
                      <p className="mt-1 text-xs font-bold text-[#35644f]">{recipe.availability.available}/{recipe.availability.total} ingredients available{recipe.availability.assumed ? ` · ${assumedStaplesText(recipe.availability.assumed)}` : ""}</p>
                    ) : null}
                  </div>
                  <button
                    className="min-h-10 shrink-0 rounded-xl bg-[#e8f0e8] px-4 text-sm font-bold text-[#35644f] transition-colors hover:bg-[#dcebdd] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
                    onClick={() => onAdd(recipe.id)}
                    type="button"
                  >
                    Add
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        )}
      </div>
    </dialog>
  );
}
