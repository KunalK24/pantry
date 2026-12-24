import type { ReactNode } from "react";

/** A plain window edge around a web capture. */
export function BrowserFrame({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-xl border border-[#d5d0c3] bg-white shadow-[0_24px_60px_rgba(42,48,38,0.14)] sm:rounded-2xl ${className}`}>
      <div aria-hidden="true" className="flex h-7 items-center gap-1.5 border-b border-[#e5e1d8] bg-[#f4f1e8] px-3 sm:h-9 sm:px-4">
        {[0, 1, 2].map((dot) => <span className="size-2 rounded-full bg-[#cfc9ba] sm:size-2.5" key={dot} />)}
      </div>
      {children}
    </div>
  );
}

/** A plain phone edge around an iPhone capture. */
export function PhoneFrame({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`overflow-hidden rounded-[2.2rem] border-[7px] border-[#1f2c25] bg-[#1f2c25] shadow-[0_24px_60px_rgba(42,48,38,0.24)] [&_img]:rounded-[1.75rem] [&_video]:rounded-[1.75rem] ${className}`}>
      {children}
    </div>
  );
}
