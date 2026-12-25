import AccessRequestSection from "@/components/AccessRequestSection";
import AuthShelf from "@/components/AuthShelf";
import SignInForm from "@/components/SignInForm";

export default function SignInPage() {
  return (
    <AuthShelf>
      <div className="rounded-[1.75rem] bg-white p-6 sm:p-8">
        <SignInForm />
      </div>
      <AccessRequestSection />
    </AuthShelf>
  );
}
