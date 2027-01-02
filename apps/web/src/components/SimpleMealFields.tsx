import { addSimpleIngredients, MAX_SIMPLE_MEAL_INGREDIENTS, MAX_SIMPLE_MEAL_NAME } from "@pantry/shared/simple-meal";
import { useId, useRef, type Ref } from "react";

/** The name and optional ingredients of a meal without a recipe. */
export default function SimpleMealFields({ name, ingredients, typed, disabled = false, nameRef, onChangeName, onChangeIngredients, onChangeTyped }: {
  name: string;
  ingredients: string[];
  /** An ingredient still being typed. */
  typed: string;
  disabled?: boolean;
  nameRef?: Ref<HTMLInputElement>;
  onChangeName: (name: string) => void;
  onChangeIngredients: (ingredients: string[]) => void;
  onChangeTyped: (typed: string) => void;
}) {
  const id = useId();
  const typedRef = useRef<HTMLInputElement>(null);

  function addTyped() {
    if (typed.trim()) {
      onChangeIngredients(addSimpleIngredients(ingredients, typed));
    }
    onChangeTyped("");
  }

  return (
    <div className="space-y-5">
      <div>
        <label className="pantry-label" htmlFor={`${id}-name`}>Name</label>
        <input autoComplete="off" className="pantry-input" disabled={disabled} id={`${id}-name`} maxLength={MAX_SIMPLE_MEAL_NAME} onChange={(event) => onChangeName(event.target.value)} ref={nameRef} value={name} />
      </div>
      <div>
        <label className="pantry-label mb-0!" htmlFor={`${id}-ingredient`}>Ingredients <span className="font-normal text-[#5d6b61]">(optional)</span></label>
        <p className="mb-2 mt-1 text-sm text-[#5d6b61]" id={`${id}-help`}>These go on your grocery list. Include an amount, such as “1 cup yogurt”, to add it up over the week.</p>
        {ingredients.length ? (
          <ul aria-label="Ingredients" className="mb-2 flex flex-wrap gap-2">
            {ingredients.map((ingredient) => (
              <li className="flex min-w-0 items-center rounded-full border border-[#ddd4be] bg-(--recipe-card) pl-3.5 text-sm font-semibold text-[#24342b]" key={ingredient}>
                <span className="min-w-0 [overflow-wrap:anywhere]">{ingredient}</span>
                <button
                  aria-label={`Remove ${ingredient}`}
                  className="flex size-11 shrink-0 items-center justify-center rounded-full text-base text-[#5d6b61] hover:text-[#9b4f40] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#35644f] sm:size-9"
                  disabled={disabled}
                  onClick={() => { onChangeIngredients(ingredients.filter((other) => other !== ingredient)); typedRef.current?.focus(); }}
                  type="button"
                >
                  <span aria-hidden="true">×</span>
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {ingredients.length < MAX_SIMPLE_MEAL_INGREDIENTS ? (
          <div className="flex gap-2">
            <input
              aria-describedby={`${id}-help`}
              autoComplete="off"
              className="pantry-input"
              disabled={disabled}
              id={`${id}-ingredient`}
              maxLength={MAX_SIMPLE_MEAL_NAME}
              onChange={(event) => onChangeTyped(event.target.value)}
              onKeyDown={(event) => {
                // Enter adds what was typed. With nothing typed it finishes the form as usual.
                if (event.key === "Enter" && typed.trim()) {
                  event.preventDefault();
                  event.stopPropagation();
                  addTyped();
                }
              }}
              ref={typedRef}
              value={typed}
            />
            <button className="pantry-button-secondary shrink-0" disabled={disabled || !typed.trim()} onClick={() => { addTyped(); typedRef.current?.focus(); }} type="button">Add</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
