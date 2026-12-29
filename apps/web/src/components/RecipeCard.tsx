import Link from "next/link";
import type { ReactNode } from "react";

import RecipeThumbnail from "@/components/RecipeThumbnail";

type RecipeCardProps = {
  id: string;
  /** Where the card leads, when it is not one of your own recipes. */
  href?: string;
  name: string;
  imageUrl: string | null;
  timeMinutes: number | null;
  label?: string;
  /** The friend whose recipe this is, or anything else shown as written. */
  from?: string;
  ingredientCount?: number;
  description?: string | null;
  availability?: string | null;
  /** Everything is on hand, so the availability stands out. */
  isReady?: boolean;
  actions?: ReactNode;
  /** A small wide card with the actions on their own row under the text. */
  actionsBelow?: boolean;
  headingLevel?: "h2" | "h3";
  /** A tall card with the cover on top, for grids. */
  compact?: boolean;
};

export default function RecipeCard({
  id,
  href = `/recipes/${id}`,
  name,
  imageUrl,
  timeMinutes,
  label,
  from,
  ingredientCount,
  description,
  availability,
  isReady = false,
  actions,
  actionsBelow = false,
  headingLevel = "h3",
  compact = false,
}: RecipeCardProps) {
  const Heading = headingLevel;

  return (
    <article className={`group relative h-full overflow-hidden rounded-[1.5rem] border border-[#e5e1d8] bg-white transition-shadow hover:shadow-[0_14px_34px_rgba(28,44,36,0.13)] focus-within:border-[#35644f] ${compact ? "flex flex-col" : `grid grid-cols-[6.5rem_minmax(0,1fr)] ${actionsBelow ? "sm:grid-cols-[8.5rem_minmax(0,1fr)]" : "sm:grid-cols-[11rem_minmax(0,1fr)]"}`}`}>
      {compact || !actionsBelow ? <RecipeThumbnail className={compact ? "aspect-[4/3] w-full rounded-none!" : "h-full min-h-32 w-full rounded-none!"} id={id} imageUrl={imageUrl} name={name} /> : (
        // Out of the flow, so the text sets the card's height and a tall photo can't stretch it.
        <div className="relative min-h-32">
          <RecipeThumbnail className="absolute inset-0 h-full w-full rounded-none!" id={id} imageUrl={imageUrl} name={name} />
        </div>
      )}
      <div className={`flex min-w-0 flex-1 flex-col ${compact ? "p-3.5 sm:p-5" : actionsBelow ? "p-4" : "p-4 sm:p-5"}`}>
        <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.825rem] font-semibold text-[#69766c]">
          {from ? <span className="font-bold text-[#a04d38] [overflow-wrap:anywhere]">{from}</span> : null}
          {label ? <span className="font-bold capitalize text-[#a04d38]">{label}</span> : null}
          {timeMinutes !== null ? <span>{timeMinutes} min</span> : null}
          {ingredientCount !== undefined ? <span className={compact ? "max-sm:hidden" : undefined}>{ingredientCount} {ingredientCount === 1 ? "ingredient" : "ingredients"}</span> : null}
        </div>
        <Heading className={`[font-family:Georgia,serif] text-lg font-bold leading-tight tracking-[-0.02em] text-[#1c2c24] ${actionsBelow ? "sm:text-xl" : "sm:text-[1.5rem]"}`}>
          <Link className="underline-offset-4 after:absolute after:inset-0 after:rounded-[1.5rem] group-hover:underline focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-[#35644f]" href={href}>
            {name}
          </Link>
        </Heading>
        {description ? <p className={`mt-1.5 line-clamp-2 text-sm leading-6 text-[#69766c] ${compact ? "max-sm:hidden" : ""}`}>{description}</p> : null}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
          {availability ? <p className={`text-sm font-bold ${isReady ? "rounded-full bg-[#ecc068] px-3 py-1 text-[#1c2c24]" : "text-[#35644f]"}`}>{availability}</p> : null}
          {actions && !actionsBelow ? <div className="relative z-10 -my-1 -mr-2 ml-auto flex items-center max-sm:-ml-2">{actions}</div> : null}
        </div>
        {actions && actionsBelow ? <div className="relative z-10 mt-3">{actions}</div> : null}
      </div>
    </article>
  );
}
