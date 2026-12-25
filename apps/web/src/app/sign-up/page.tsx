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
      <div className="rounded-[1.75rem] bg-white p-6 sm:p-8">
        <SignUpForm inviteToken={inviteToken} />
      </div>
      <AccessRequestSection />
    </AuthShelf>
  );
}
