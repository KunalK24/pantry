import Link from "next/link";
import type { ReactNode } from "react";

import RecipeThumbnail from "@/components/RecipeThumbnail";

type RecipeCardProps = {
  id: string;
  name: string;
  imageUrl: string | null;
  timeMinutes: number | null;
  label?: string;
  ingredientCount?: number;
  description?: string | null;
  availability?: string | null;
  actions?: ReactNode;
  /** Puts the actions under the text instead of beside it, leaving more room for the name. */
  actionsBelow?: boolean;
  headingLevel?: "h2" | "h3";
  compact?: boolean;
};

export default function RecipeCard({
  id,
  name,
  imageUrl,
  timeMinutes,
  label,
  ingredientCount,
  description,
  availability,
  actions,
  actionsBelow = false,
  headingLevel = "h3",
  compact = false,
}: RecipeCardProps) {
  const Heading = headingLevel;

  return (
    <article className={`relative grid h-full rounded-2xl border border-[#e5e1d8] bg-white shadow-[0_4px_16px_rgba(36,52,43,0.03)] transition-colors hover:border-[#a8c4aa] focus-within:border-[#35644f] ${compact ? "grid-cols-1 gap-4 px-5 py-6" : "grid-cols-[4.5rem_minmax(0,1fr)] items-start gap-x-4 gap-y-3 p-4 md:grid-cols-[10rem_minmax(0,1fr)_auto] md:items-center md:gap-6 md:px-5 md:py-6"}`}>
      <RecipeThumbnail className={compact ? "aspect-[4/3] w-full" : "aspect-square w-full md:aspect-[4/3] md:w-40"} id={id} imageUrl={imageUrl} name={name} />
      <div className="min-w-0">
        <div className="mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs md:mb-2">
          {label ? <span className="text-[0.825rem] font-bold uppercase tracking-[0.08em] text-[#c5745a] md:tracking-[0.12em]">{label}</span> : null}
          {timeMinutes !== null ? <span className="text-[0.825rem] font-semibold text-[#78837b]">◷ {timeMinutes} min</span> : null}
          {ingredientCount !== undefined ? <span className="text-[0.825rem] font-semibold text-[#78837b]">{ingredientCount} {ingredientCount === 1 ? "ingredient" : "ingredients"}</span> : null}
        </div>
        <Heading className={`[font-family:Georgia,serif] ${compact ? "text-[1.35rem]" : "text-lg"} font-bold leading-tight text-[#24342b] md:text-[1.5rem]`}>
          <Link className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-offset-2 focus-visible:after:outline-[#35644f]" href={`/recipes/${id}`}>
            {name}
          </Link>
        </Heading>
        {description ? <p className="mt-1 line-clamp-2 text-sm leading-6 md:mt-2 text-[#7b857d]">{description}</p> : null}
        {availability ? <p className="mt-1.5 text-sm font-bold text-[#285843] md:mt-3">{availability}</p> : null}
        {actions && actionsBelow ? <div className="relative z-10 mt-3 md:mt-4">{actions}</div> : null}
      </div>
      {actions && !actionsBelow ? <div className={`relative z-10 flex flex-wrap items-center gap-2 md:justify-end ${compact ? "" : "col-start-2 -my-1 -ml-2.5 md:col-start-auto md:my-0 md:ml-0"}`}>{actions}</div> : null}
    </article>
  );
}
