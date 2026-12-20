"use client";

import { useEffect, useRef } from "react";

type LoadMoreProps = { state: "idle" | "loading" | "error"; onLoadMore: () => void };

/** Loads the next page when scrolled into view. The button also works without scrolling. */
export default function LoadMore({ state, onLoadMore }: LoadMoreProps) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const loadRef = useRef(onLoadMore);

  useEffect(() => { loadRef.current = onLoadMore; }, [onLoadMore]);

  useEffect(() => {
    const button = buttonRef.current;
    if (state !== "idle" || !button) {
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        loadRef.current();
      }
    }, { rootMargin: "400px" });
    observer.observe(button);
    return () => observer.disconnect();
  }, [state]);

  return (
    <div className="mt-5 text-center">
      {state === "error" ? <p className="mb-2 text-sm font-semibold text-red-800" role="alert">More could not be loaded.</p> : null}
      <button className="pantry-button-secondary" disabled={state === "loading"} onClick={onLoadMore} ref={buttonRef} type="button">
        {state === "loading" ? "Loading..." : state === "error" ? "Try again" : "Show more"}
      </button>
    </div>
  );
}
