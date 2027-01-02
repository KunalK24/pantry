"use client";

import {
  addAvoidedFoods, avoidGroupLabels, avoidGroups, avoidNote, dietLabels, diets, maxAvoidedFoods, pantryFitLabels,
  pantryFits, removeAvoidedFood, toggleAvoidGroup, type BankFilters,
} from "@pantry/shared/recipe-bank";
import { useState, type FormEvent } from "react";

const chip = "min-h-10 shrink-0 rounded-full border px-4 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]";
const chipOff = "border-[#cfc9ba] bg-white text-[#425347] hover:bg-[#edf3ed]";
const fitOn = "border-[#ecc068] bg-[#ecc068] text-[#1c2c24]";
const avoidOn = "border-[#1d4435] bg-[#1d4435] text-[#fff4df]";

/** Narrows recipe ideas to what fits the pantry or a diet, and leaves out foods to avoid. */
export default function BankFilterBar({ filters, onChange }: { filters: BankFilters; onChange: (filters: BankFilters) => void }) {
  const [food, setFood] = useState("");
  const isFull = filters.foods.length >= maxAvoidedFoods;
  const avoidedCount = filters.groups.length + filters.foods.length;
  const [isAvoidOpen, setIsAvoidOpen] = useState(avoidedCount > 0);

  function addFood(event: FormEvent) {
    event.preventDefault();
    onChange(addAvoidedFoods(filters, food));
    setFood("");
  }

  return (
    <div className="space-y-3">
      <div aria-label="Filter recipe ideas" className="flex flex-wrap gap-2" role="group">
        {pantryFits.map((fit) => (
          <button aria-pressed={filters.fit === fit} className={`${chip} ${filters.fit === fit ? fitOn : chipOff}`} key={fit} onClick={() => onChange({ ...filters, fit: filters.fit === fit ? null : fit })} type="button">{pantryFitLabels[fit]}</button>
        ))}
        {diets.map((diet) => (
          <button aria-pressed={filters.diet === diet} className={`${chip} ${filters.diet === diet ? avoidOn : chipOff}`} key={diet} onClick={() => onChange({ ...filters, diet: filters.diet === diet ? null : diet })} type="button">{dietLabels[diet]}</button>
        ))}
        <button aria-controls="bank-avoid" aria-expanded={isAvoidOpen} className={`${chip} ${avoidedCount ? avoidOn : chipOff}`} onClick={() => setIsAvoidOpen(!isAvoidOpen)} type="button">
          Leave out foods{avoidedCount ? ` (${avoidedCount})` : ""} <span aria-hidden="true" className={`ml-1 inline-block transition-transform ${isAvoidOpen ? "rotate-180" : ""}`}>▾</span>
        </button>
      </div>
      <div aria-label="Foods to leave out" className="rounded-3xl bg-[#f0ede3] p-4 sm:p-5" hidden={!isAvoidOpen} id="bank-avoid" role="group">
        <div className="flex flex-wrap gap-2">
          {avoidGroups.map((group) => (
            <button aria-pressed={filters.groups.includes(group)} className={`${chip} ${filters.groups.includes(group) ? avoidOn : chipOff}`} key={group} onClick={() => onChange(toggleAvoidGroup(filters, group))} type="button">{avoidGroupLabels[group]}</button>
          ))}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <form className="flex w-full gap-2 sm:w-auto" onSubmit={addFood}>
            <input aria-label="Another ingredient to leave out" className="h-10 min-w-0 flex-1 rounded-full border border-[#cfc9ba] bg-white px-4 text-base font-semibold text-[#1c2c24] outline-none placeholder:text-[#69766c] focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/20 sm:w-64 sm:text-sm" disabled={isFull} maxLength={200} onChange={(event) => setFood(event.target.value)} placeholder="Another ingredient" value={food} />
            <button className={`${chip} ${chipOff} disabled:opacity-60`} disabled={!food.trim() || isFull} type="submit">Add</button>
          </form>
          {filters.foods.map((item) => (
            <button aria-label={`Stop leaving out ${item}`} className={`${chip} ${avoidOn} max-w-full truncate`} key={item} onClick={() => onChange(removeAvoidedFood(filters, item))} type="button">{item} <span aria-hidden="true">×</span></button>
          ))}
        </div>
        <p className="mt-3 text-sm text-[#5d6b61]">{avoidNote}</p>
      </div>
    </div>
  );
}
