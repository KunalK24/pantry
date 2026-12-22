import Link from "next/link";
import { Suspense, type ReactNode } from "react";

import FirstUseGuide from "@/components/FirstUseGuide";

type Section = "home" | "recipes" | "pantry" | "grocery-list" | "meal-planner" | "account";
type Tab = "home" | "recipes" | "pantry" | "planner" | "groceries";

type IconName = Tab | "settings" | "help";

// The same five tabs as the mobile app.
const tabs: { href: string; label: string; key: Tab; icon: IconName }[] = [
  { href: "/", label: "Home", key: "home", icon: "home" },
  { href: "/recipes", label: "Recipes", key: "recipes", icon: "recipes" },
  { href: "/pantry", label: "Pantry", key: "pantry", icon: "pantry" },
  { href: "/meal-planner", label: "Planner", key: "planner", icon: "planner" },
  { href: "/grocery-list", label: "Groceries", key: "groceries", icon: "groceries" },
];

const tabForSection: Record<Section, Tab | null> = {
  home: "home",
  recipes: "recipes",
  pantry: "pantry",
  "meal-planner": "planner",
  "grocery-list": "groceries",
  account: null,
};

const iconPaths: Record<IconName, ReactNode> = {
  home: <><path d="M4 11.5 12 5l8 6.5" /><path d="M6 10v9h12v-9" /><path d="M10 19v-5h4v5" /></>,
  recipes: <><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5Z" /><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3" /><path d="M9 7h6" /></>,
  pantry: <><path d="M4 9h16l-1.5 10h-13Z" /><path d="M8 9l3-5" /><path d="M16 9l-3-5" /><path d="M9 13v3" /><path d="M15 13v3" /></>,
  planner: <><rect height="15" rx="2" width="16" x="4" y="5" /><path d="M4 10h16" /><path d="M8 3v4" /><path d="M16 3v4" /></>,
  groceries: <><path d="M3 4h2.5l2 11h10.5l2-8H7" /><circle cx="9.5" cy="19" r="1.3" /><circle cx="17" cy="19" r="1.3" /></>,
  settings: <><path d="M10.3 3.3a1.8 1.8 0 0 1 3.4 0l.3.9a1.8 1.8 0 0 0 2.4 1l.9-.4a1.8 1.8 0 0 1 2.4 2.4l-.4.9a1.8 1.8 0 0 0 1 2.4l.9.3a1.8 1.8 0 0 1 0 3.4l-.9.3a1.8 1.8 0 0 0-1 2.4l.4.9a1.8 1.8 0 0 1-2.4 2.4l-.9-.4a1.8 1.8 0 0 0-2.4 1l-.3.9a1.8 1.8 0 0 1-3.4 0l-.3-.9a1.8 1.8 0 0 0-2.4-1l-.9.4a1.8 1.8 0 0 1-2.4-2.4l.4-.9a1.8 1.8 0 0 0-1-2.4l-.9-.3a1.8 1.8 0 0 1 0-3.4l.9-.3a1.8 1.8 0 0 0 1-2.4l-.4-.9a1.8 1.8 0 0 1 2.4-2.4l.9.4a1.8 1.8 0 0 0 2.4-1Z" /><circle cx="12" cy="12" r="3" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7" /><path d="M12 17h.01" /></>,
};

function Icon({ name, className = "h-6 w-6" }: { name: IconName; className?: string }) {
  return (
    <svg aria-hidden="true" className={className} fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
      {iconPaths[name]}
    </svg>
  );
}

function CookingPotMark() {
  return (
    <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.8" viewBox="0 0 24 24">
      <path d="M4 10h16" />
      <path d="M6 10v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-8" />
      <path d="M5 10V9a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v1" />
      <path d="M10 4h4" />
      <path d="M12 4v3" />
    </svg>
  );
}

const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]";
const roundButton = `flex h-11 w-11 items-center justify-center rounded-full transition-colors ${focusRing}`;

export default function SignedInShell({
  activeSection,
  children,
}: {
  activeSection: Section;
  children: ReactNode;
}) {
  const activeTab = tabForSection[activeSection];

  return (
    <div className="min-h-dvh bg-[#fbfaf6] text-[#24342b]">
      <header className="sticky top-0 z-30 border-b border-[#e5e1d8] bg-[#f4f1e8]/95 backdrop-blur" data-signed-in-header>
        <div className="flex items-center gap-4 px-5 py-3 sm:px-8 xl:px-12">
          <Link className={`flex shrink-0 items-center gap-2.5 rounded-md ${focusRing}`} href="/">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#35644f] text-white">
              <CookingPotMark />
            </span>
            <span className="[font-family:Georgia,serif] text-[1.75rem] font-bold text-[#24342b]">Pantry</span>
          </Link>

          {/* Wide screens: the tabs sit in the header. Narrow screens use the floating bar below. */}
          <nav aria-label="Primary navigation" className="hidden flex-1 justify-center md:flex">
            <ul className="flex gap-1 rounded-2xl bg-[#ebe7dc] p-1">
              {tabs.map((tab) => {
                const isActive = tab.key === activeTab;
                return (
                  <li key={tab.key}>
                    <Link
                      aria-current={isActive ? "page" : undefined}
                      className={`flex min-h-10 items-center gap-2 rounded-xl px-3 text-sm font-bold lg:px-4 transition-colors ${focusRing} ${
                        isActive ? "bg-white text-[#285843] shadow-[0_4px_14px_rgba(42,48,38,0.08)]" : "text-[#66746a] hover:bg-white/60 hover:text-[#285843]"
                      }`}
                      href={tab.href}
                    >
                      {/* Icons only where there is room for all five tabs with labels. */}
                      <Icon className="hidden h-[18px] w-[18px] lg:block" name={tab.icon} />
                      {tab.label}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-2 md:ml-0">
            <Link
              aria-label="How to use Pantry"
              className={`${roundButton} text-[#35644f] hover:bg-white/70`}
              href="/recipes?guide=1"
              title="How to use Pantry"
            >
              <Icon className="h-5 w-5" name="help" />
            </Link>
            <Link
              aria-current={activeSection === "account" ? "page" : undefined}
              aria-label="Account settings"
              className={`${roundButton} border border-[#e5e1d8] ${
                activeSection === "account" ? "bg-[#35644f] text-white" : "bg-white text-[#35644f] hover:bg-[#eef3ee]"
              }`}
              href="/account"
              title="Account settings"
            >
              <Icon className="h-5 w-5" name="settings" />
            </Link>
          </div>
        </div>
      </header>

      <main className="min-w-0 px-5 pb-32 pt-7 sm:px-8 md:pb-10 lg:px-10 lg:py-10 xl:px-12">
        {activeSection === "home" || activeSection === "account" ? null : <Suspense fallback={null}>
          <FirstUseGuide section={`/${activeSection}`} />
        </Suspense>}
        {children}
      </main>

      <nav
        aria-label="Primary navigation"
        className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-30 rounded-[28px] border border-[#e5e1d8] bg-white/95 p-1.5 shadow-[0_10px_30px_rgba(36,52,43,0.14)] backdrop-blur md:hidden"
      >
        <ul className="grid grid-cols-5">
          {tabs.map((tab) => {
            const isActive = tab.key === activeTab;
            return (
              <li key={tab.key}>
                <Link
                  aria-current={isActive ? "page" : undefined}
                  className={`flex flex-col items-center gap-0.5 rounded-[22px] py-1.5 text-[11px] font-bold transition-colors ${focusRing} ${
                    isActive ? "text-[#285843]" : "text-[#66746a] hover:text-[#285843]"
                  }`}
                  href={tab.href}
                >
                  <span className={`flex h-8 w-12 items-center justify-center rounded-full ${isActive ? "bg-[#e3ede5]" : ""}`}>
                    <Icon className="h-[22px] w-[22px]" name={tab.icon} />
                  </span>
                  {tab.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
