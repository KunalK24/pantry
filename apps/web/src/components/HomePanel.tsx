import type { FoodArtName } from "@pantry/shared/food-art";
import { Children, type ReactNode } from "react";

import { HomeFoodRow, Plank, type ShelfTone } from "@/components/Shelf";

/** "today" and "friends" are Home's own shelf colours; no page has them. */
type HomeTone = ShelfTone | "today" | "friends";

export const homeSectionTitle = "[font-family:Georgia,serif] text-[clamp(1.9rem,4vw,2.75rem)] font-bold leading-none tracking-[-0.03em] text-[#1c2c24]";

/** A Home section with a message instead of cards, on its own coloured shelf. */
export default function HomePanel({ id, title, tone, foods, actions, children, className = "", titleTarget }: {
  id: string; title: string; tone: HomeTone; foods: readonly FoodArtName[]; actions: ReactNode; children: ReactNode; className?: string;
  /** Lets the first-use guide find and focus the title. */
  titleTarget?: string;
}) {
  return (
    <section aria-labelledby={id} className={`shelf-${tone} flex min-w-0 flex-col justify-between overflow-hidden rounded-[2rem] bg-(--shelf) text-(--on-shelf) ${className}`}>
      <div className="relative flex flex-1 items-end justify-between gap-6 px-5 sm:px-8">
        <div className="min-w-0 self-start py-5 sm:py-6">
          <h2 className={`${homeSectionTitle} w-fit rounded-lg text-inherit!`} data-first-use-target={titleTarget} id={id} tabIndex={titleTarget ? -1 : undefined}>{title}</h2>
          <p className="mt-2 max-w-xl text-pretty text-base opacity-90">{children}</p>
          <div className="mt-5 flex flex-wrap gap-3">{actions}</div>
        </div>
        {/* The drawings keep their size, so a narrower screen shows fewer. A phone has room for one, beside the button. */}
        <HomeFoodRow className="shrink-0 gap-4 max-lg:hidden" foods={foods} />
        <HomeFoodRow className="shrink-0 gap-4 max-md:hidden lg:hidden" foods={foods.slice(-2)} />
        <HomeFoodRow className="absolute bottom-0 right-5 sm:right-8 md:hidden" foods={foods.slice(-1)} />
      </div>
      <Plank />
    </section>
  );
}

// Far wider than the panel, which clips it, so each row stands on one unbroken plank.
const plank = <div className="-mx-[100vw]"><Plank /></div>;

/** A Home section with recipe cards standing on its coloured shelf. The cards are enough decoration, so there is no food beside them. */
export function HomeCardShelf({ id, title, tone, action, children, titleTarget }: {
  id: string; title: string; tone: HomeTone; action: ReactNode; children: ReactNode;
  /** Lets the first-use guide find and focus the title. */
  titleTarget?: string;
}) {
  return (
    <section aria-labelledby={id} className={`shelf-${tone} min-w-0 overflow-hidden rounded-[2rem] bg-(--shelf) px-4 text-(--on-shelf) sm:px-8`}>
      <div className="flex flex-wrap items-center justify-between gap-3 pt-5 max-sm:px-1 sm:pt-6">
        <h2 className={`${homeSectionTitle} w-fit rounded-lg text-inherit!`} data-first-use-target={titleTarget} id={id} tabIndex={titleTarget ? -1 : undefined}>{title}</h2>
        {action}
      </div>
      <ul className="mt-5 grid grid-cols-2 gap-x-3 gap-y-5 sm:gap-x-5 lg:grid-cols-4">
        {Children.toArray(children).map((card, index) => (
          <li className="flex min-w-0 flex-col" key={index}>
            {/* The cream frame keeps a cover apart from a wall of the same colour. */}
            <div className="pantry-on-white min-w-0 flex-1 text-[#24342b] [&>*]:rounded-b-none! [&>*]:border-4! [&>*]:border-b-0! [&>*]:border-(--recipe-card)!">{card}</div>
            {plank}
          </li>
        ))}
      </ul>
    </section>
  );
}
