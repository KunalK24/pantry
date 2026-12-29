import AccessRequestSection from "@/components/AccessRequestSection";
import AuthShelf from "@/components/AuthShelf";
import SignUpForm from "@/components/SignUpForm";

export default async function SignUpPage({
  searchParams,
}: {
  searchParams: Promise<{ invite?: string | string[] }>;
}) {
  const { invite } = await searchParams;
  const inviteToken = typeof invite === "string" ? invite : null;

  return (
    <AuthShelf>
      {/* Someone who has just joined doesn't need the request form below the card. */}
      <div className="rounded-[1.75rem] bg-white p-6 sm:p-8 [&:has([data-signed-up])+*]:hidden">
        <SignUpForm inviteToken={inviteToken} />
      </div>
      <AccessRequestSection />
    </AuthShelf>
  );
}
