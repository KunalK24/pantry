"use client";

import { clientFetch } from "@/lib/client-cache";

import type { FoodArtName } from "@pantry/shared/food-art";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Plank, ScaledFoodRow, type ShelfTone } from "@/components/Shelf";
import { GUIDE_ACTIVE_KEY, markGuideComplete } from "@/lib/first-use-guide";

const quietLink = "rounded-md py-2 text-sm font-bold text-[#1d4435] underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1d4435]";

type GuideStep = {
  href: "/recipes" | "/pantry" | "/meal-planner" | "/grocery-list" | "/";
  title: string;
  intro: string;
  /** Matches `data-first-use-target` on the control named by the first action. */
  target: string;
  tone: ShelfTone;
  foods: FoodArtName[];
  /** Done one after another. When `control` names a button, use its exact label. */
  actions: { control: string; detail: string }[];
  /** Another way to do it, or something worth knowing. It has no number because it isn't part of the sequence. */
  tip: { lead: string; detail: string };
};

// In the order someone new would use them. Each step leads into the next.
const steps: GuideStep[] = [
  {
    href: "/recipes",
    title: "Save a recipe",
    intro: "Start your recipe book with something you like to cook.",
    target: "recipes",
    tone: "recipes",
    foods: ["bowl", "books", "basil"],
    actions: [
      { control: "+ Import recipe", detail: "Paste the text, choose a photo, or enter a link to a recipe page, YouTube video or Short." },
      { control: "Review recipe", detail: "Pantry turns it into a draft. Fix anything that looks wrong." },
      { control: "Save recipe", detail: "It goes into your recipe book, ready to plan." },
    ],
    tip: { lead: "Rather type it in?", detail: "Select Add manually instead." },
  },
  {
    href: "/pantry",
    title: "Stock your pantry",
    intro: "Tell Pantry what you have, and it can show what you’re ready to cook.",
    target: "pantry",
    tone: "pantry",
    foods: ["beans", "rice", "oil"],
    actions: [
      { control: "Import from image", detail: "Choose a photo of your groceries. Just been shopping? Choose Scan receipt instead." },
      { control: "Review items", detail: "Pantry lists what it finds. Fix names and amounts, and clear anything you don’t want." },
      { control: "Save selected items", detail: "They go onto your pantry shelves." },
    ],
    tip: { lead: "Just one thing to add?", detail: "Select + Add ingredient. Pantry guesses a use-by date for fresh food, and Home reminds you to use it." },
  },
  {
    href: "/meal-planner",
    title: "Plan your week",
    intro: "Put recipes on the days you want to cook them.",
    target: "meal-planner",
    tone: "planner",
    foods: ["pot", "carrots", "milk"],
    actions: [
      { control: "+ Add", detail: "On the day you want to cook, choose a meal, then a recipe. Your plan saves as you go." },
      { control: "Add week to grocery list", detail: "Send every ingredient you need to a list." },
    ],
    tip: { lead: "Making it again?", detail: "Select the pencil on a meal to copy it to other days, or to change its meal or servings." },
  },
  {
    href: "/grocery-list",
    title: "Go shopping",
    intro: "Your list groups what you need and checks it against your pantry.",
    target: "grocery-list",
    tone: "groceries",
    foods: ["greens", "bread", "apple"],
    actions: [
      { control: "+ New list", detail: "Name a list for your trip, or open one you already have." },
      { control: "+ Add item", detail: "Type an item, or add from your recipes and pantry. Your list saves as you go." },
      { control: "Check items off", detail: "Select each one as it goes in your cart." },
      { control: "Add to pantry", detail: "Move what you’ve checked off into your pantry, even if the list isn’t finished. Or choose Scan receipt to add everything you bought." },
    ],
    tip: { lead: "Planned your week?", detail: "Add week to grocery list, in the planner, fills a list for you." },
  },
  {
    href: "/",
    title: "Cook what you have",
    intro: "Home brings it all together each day.",
    target: "home",
    tone: "home",
    foods: ["pasta", "tomatoes", "oil"],
    actions: [
      { control: "What to cook today", detail: "Open a meal you planned. Nothing planned? Choose one under Cook from your pantry." },
      { control: "Mark as cooked", detail: "Select this when you’ve finished cooking." },
      { control: "Update pantry", detail: "Check what’s left of each ingredient, so your pantry stays right." },
    ],
    tip: { lead: "Using things up?", detail: "Use soon shows food near its date. Anything past its date is under Expired." },
  },
];

type FirstUseGuideProps = {
  section: GuideStep["href"];
};

export default function FirstUseGuide({ section }: FirstUseGuideProps) {
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const timerRef = useRef<number | null>(null);
  const frameRef = useRef<number | null>(null);
  const highlightedRef = useRef<HTMLElement | null>(null);
  const previousPathRef = useRef<string | null>(null);
  const previousRequestRef = useRef(false);
  const [isActive, setIsActive] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [targetStatus, setTargetStatus] = useState<
    "idle" | "locating" | "highlighted" | "disabled" | "unavailable"
  >("idle");
  const isGuideRequested = searchParams.get("guide") === "1";
  const stepIndex = steps.findIndex((step) => step.href === section);
  const step = steps[stepIndex];
  const previousStep = steps[stepIndex - 1];
  const nextStep = steps[stepIndex + 1];
  const exitParams = new URLSearchParams(searchParams.toString());
  exitParams.delete("guide");
  const exitQuery = exitParams.toString();
  const exitHref = exitQuery ? `${pathname}?${exitQuery}` : pathname;

  useEffect(() => {
    let isStoredActive = false;

    try {
      isStoredActive = window.sessionStorage.getItem(GUIDE_ACTIVE_KEY) === "true";
      if (isGuideRequested) {
        window.sessionStorage.setItem(GUIDE_ACTIVE_KEY, "true");
      }
    } catch {
      // The URL still opens the guide when session storage is unavailable.
    }

    const shouldShow = isGuideRequested || isStoredActive;
    let isCurrent = true;
    queueMicrotask(() => {
      if (!isCurrent) {
        return;
      }

      // Recorded here, not above, so an effect that is cancelled and run again still opens the guide.
      const isNewPage = previousPathRef.current !== pathname;
      const isNewRequest = isGuideRequested && !previousRequestRef.current;
      previousPathRef.current = pathname;
      previousRequestRef.current = isGuideRequested;

      setIsActive(shouldShow);
      if (shouldShow && (isNewPage || isNewRequest)) {
        setIsOpen(true);
      }
    });

    return () => {
      isCurrent = false;
    };
  }, [isGuideRequested, pathname]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) {
      return;
    }

    if (isOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }

    return () => {
      if (dialog.open) {
        dialog.close();
      }
    };
  }, [isActive, isOpen]);

  useEffect(() => () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    if (frameRef.current !== null) {
      window.cancelAnimationFrame(frameRef.current);
    }
    highlightedRef.current?.classList.remove("first-use-guide-highlight");
  }, []);

  async function saveCompletion() {
    try {
      const response = await clientFetch("/api/auth/me", { cache: "no-store" });
      if (!response.ok) {
        return;
      }

      const payload: unknown = await response.json();
      if (
        typeof payload === "object" &&
        payload !== null &&
        "user" in payload &&
        typeof payload.user === "object" &&
        payload.user !== null &&
        "id" in payload.user &&
        typeof payload.user.id === "string"
      ) {
        markGuideComplete(payload.user.id);
      }
    } catch {
      // The guide can close even if completion cannot be saved.
    }
  }

  function clearHighlight() {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    if (frameRef.current !== null) {
      window.cancelAnimationFrame(frameRef.current);
    }
    highlightedRef.current?.classList.remove("first-use-guide-highlight");
    highlightedRef.current = null;
  }

  function finishGuide() {
    clearHighlight();
    try {
      window.sessionStorage.removeItem(GUIDE_ACTIVE_KEY);
    } catch {
      // The current page can still close the guide.
    }

    setIsActive(false);
    setIsOpen(false);
    void saveCompletion();
  }

  function showActualControl() {
    clearHighlight();
    dialogRef.current?.close();
    setIsOpen(false);
    setTargetStatus("locating");

    const startedAt = Date.now();
    function focusControl() {
      const targets = document.querySelectorAll<HTMLElement>(
        `[data-first-use-target="${step.target}"]`,
      );
      const target = Array.from(targets).find(
        (element) => element.getClientRects().length > 0,
      );

      if (!target) {
        if (Date.now() - startedAt < 15000) {
          timerRef.current = window.setTimeout(focusControl, 250);
        } else {
          setTargetStatus("unavailable");
        }
        return;
      }

      setTargetStatus(target.matches(":disabled") ? "disabled" : "highlighted");
      highlightedRef.current = target;
      target.classList.add("first-use-guide-highlight");
      const headerHeight = document.querySelector<HTMLElement>("[data-signed-in-header]")?.getBoundingClientRect().height ?? 0;
      const targetTop = window.scrollY + target.getBoundingClientRect().top;
      window.scrollTo({
        top: Math.max(0, targetTop - headerHeight - 24),
        behavior: "smooth",
      });
      target.focus({ preventScroll: true });
      timerRef.current = window.setTimeout(() => {
        target.classList.remove("first-use-guide-highlight");
        if (highlightedRef.current === target) {
          highlightedRef.current = null;
        }
        setTargetStatus("idle");
      }, 15000);
    }

    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = window.requestAnimationFrame(focusControl);
    });
  }

  if (!isActive) {
    return null;
  }

  const nextLink = nextStep ? (
    <Link className="pantry-button-primary" href={`${nextStep.href}?guide=1`}>
      <span>Next<span className="max-sm:sr-only">: {nextStep.title}</span></span>
    </Link>
  ) : (
    <Link className="pantry-button-primary" href={exitHref} onClick={finishGuide}>
      Finish guide
    </Link>
  );
  const status = targetStatus === "locating" ? "Finding it on the page..."
    : targetStatus === "highlighted" ? `Look for “${step.actions[0].control}”`
      : targetStatus === "disabled" ? section === "/meal-planner" ? "Add a recipe first, then you can plan it." : "This isn’t available right now."
        : targetStatus === "unavailable" ? "Couldn’t find it. Try again shortly." : null;

  return (
    <>
      <dialog
        aria-describedby="first-use-guide-description"
        aria-labelledby="first-use-guide-title"
        className="pantry-dialog"
        onCancel={(event) => {
          event.preventDefault();
          setIsOpen(false);
        }}
        ref={dialogRef}
      >
        {/* The same shelf that opens the step's own page. */}
        <div className={`shelf-${step.tone} bg-(--shelf) text-(--on-shelf)`}>
          <div className="relative isolate overflow-hidden px-5 pt-5 sm:px-7 sm:pt-6">
            <div aria-hidden="true" className="shelf-disc" />
            <div className="flex items-center justify-between gap-4">
              <p className="text-sm font-bold">Step {stepIndex + 1} of {steps.length}</p>
              <button
                aria-label="Close guide instructions"
                className="pantry-dialog-close"
                onClick={() => setIsOpen(false)}
                type="button"
              >
                Close
              </button>
            </div>
            <div className="mt-3 flex items-end justify-between gap-4">
              <div className="min-w-0 pb-5 sm:pb-6">
                <h2 className="[font-family:Georgia,serif] text-3xl font-bold leading-none tracking-[-0.03em] sm:text-4xl" id="first-use-guide-title">
                  {step.title}
                </h2>
                <p className="mt-3 text-base leading-6" id="first-use-guide-description">{step.intro}</p>
              </div>
              <ScaledFoodRow className="h-24 shrink-0 gap-2 max-sm:hidden" foods={step.foods} settle />
            </div>
          </div>
          <Plank slim />
        </div>

        <ol className="divide-y divide-[#e5e1d8] px-5 sm:px-7">
          {step.actions.map((action, index) => (
            <li className="flex gap-4 py-4" key={action.control}>
              <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[#ecc068] [font-family:Georgia,serif] text-lg font-bold text-[#1c2c24]">
                {index + 1}
              </span>
              <div>
                <p className="font-bold leading-6 text-[#1c2c24]">{action.control}</p>
                <p className="mt-0.5 text-sm leading-6 text-[#425347]">{action.detail}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mx-5 mb-5 rounded-2xl bg-[#f4ead0] px-4 py-3 text-sm leading-6 text-[#425347] sm:mx-7">
          <span className="font-bold text-[#1c2c24]">{step.tip.lead}</span> {step.tip.detail}
        </p>

        {/* Stays in view when the steps are taller than the screen. */}
        <div className="sticky bottom-0 border-t border-[#e5e1d8] bg-[#fbfaf6] px-5 py-4 sm:px-7">
          <ol aria-label="Guide progress" className="flex gap-1.5">
            {steps.map((item, index) => (
              <li
                aria-current={index === stepIndex ? "step" : undefined}
                className={`h-1.5 flex-1 rounded-full ${index <= stepIndex ? "bg-[#1d4435]" : "bg-[#dfe6da]"}`}
                key={item.href}
              >
                <span className="sr-only">{item.title}</span>
              </li>
            ))}
          </ol>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            {nextStep ? <Link className={quietLink} href={exitHref} onClick={finishGuide}>Skip guide</Link> : null}
            <div className="ml-auto flex flex-wrap justify-end gap-2">
              {previousStep ? <Link className="pantry-button-secondary" href={`${previousStep.href}?guide=1`}>Back</Link> : null}
              <button className="pantry-button-secondary" onClick={showActualControl} type="button">Show me</button>
              {nextLink}
            </div>
          </div>
        </div>
      </dialog>

      {!isOpen ? (
        // Runs the full width between the navigation and the page's own shelf.
        <aside aria-label="Pantry guide controls" className="mx-[calc(50%-50vw)] bg-[#f4ead0] text-[#1c2c24]">
          <div className="pantry-shelf-inner flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2.5">
            <p className="text-sm">
              <span className="font-bold">Step {stepIndex + 1} of {steps.length}: {step.title}</span>
              <span className="block text-[#5b4a22] sm:ml-3 sm:inline" role="status">{status}</span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {nextStep ? <Link className={`${quietLink} mr-1`} href={exitHref} onClick={finishGuide}>Skip guide</Link> : null}
              <button className="pantry-button-secondary" onClick={() => setIsOpen(true)} type="button">Instructions</button>
              {nextLink}
            </div>
          </div>
        </aside>
      ) : null}
    </>
  );
}
