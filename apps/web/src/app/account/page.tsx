import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";

import ChangePasswordForm from "@/components/ChangePasswordForm";
import DeleteAccountSection from "@/components/DeleteAccountSection";
import AccountFriends from "@/components/friends/AccountFriends";
import ProfileAvatar from "@/components/ProfileAvatar";
import ProfileForm from "@/components/ProfileForm";
import { ShelfHeader } from "@/components/Shelf";
import SignedInShell from "@/components/SignedInShell";
import SignOutButton from "@/components/SignOutButton";
import StaplesDialog from "@/components/StaplesDialog";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { logger } from "@/lib/logger";
import { getKitchenCounts } from "@/services/account-service";
import { getSessionUser } from "@/services/auth-service";
import { getProfile } from "@/services/profile-service";

const headingClasses = "[font-family:Georgia,serif] text-2xl font-bold tracking-[-0.02em] text-[#1c2c24]";
const rowClasses = "flex items-center justify-between gap-3 px-5 py-4 sm:px-6";
const rowTitle = "font-bold text-[#1c2c24]";
const rowDetail = "mt-0.5 text-sm leading-6 text-[#5d6b61]";
const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]";

export default async function AccountPage() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const sessionUser = token ? await getSessionUser(token) : null;
  const user = sessionUser ? await getProfile(sessionUser.id) : null;
  if (!user) {
    redirect("/sign-in");
  }

  // The counts are a nicety: without them the rest of the page still works.
  const counts = await getKitchenCounts(user.id).catch((error: unknown) => {
    logger.error("request.failed", error, { method: "GET", route: "/account" });
    return null;
  });
  const stats = [
    { count: counts?.recipes, label: "Recipes", href: "/recipes" },
    { count: counts?.pantryItems, label: "Pantry items", href: "/pantry" },
  ];

  return (
    <SignedInShell activeSection="account">
      <div className="pantry-page pantry-page-form">
        <ShelfHeader title="Account" tone="account" />
        <div className="pantry-page-content space-y-8">
          <section aria-label="Your profile" className="rounded-[1.75rem] bg-[#cfdccb] p-4 sm:p-6">
            <div className="flex items-center gap-4">
              <ProfileAvatar className="size-16 text-3xl" user={user} />
              <div className="min-w-0">
                {user.name ? <p className={`${headingClasses} [overflow-wrap:anywhere]`}>{user.name}</p> : null}
                <p className="text-base leading-6 text-[#34463a] [overflow-wrap:anywhere]">{user.email}</p>
              </div>
            </div>
            <ul className="mt-5 grid grid-cols-2 gap-2 sm:gap-3">
              {stats.map(({ count, label, href }) => (
                <li key={href}>
                  <Link className={`flex h-full flex-col items-center rounded-2xl bg-[#edf3ea] px-2 py-3 text-center transition-colors hover:bg-white ${focusRing}`} href={href}>
                    <span className="[font-family:Georgia,serif] text-3xl font-bold leading-tight text-[#1c2c24]">{count ?? "–"}</span>
                    <span className="text-xs font-bold text-[#34463a] sm:text-sm">{label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <AccountFriends headingClassName={headingClasses} />

          <section aria-labelledby="account-settings-title">
            <h2 className={headingClasses} id="account-settings-title">Settings</h2>
            <div className="mt-4 divide-y divide-[#e5e1d8] rounded-[1.75rem] border border-[#e5e1d8] bg-white">
              <details className="group/profile">
                <summary className={`${rowClasses} cursor-pointer list-none rounded-t-[1.75rem] [&::-webkit-details-marker]:hidden ${focusRing}`}>
                  <span>
                    <span className={`block ${rowTitle}`}>Profile</span>
                    <span className={`block ${rowDetail}`}>{user.name ? "Your name and photo." : "Add your name and a photo."}</span>
                  </span>
                  <span className="pantry-button-secondary shrink-0">
                    <span className="group-open/profile:hidden">Edit</span>
                    <span className="hidden group-open/profile:inline">Close</span>
                  </span>
                </summary>
                <div className="px-5 pb-6 pt-1 sm:px-6"><ProfileForm user={user} /></div>
              </details>
              <details className="group">
                <summary className={`${rowClasses} cursor-pointer list-none [&::-webkit-details-marker]:hidden ${focusRing}`}>
                  <span>
                    <span className={`block ${rowTitle}`}>Password</span>
                    <span className={`block ${rowDetail}`}>Changing it signs out your other devices.</span>
                  </span>
                  <span className="pantry-button-secondary shrink-0">
                    <span className="group-open:hidden">Change</span>
                    <span className="hidden group-open:inline">Close</span>
                  </span>
                </summary>
                <div className="px-5 pb-6 sm:px-6"><ChangePasswordForm /></div>
              </details>
              <div className={rowClasses}>
                <div>
                  <h3 className={rowTitle}>Staples</h3>
                  <p className={rowDetail}>Things you always have, such as salt and oil.</p>
                </div>
                <StaplesDialog label="Edit" tone="account" />
              </div>
              <div className={rowClasses}>
                <div>
                  <h3 className={rowTitle}>How to use Pantry</h3>
                  <p className={rowDetail}>A short guide to each part of the app.</p>
                </div>
                <Link className="pantry-button-secondary shrink-0" href="/recipes?guide=1">Open guide</Link>
              </div>
              <div className={rowClasses}>
                <div>
                  <h3 className={rowTitle}>Sign out</h3>
                  <p className={rowDetail}>Sign out of Pantry on this device.</p>
                </div>
                <div className="shrink-0"><SignOutButton variant="button" /></div>
              </div>
            </div>
          </section>

          <section className="flex flex-wrap items-center justify-between gap-3 rounded-[1.75rem] border border-[#e8c3ad] px-5 py-4 sm:px-6">
            <div>
              <h2 className={rowTitle}>Delete account</h2>
              <p className={rowDetail}>Deletes your recipes, pantry, plans and lists for good.</p>
            </div>
            <DeleteAccountSection />
          </section>
        </div>
      </div>
    </SignedInShell>
  );
}
