"use client";

import { foodArtFor, unknownFoodArt } from "@pantry/shared/food-art";
import { suggestIngredients } from "@pantry/shared/ingredient-bank";
import { useState, type KeyboardEvent, type RefObject } from "react";

import { Food } from "@/components/FoodArt";

const MAX_SUGGESTIONS = 7;

type IngredientNameInputProps = {
  className: string;
  id: string;
  inputRef?: RefObject<HTMLInputElement | null>;
  onChange: (value: string) => void;
  /** What is in the pantry now. */
  pantryNames: readonly string[];
  value: string;
};

/** A name field that offers foods from the ingredient bank. Any other name can still be typed. */
export default function IngredientNameInput({ className, id, inputRef, onChange, pantryNames, value }: IngredientNameInputProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const suggestions = isOpen ? suggestIngredients(value, pantryNames, MAX_SUGGESTIONS) : [];
  const isShown = suggestions.length > 0;
  const listId = `${id}-suggestions`;

  function close() {
    setIsOpen(false);
    setActiveIndex(-1);
  }

  function pick(name: string) {
    onChange(name);
    close();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!isShown) {
        setIsOpen(true);
        return;
      }
      event.preventDefault();
      // One step past either end goes back to the typed text.
      const change = event.key === "ArrowDown" ? 1 : -1;
      const positions = suggestions.length + 1;
      setActiveIndex((current) => (current + 1 + change + positions) % positions - 1);
    } else if (event.key === "Enter" && isShown && activeIndex >= 0) {
      event.preventDefault();
      pick(suggestions[activeIndex].name);
    } else if (event.key === "Escape" && isShown) {
      // Closes the list only, not the dialog around the form.
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  }

  return (
    <div className="relative">
      <input
        aria-activedescendant={isShown && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
        aria-autocomplete="list"
        aria-controls={isShown ? listId : undefined}
        aria-expanded={isShown}
        autoComplete="off"
        className={className}
        id={id}
        maxLength={200}
        name="name"
        onBlur={close}
        onChange={(event) => {
          onChange(event.target.value);
          setIsOpen(true);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        ref={inputRef}
        required
        role="combobox"
        type="text"
        value={value}
      />
      {isShown ? (
        <ul
          aria-label="Suggested ingredients"
          className="absolute inset-x-0 top-full z-20 mt-1.5 overflow-hidden rounded-2xl border border-[#e5e1d8] bg-white p-1.5 shadow-[0_16px_40px_rgb(42_48_38/18%)]"
          id={listId}
          role="listbox"
        >
          {suggestions.map(({ name, matchedName, isInPantry }, index) => (
            <li
              aria-selected={index === activeIndex}
              className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-2.5 py-1.5 ${index === activeIndex ? "bg-[#f4ead0]" : "hover:bg-[#faf6ea]"}`}
              id={`${listId}-${index}`}
              key={name}
              onClick={() => pick(name)}
              // Keeps typing in the field, so its blur does not close the list before the click.
              onMouseDown={(event) => event.preventDefault()}
              role="option"
            >
              <span className="flex size-8 shrink-0 items-center justify-center">
                <Food className="h-7! max-w-8" name={foodArtFor(name) ?? unknownFoodArt} />
              </span>
              <span className="min-w-0 flex-1 wrap-anywhere font-semibold leading-snug text-[#24342b]">
                {name}
                {matchedName ? <span className="ml-2 inline-block text-sm font-normal text-[#5d6b61]">{matchedName}</span> : null}
              </span>
              {isInPantry ? <span className="shrink-0 rounded-full bg-[#e4ede5] px-2.5 py-1 text-xs font-bold text-[#1d4435]">In pantry</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
