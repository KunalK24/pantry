import type { ReactNode } from "react";

import { FoodRow, Plank } from "@/components/Shelf";

/** The signed-out pages: a card on the green wall, above a stocked shelf. */
export default function AuthShelf({ children }: { children: ReactNode }) {
  return (
    <main className="flex w-full flex-1 flex-col overflow-x-clip bg-[#1d4435] text-[#1c2c24]">
      <div className="relative isolate flex flex-1 flex-col items-center justify-between overflow-hidden px-5 pt-6 sm:px-8 sm:pt-10">
        <div aria-hidden="true" className="absolute -right-[12%] bottom-0 -z-10 aspect-square w-[68%] translate-y-[38%] rounded-full bg-[#2b5d48] max-lg:w-[120%]" />
        <div className="w-full max-w-md">{children}</div>
        <FoodRow className="mt-10 justify-center gap-3 sm:gap-6" foods={[
          { name: "beans", className: "h-20 sm:h-28" },
          { name: "oil", className: "h-28 sm:h-40" },
          { name: "tomatoes", className: "h-12 sm:h-20" },
          { name: "pasta", className: "h-24 sm:h-36" },
          { name: "cheese", className: "h-16 max-md:hidden" },
          { name: "basil", className: "h-36 max-md:hidden" },
          { name: "eggs", className: "h-20 max-lg:hidden" },
        ]} settle />
      </div>
      <Plank />
    </main>
  );
}
