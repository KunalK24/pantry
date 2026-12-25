import AuthShelf from "@/components/AuthShelf";
import ResetPasswordForm from "@/components/ResetPasswordForm";

export default function ResetPasswordPage() {
  return (
    <AuthShelf>
      <div className="rounded-[1.75rem] bg-white p-6 sm:p-8">
        <ResetPasswordForm />
      </div>
    </AuthShelf>
  );
}
