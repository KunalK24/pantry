import { cookies } from "next/headers";
import { redirect } from "next/navigation";

import ChangePasswordForm from "@/components/ChangePasswordForm";
import DeleteAccountSection from "@/components/DeleteAccountSection";
import SignedInShell from "@/components/SignedInShell";
import SignOutButton from "@/components/SignOutButton";
import { SESSION_COOKIE_NAME } from "@/lib/auth";
import { getSessionUser } from "@/services/auth-service";

const cardClasses = "rounded-2xl border border-[#ded9cf] bg-white p-5 sm:p-6";
const headingClasses = "[font-family:Georgia,serif] text-xl font-bold";

export default async function AccountPage() {
  const token = (await cookies()).get(SESSION_COOKIE_NAME)?.value;
  const user = token ? await getSessionUser(token) : null;
  if (!user) {
    redirect("/sign-in");
  }

  return (
    <SignedInShell activeSection="account">
      <div className="pantry-page pantry-page-form">
        <h1 className="pantry-page-title">Account</h1>
        <p className="mt-2 text-sm text-[#6f7a71]">Signed in as <strong>{user.email}</strong></p>
        <div className="pantry-page-content space-y-4">
          <section className={cardClasses}>
            <h2 className={headingClasses}>Change password</h2>
            <ChangePasswordForm />
          </section>
          <section className={`${cardClasses} flex flex-wrap items-center justify-between gap-3`}>
            <div>
              <h2 className={headingClasses}>Sign out</h2>
              <p className="mt-1 text-sm text-[#6f7a71]">Sign out of Pantry on this device.</p>
            </div>
            <SignOutButton variant="button" />
          </section>
          <section className={cardClasses}>
            <h2 className={headingClasses}>Delete account</h2>
            <p className="mt-2 text-sm leading-6 text-[#6f7a71]">
              Permanently delete your account and everything saved in it.
            </p>
            <DeleteAccountSection />
          </section>
        </div>
      </div>
    </SignedInShell>
  );
}
