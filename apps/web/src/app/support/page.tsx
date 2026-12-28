import type { Metadata } from "next";

import LegalPage, { LegalLink, LegalSection, SupportEmail } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Support | Pantry",
  description: "Get help with Pantry.",
};

export default function SupportPage() {
  return (
    <LegalPage title="Support" intro={
      <p>Email <SupportEmail /> and tell us what happened, and whether you use the website or the iPhone app. Please don’t send your password.</p>
    }>
      <LegalSection title="I can’t sign in">
        <p>Choose <LegalLink href="/forgot-password">Forgot password</LegalLink> and enter your email. The reset link works for one hour. If it doesn’t arrive, check your spam folder.</p>
      </LegalSection>

      <LegalSection title="An import didn’t work">
        <p>Some sites block other services from reading them. Copy the recipe and import it as text instead. For photos, use good light and keep the words in focus. There’s also a daily import limit, so you may need to try again tomorrow.</p>
      </LegalSection>

      <LegalSection title="How do I turn off AI imports?">
        <p>In the iPhone app, open Account, then AI imports, and turn off permission. Pantry will ask again before your next import.</p>
      </LegalSection>

      <LegalSection title="How do I cancel a subscription?">
        <p>On your iPhone, open Settings, tap your name, then Subscriptions, and choose Pantry. Deleting the app or your account doesn’t cancel it.</p>
      </LegalSection>

      <LegalSection title="How do I delete my account?">
        <p>Open Account in the app or on the website and choose Delete account. This permanently deletes your recipes, pantry, plans and lists.</p>
      </LegalSection>
    </LegalPage>
  );
}
