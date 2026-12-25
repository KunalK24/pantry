import { useId } from "react";

import { MEAL_SLOTS, mealSlotLabel, type MealSlot } from "@/lib/meal-slots";

type MealSlotChoiceProps = {
  label: string;
  value: MealSlot;
  onChange: (slot: MealSlot) => void;
};

/** Picks breakfast, lunch, dinner or snacks. */
export default function MealSlotChoice({ label, value, onChange }: MealSlotChoiceProps) {
  const name = useId();

  return (
    <fieldset>
      <legend className="text-xs font-bold uppercase tracking-[0.12em] text-[#69766c]">{label}</legend>
      <div className="mt-2 grid grid-cols-4 gap-1 rounded-full bg-[#efe3e6] p-1">
        {MEAL_SLOTS.map((slot) => (
          <label className="flex min-h-10 cursor-pointer items-center justify-center rounded-full px-1 text-xs font-bold text-[#5d3e48] transition-colors hover:bg-white/60 has-checked:bg-[#5d3e48] has-checked:text-[#fff4df] has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-[#35644f] sm:px-3 sm:text-sm" key={slot}>
            <input checked={slot === value} className="sr-only" name={name} onChange={() => onChange(slot)} type="radio" value={slot} />
            {mealSlotLabel(slot)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
