import AuthShelf from "@/components/AuthShelf";
import ForgotPasswordForm from "@/components/ForgotPasswordForm";

export default function ForgotPasswordPage() {
  return (
    <AuthShelf>
      <div className="rounded-[1.75rem] bg-white p-6 sm:p-8">
        <ForgotPasswordForm />
      </div>
    </AuthShelf>
  );
}
