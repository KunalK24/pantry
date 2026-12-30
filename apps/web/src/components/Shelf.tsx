import type { FoodArtName } from "@pantry/shared/food-art";
import type { ReactNode } from "react";

import { drawings, Food } from "@/components/FoodArt";

import styles from "./Shelf.module.css";

/** Food standing in a row. The caller places a Plank under it. */
export function FoodRow({ foods, className = "", settle = false }: { foods: { name: FoodArtName; className: string }[]; className?: string; settle?: boolean }) {
  return (
    <div aria-hidden="true" className={`${styles.shelfRow} ${settle ? styles.settle : ""} flex items-end ${className}`}>
      {foods.map((food) => <Food className={`w-auto ${food.className}`} key={food.name} name={food.name} />)}
    </div>
  );
}

/** Food in a row at its natural sizes, scaled so the tallest item is as high as the box from `className`. */
export function ScaledFoodRow({ foods, className = "", settle = false }: { foods: readonly FoodArtName[]; className?: string; settle?: boolean }) {
  const tallest = Math.max(...foods.map((name) => shelfHeight(name)));

  return (
    <div aria-hidden="true" className={`${styles.shelfRow} ${settle ? styles.settle : ""} flex items-end ${className}`}>
      {foods.map((name) => (
        <svg className="block w-auto min-w-0 shrink" focusable="false" key={name} preserveAspectRatio="xMidYMax meet" style={{ height: `${shelfHeight(name) / tallest * 100}%` }} viewBox={`0 0 ${drawings[name].width} ${drawings[name].height}`}>
          <g>{drawings[name].art}</g>
        </svg>
      ))}
    </div>
  );
}

// Evens out the drawings a little, so a lemon is not lost beside a bottle of oil.
function shelfHeight(name: FoodArtName) {
  return 70 + drawings[name].height * 0.5;
}

// Heights in the Home header (`shelfFoods.home`), in rem. Everything else is drawn at about the same scale.
const homeHeights: Partial<Record<FoodArtName, number>> = { pasta: 9, tomatoes: 5, oil: 11, pot: 7, basil: 9, garlic: 3.5 };

/** Food for Home's sections, always the size it has in the header. */
export function HomeFoodRow({ foods, className = "" }: { foods: readonly FoodArtName[]; className?: string }) {
  return (
    <div aria-hidden="true" className={`${styles.shelfRow} flex items-end [--food-scale:0.65] sm:[--food-scale:1] ${className}`}>
      {foods.map((name) => (
        <svg className="block h-auto shrink-0" focusable="false" key={name} preserveAspectRatio="xMidYMax meet" style={{ width: `calc(${homeHeight(name) * drawings[name].width / drawings[name].height}rem * var(--food-scale))` }} viewBox={`0 0 ${drawings[name].width} ${drawings[name].height}`}>
          <g>{drawings[name].art}</g>
        </svg>
      ))}
    </div>
  );
}

function homeHeight(name: FoodArtName) {
  return homeHeights[name] ?? drawings[name].height * 0.044;
}

export function Plank({ slim = false }: { slim?: boolean }) {
  return <div aria-hidden="true" className={`relative shrink-0 border-[#a9643a] bg-[#d18d55] ${slim ? "h-2.5 border-b-4" : "h-4 border-b-[6px] sm:h-5"}`} />;
}

export type ShelfTone = "home" | "recipes" | "pantry" | "planner" | "groceries" | "account";

const shelfFoods: Record<ShelfTone, { name: FoodArtName; className: string }[]> = {
  home: [
    { name: "pasta", className: "h-24 sm:h-36" },
    { name: "tomatoes", className: "h-12 sm:h-20 max-sm:hidden" },
    { name: "oil", className: "h-28 sm:h-44" },
    { name: "pot", className: "h-20 sm:h-28 max-md:hidden" },
    { name: "basil", className: "h-20 sm:h-36 max-lg:hidden" },
    { name: "garlic", className: "h-10 sm:h-14 max-sm:hidden" },
  ],
  recipes: [
    { name: "bowl", className: "h-12 sm:h-20" },
    { name: "books", className: "h-14 sm:h-20 max-sm:hidden" },
    { name: "basil", className: "h-20 sm:h-32" },
  ],
  pantry: [
    { name: "beans", className: "h-16 sm:h-24" },
    { name: "rice", className: "h-20 sm:h-28 max-sm:hidden" },
    { name: "tomatoCan", className: "h-14 sm:h-20" },
    { name: "oil", className: "h-20 sm:h-32 max-md:hidden" },
  ],
  planner: [
    { name: "pot", className: "h-16 sm:h-24" },
    { name: "carrots", className: "h-10 sm:h-14 max-sm:hidden" },
    { name: "milk", className: "h-20 sm:h-28" },
  ],
  groceries: [
    { name: "greens", className: "h-16 sm:h-24" },
    { name: "bread", className: "h-12 sm:h-16 max-sm:hidden" },
    { name: "eggs", className: "h-12 sm:h-20 max-md:hidden" },
    { name: "apple", className: "h-12 sm:h-16" },
  ],
  account: [
    { name: "books", className: "h-14 sm:h-20 max-sm:hidden" },
    { name: "jar", className: "h-14 sm:h-24" },
  ],
};

/** The coloured shelf that opens each section. It runs the full width of the window, whatever the page's own width. */
export function ShelfHeader({ tone, title, children, actions }: { tone: ShelfTone; title: string; children?: ReactNode; actions?: ReactNode }) {
  const isHome = tone === "home";

  return (
    <header className={`shelf-header shelf-${tone}`}>
      <div className="relative isolate overflow-hidden">
        <div aria-hidden="true" className="shelf-disc" />
        <div className={`pantry-shelf-inner flex items-end justify-between gap-6 ${isHome ? "pt-8 sm:pt-12" : "pt-6 sm:pt-8"}`}>
          <div className={`min-w-0 flex-1 ${isHome ? "pb-8 sm:pb-12" : "pb-6 sm:pb-8"}`}>
            <h1 className={isHome ? "pantry-page-title text-[clamp(2.9rem,7vw,5.5rem)]!" : "pantry-page-title"}>{title}</h1>
            {children}
            {actions ? <div className="mt-5 flex flex-wrap gap-3">{actions}</div> : null}
          </div>
          <FoodRow className="shrink-0 gap-2 sm:gap-4" foods={shelfFoods[tone]} settle />
        </div>
      </div>
      <Plank />
    </header>
  );
}

/** A framed empty area: food on a shelf, then what to do next. */
export function EmptyShelf({ foods, title, children, headingLevel: Heading = "h2" }: { foods: readonly FoodArtName[]; title: string; children: ReactNode; headingLevel?: "h2" | "h3" }) {
  return (
    <div className="overflow-hidden rounded-[1.75rem] border border-[#e5e1d8] bg-white text-center">
      <div className="bg-[#f4ead0] pt-6">
        <ScaledFoodRow className="mx-auto h-24 justify-center gap-3 px-4" foods={foods} settle />
        <Plank slim />
      </div>
      <div className="px-5 py-7 sm:px-8">
        <Heading className="[font-family:Georgia,serif] text-2xl font-bold tracking-[-0.02em] text-[#1c2c24]">{title}</Heading>
        {children}
      </div>
    </div>
  );
}
