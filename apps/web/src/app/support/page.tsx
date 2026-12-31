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
      <LegalSection title="How do I report something?">
        <p>Open the friend’s recipe, or the friend in your list, and choose Report. You can also email <SupportEmail />, even if you don’t use Pantry. If a child is in danger, contact the police first.</p>
      </LegalSection>

      <LegalSection title="An intimate photo of me was shared without my consent">
        <p>Email <SupportEmail /> with the subject “Remove my photo”. You don’t need an account, and please don’t attach the photo. Include:</p>
        <ul>
          <li>what it shows and where it is, such as the person’s name and the recipe</li>
          <li>a statement that you believe in good faith it was shared without your consent</li>
          <li>how to contact you</li>
          <li>your signature, which can be your typed full name. Someone you authorize can sign for you.</li>
        </ul>
        <p>We’ll remove it and any identical copies we know of as soon as we can, and within 48 hours of a valid request.</p>
      </LegalSection>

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
