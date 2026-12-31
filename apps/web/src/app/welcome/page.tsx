import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import AccessRequestButton from "@/components/AccessRequestButton";
import { BrowserFrame, PhoneFrame } from "@/components/landing/DeviceFrame";
import LoopingVideo from "@/components/landing/LoopingVideo";
import { FoodRow, Plank } from "@/components/Shelf";
import { canShowLegalPages, legalLinks } from "@/lib/legal";

const title = "Pantry: cook what you have";
const description =
  "Save recipes from YouTube videos and Shorts, recipe sites and photos, keep track of the food in your kitchen, and see which of your recipes you can cook with it.";

export const metadata: Metadata = {
  title,
  description,
  alternates: { canonical: "/" },
  openGraph: { title, description, url: "/", siteName: "Pantry", type: "website" },
  twitter: { card: "summary_large_image", title, description },
};

const displayClasses = "[font-family:Georgia,serif] font-bold tracking-[-0.03em] text-balance";
const sectionHeadingClasses = `${displayClasses} text-[clamp(2.6rem,6vw,4.75rem)] leading-[0.98]`;
const buttonClasses =
  "inline-flex min-h-13 items-center justify-center rounded-full px-7 text-base font-bold transition-colors focus-visible:outline-3 focus-visible:outline-offset-3";
const mustardButtonClasses = `${buttonClasses} bg-[#ecc068] text-[#1c2c24] hover:bg-[#f6d28a] focus-visible:outline-[#fff4df]`;
const headerLinkClasses =
  "rounded-lg text-sm font-bold text-[#fff4df] underline-offset-6 hover:underline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#fff4df]";

const sectionLinks = [
  { href: "#import", label: "Import recipes" },
  { href: "#pantry", label: "Track your pantry" },
  { href: "#cook", label: "Find dinner" },
];

const footerLinks = [...(canShowLegalPages() ? legalLinks : []), { href: "/sign-in", label: "Sign in" }];

/** A picture from the running app, stored in public/landing. */
function Capture({ name, alt, width, height, sizes, priority = false }: { name: string; alt: string; width: number; height: number; sizes: string; priority?: boolean }) {
  return <Image alt={alt} className="h-auto w-full" height={height} priority={priority} sizes={sizes} src={`/landing/${name}.webp`} width={width} />;
}

const webSize = { width: 1280, height: 799 };
const phoneSize = { width: 720, height: 1565 };

function WeekPanel({ title: panelTitle, children, media, className }: { title: string; children: ReactNode; media: ReactNode; className: string }) {
  return (
    <li className={`flex min-w-0 flex-col overflow-hidden rounded-[2rem] pt-8 ${className}`}>
      <div className="px-7">
        <h3 className={`${displayClasses} text-3xl leading-tight`}>{panelTitle}</h3>
        <p className="mt-3 text-[1.0625rem] leading-7">{children}</p>
      </div>
      <div className="mt-auto pl-7 pt-9"><BrowserFrame className="rounded-b-none! rounded-tr-none! border-b-0 border-r-0">{media}</BrowserFrame></div>
    </li>
  );
}

export default function LandingPage() {
  return (
    <div className="overflow-x-clip bg-[#fbfaf6] text-[#1c2c24]">
      <a className="sr-only z-20 rounded-lg bg-white px-4 py-3 font-bold text-[#35644f] focus:not-sr-only focus:fixed focus:left-4 focus:top-4" href="#main">
        Skip to content
      </a>

      <header className="sticky top-0 z-10 bg-[#1d4435]">
        <div className="mx-auto flex w-full max-w-7xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <Link className={`${headerLinkClasses} [font-family:Georgia,serif] text-[1.7rem]! hover:no-underline`} href="/">Pantry</Link>
          <nav aria-label="On this page" className="hidden gap-8 lg:flex">
            {sectionLinks.map((link) => <a className={headerLinkClasses} href={link.href} key={link.href}>{link.label}</a>)}
          </nav>
          <div className="flex items-center gap-4 sm:gap-6">
            <Link className={`${headerLinkClasses} py-3`} href="/sign-in">Sign in</Link>
            <AccessRequestButton className={`${mustardButtonClasses} min-h-11! px-5! text-sm!`} />
          </div>
        </div>
      </header>

      <main className="[&_section]:scroll-mt-16" id="main">
        <section aria-labelledby="hero-title" className="relative isolate overflow-hidden bg-[#1d4435] text-[#fff4df]">
          <div aria-hidden="true" className="absolute -right-[12%] bottom-0 -z-10 aspect-square w-[68%] translate-y-[38%] rounded-full bg-[#2b5d48] max-lg:w-[120%]" />
          <div className="mx-auto grid w-full max-w-7xl gap-x-10 px-5 pt-10 sm:px-8 sm:pt-14 lg:grid-cols-[1fr_1.08fr]">
            <div className="flex flex-col justify-between">
              <div className="relative z-[1]">
                <h1 className={`${displayClasses} text-[clamp(3.9rem,8.6vw,7.4rem)] leading-[0.88] lg:w-[118%]`} id="hero-title">Cook what you have.</h1>
                <p className="mt-7 max-w-lg text-lg leading-8 text-[#dbe8da] sm:text-xl">
                  Pantry puts your recipes next to the food in your kitchen, so you can see what’s possible tonight and buy only what’s missing.
                </p>
                <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-4">
                  <AccessRequestButton className={mustardButtonClasses} />
                  <p className="text-sm leading-6 text-[#dbe8da]">In early testing by invitation.<br />On the web now, coming to iPhone.</p>
                </div>
              </div>
              <FoodRow className="mt-10 gap-4 max-lg:hidden" foods={[
                { name: "books", className: "h-20" },
                { name: "oil", className: "h-48" },
                { name: "tomatoCan", className: "h-28" },
                { name: "lemons", className: "h-16" },
              ]} settle />
            </div>
            <div className="relative mt-14 flex items-end lg:min-h-[31rem]">
              <BrowserFrame className="w-[90%] rounded-b-none! border-0!"><Capture {...webSize} alt="Pantry’s Home page on the web, with today’s dinner below the kitchen shelf" name="web-home" priority sizes="(min-width: 1024px) 36rem, 90vw" /></BrowserFrame>
              <PhoneFrame className="absolute bottom-0 right-0 w-[37%] max-w-64 max-sm:rounded-[1.2rem] max-sm:border-4"><Capture {...phoneSize} alt="Pantry’s Home on iPhone, with today’s dinner, expired food and the grocery list" name="phone-kitchen" priority sizes="(min-width: 640px) 16rem, 37vw" /></PhoneFrame>
            </div>
          </div>
          <Plank />
        </section>

        <section aria-labelledby="import-title" className="bg-[#a04d38] text-white" id="import">
          <div className="mx-auto grid w-full max-w-7xl items-center gap-14 px-5 py-20 sm:px-8 lg:grid-cols-[1.35fr_1fr] lg:py-28">
            <div>
              <h2 className={sectionHeadingClasses} id="import-title">Save a recipe from wherever you find it.</h2>
              <p className="mt-7 max-w-xl text-xl leading-9">
                Give Pantry a link, a photo or some text. It drafts the ingredients and steps for you to review and edit.
              </p>
              <p className="mt-10 text-lg font-bold">Import from</p>
              <ul className="mt-4 flex flex-wrap gap-3">
                {["Recipe sites", "Photos of recipes", "YouTube videos and Shorts", "Pasted text"].map((source) => (
                  <li className={`${displayClasses} rounded-2xl bg-[#fff4df] px-5 py-3 text-xl tracking-[-0.01em]! text-[#7d3422] sm:text-2xl`} key={source}>{source}</li>
                ))}
              </ul>
              <p className="mt-8 max-w-xl leading-7">If something is missing, you can fill it in before you save.</p>
            </div>
            <div className="relative mx-auto w-full max-w-[19rem]">
              <div aria-hidden="true" className="absolute -inset-x-12 inset-y-10 -rotate-6 rounded-[3rem] bg-[#e2c07a]" />
              <PhoneFrame className="relative"><LoopingVideo className="block h-auto w-full" height={1312} label="A YouTube Short’s link is pasted into Pantry on iPhone and becomes a recipe draft to review" poster="/landing/short-import.webp" src="/landing/short-import.mp4" width={604} /></PhoneFrame>
            </div>
          </div>
        </section>

        <section aria-labelledby="pantry-title" className="pt-20 lg:pt-28" id="pantry">
          <div className="mx-auto grid w-full max-w-7xl items-end gap-x-12 gap-y-6 px-5 sm:px-8 lg:grid-cols-[1.7fr_1fr]">
            <h2 className={sectionHeadingClasses} id="pantry-title">Know what’s in the kitchen, even at the store.</h2>
            <p className="max-w-xl text-xl leading-9 text-[#425347]">Keep a list of your food with amounts, where it’s stored and when it expires.</p>
          </div>
          <div className="mx-auto mt-14 grid w-full max-w-7xl gap-y-16 lg:grid-cols-[1.7fr_1fr] lg:gap-y-0">
            {/* Both columns share two rows, pictures then text, so their shelves stay level. */}
            <div className="lg:row-span-2 lg:grid lg:grid-rows-subgrid">
              <div className="flex flex-col justify-end">
                <div className="flex items-end gap-3 px-5 sm:px-8">
                  <BrowserFrame className="min-w-0 flex-1 rounded-b-none! border-b-0"><Capture {...webSize} alt="The pantry on the web, with food listed by where it’s stored" name="web-pantry" sizes="(min-width: 1024px) 45rem, 95vw" /></BrowserFrame>
                  <FoodRow className="shrink-0 max-sm:hidden" foods={[{ name: "beans", className: "h-28" }]} />
                </div>
                <Plank />
              </div>
              <div className="px-5 pt-8 sm:px-8">
                <h3 className={`${displayClasses} text-3xl`}>Use it before it goes off</h3>
                <p className="mt-3 max-w-xl text-lg leading-8 text-[#425347]">Home shows what has expired or will in the next three days. In your pantry, filter by location or by what’s expiring.</p>
              </div>
            </div>
            <div className="lg:row-span-2 lg:grid lg:grid-rows-subgrid">
              <div className="flex flex-col justify-end">
                <div className="flex items-end justify-center gap-2 px-5 sm:px-8">
                  <PhoneFrame className="relative w-60 shrink-0"><LoopingVideo className="block h-auto w-full" height={1312} label="A photo of a full fridge is added to Pantry on iPhone and becomes a list of 10 foods to check" poster="/landing/fridge-import.webp" src="/landing/fridge-import.mp4" width={604} /></PhoneFrame>
                  <FoodRow foods={[{ name: "milk", className: "h-36" }]} />
                </div>
                <Plank />
              </div>
              <div className="px-5 pt-8 sm:px-8">
                <h3 className={`${displayClasses} text-3xl`}>Add groceries from a photo</h3>
                <p className="mt-3 max-w-xl text-lg leading-8 text-[#425347]">Pantry suggests the items it can see in your fridge or shopping. You check them before they’re added.</p>
              </div>
            </div>
          </div>
        </section>

        <section aria-labelledby="cook-title" className="mt-20 overflow-clip bg-[#ebd5a3]" id="cook">
          <div className="mx-auto w-full max-w-7xl px-5 pt-20 sm:px-8 lg:pt-28">
            <div className="grid items-end gap-x-12 gap-y-6 lg:grid-cols-[1.7fr_1fr]">
              <h2 className={sectionHeadingClasses} id="cook-title">Tonight’s dinner might already be in there.</h2>
              <p className="max-w-xl text-xl leading-9">
                Pantry compares your saved recipes with the food you have and suggests the ones that fit. Every idea comes from your own collection.
              </p>
            </div>
            <div className="relative mt-14 lg:mx-auto lg:w-[78%]">
              <BrowserFrame className="rounded-b-none! border-0!"><Capture alt="Four recipe suggestions: three are ready to cook and one has 4 of 5 ingredients on hand" height={1200} name="web-ready-recipes" sizes="(min-width: 1024px) 60rem, 95vw" width={1920} /></BrowserFrame>
              <FoodRow className="absolute bottom-0 right-full mr-3 max-lg:hidden" foods={[{ name: "tomatoCan", className: "h-28" }]} />
              <FoodRow className="absolute bottom-0 left-full ml-3 max-lg:hidden" foods={[{ name: "eggs", className: "h-20" }]} />
            </div>
          </div>
          <Plank />
        </section>

        <section aria-labelledby="week-title" className="mx-auto w-full max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
          <h2 className={`${sectionHeadingClasses} max-w-4xl`} id="week-title">Plan it, shop it, cook it.</h2>
          <ol className="mt-12 grid gap-6 lg:grid-cols-3">
            <WeekPanel className="bg-[#dde7d9]" media={<Capture alt="A Monday in the meal planner with breakfast, lunch and dinner" height={400} name="web-planner" sizes="(min-width: 1024px) 24rem, 90vw" width={640} />} title="Plan the week">
              Put your recipes on the days and meals you want them, and set the servings.
            </WeekPanel>
            <WeekPanel className="bg-[#f0dfd2]" media={<Capture alt="A weekly grocery list with amounts to buy" height={514} name="web-grocery-list" sizes="(min-width: 1024px) 24rem, 90vw" width={900} />} title="Shop for what’s missing">
              Build a grocery list from your plan, checked against your pantry. Add what you bought to your pantry afterwards.
            </WeekPanel>
            <WeekPanel className="bg-[#5d3e48] text-[#fff4df]" media={<Capture alt="Checking how much of each ingredient is left after cooking" height={334} name="web-cooked-meal" sizes="(min-width: 1024px) 24rem, 90vw" width={640} />} title="Cook and keep count">
              Mark a meal as cooked, check the amounts used, and Pantry updates what’s left.
            </WeekPanel>
          </ol>
        </section>

        <section aria-labelledby="devices-title" className="bg-[#dde7d9]">
          <div className="mx-auto grid w-full max-w-7xl gap-14 px-5 pt-20 sm:px-8 lg:grid-cols-[1.2fr_1fr] lg:pt-28">
            <div className="lg:pb-24">
              <h2 className={sectionHeadingClasses} id="devices-title">Plan it big. Cook it small.</h2>
              <p className="mt-7 max-w-xl text-xl leading-9">The web and iPhone apps use one account, with the same recipes, pantry, plans and lists in both.</p>
              <dl className="mt-10 grid max-w-2xl gap-8 sm:grid-cols-2">
                <div>
                  <dt className={`${displayClasses} text-2xl`}>On the web</dt>
                  <dd className="mt-2 text-lg leading-8">Room to edit recipes and lay out a whole week.</dd>
                </div>
                <div>
                  <dt className={`${displayClasses} text-2xl`}>On iPhone, coming soon</dt>
                  <dd className="mt-2 text-lg leading-8">Take photos, tick off groceries, and cook one step at a time with the screen kept on.</dd>
                </div>
              </dl>
            </div>
            <div className="mx-auto grid w-full max-w-md grid-cols-2 items-end gap-5 self-end">
              <PhoneFrame><Capture {...phoneSize} alt="The grocery list on iPhone" name="phone-groceries" sizes="(min-width: 640px) 14rem, 45vw" /></PhoneFrame>
              <PhoneFrame className="mb-0"><Capture {...phoneSize} alt="Cooking mode on iPhone, showing one step at a time" name="phone-cooking" sizes="(min-width: 640px) 14rem, 45vw" /></PhoneFrame>
            </div>
          </div>
          <Plank />
        </section>

        <section aria-labelledby="access-title" className="bg-[#1d4435] text-center text-[#fff4df]">
          <div className="mx-auto w-full max-w-5xl px-5 pt-24 sm:px-8 lg:pt-32">
            <h2 className={`${displayClasses} text-[clamp(3.2rem,8vw,6.5rem)] leading-[0.92]`} id="access-title">What’s in your pantry?</h2>
            <p className="mx-auto mt-7 max-w-xl text-xl leading-9 text-[#dbe8da]">
              We’re inviting a small group of early testers. Tell us how you’d use Pantry, and if there’s a place for you we’ll email an invitation.
            </p>
            <div className="mt-9"><AccessRequestButton className={mustardButtonClasses} /></div>
          </div>
          <FoodRow className="mt-16 justify-center gap-3 px-3 sm:gap-6" foods={[
            { name: "eggs", className: "h-20 sm:h-28 max-md:hidden" },
            { name: "beans", className: "h-24 sm:h-36" },
            { name: "garlic", className: "h-14 sm:h-20 max-md:hidden" },
            { name: "oil", className: "h-36 sm:h-56" },
            { name: "tomatoes", className: "h-16 sm:h-24" },
            { name: "pasta", className: "h-32 sm:h-48" },
            { name: "cheese", className: "h-14 sm:h-20 max-lg:hidden" },
            { name: "basil", className: "h-32 sm:h-48 max-sm:hidden" },
            { name: "tomatoCan", className: "h-24 sm:h-32 max-lg:hidden" },
          ]} />
          <Plank />
        </section>
      </main>

      <footer className="bg-[#1d4435] text-[#fff4df]">
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-x-8 gap-y-4 px-5 py-8 sm:px-8">
          <p className="[font-family:Georgia,serif] text-xl font-bold">Pantry</p>
          <nav aria-label="Footer">
            <ul className="flex flex-wrap gap-6">
              {footerLinks.map((link) => <li key={link.href}><Link className={headerLinkClasses} href={link.href}>{link.label}</Link></li>)}
            </ul>
          </nav>
        </div>
      </footer>
    </div>
  );
}
