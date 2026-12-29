import type { Metadata } from "next";

import LegalPage, { Detail, LegalLink, LegalSection, SupportEmail } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Terms of use | Pantry",
  description: "The terms for using Pantry on the web and iPhone.",
};

export default function TermsPage() {
  return (
    <LegalPage dated title="Terms of use" intro={
      <p>These terms are an agreement between you and <Detail name="operatorName" />, who runs Pantry. By using Pantry, you agree to them.</p>
    }>
      <LegalSection title="Your account">
        <p>You must be at least 18 to use Pantry. Give a working email address, keep your password private, and tell us if you think someone else has used your account.</p>
      </LegalSection>

      <LegalSection title="Your content">
        <p>What you save in Pantry stays yours. You let us store and process it only as needed to run Pantry for you.</p>
        <p>Import only recipes, photos and links that you’re allowed to use, and keep to the rules of the sites they come from.</p>
      </LegalSection>

      <LegalSection title="Sharing with friends">
        <p>When you show a recipe to friends, you let them see it and save their own copy to cook from and change. Those copies stay with them if you stop sharing.</p>
        <p>Share only what you have the right to share. Don’t share anything unlawful, hateful, threatening, sexual or misleading, and don’t use invites for spam or to bother people. We don’t allow abusive content or behaviour.</p>
        <p>You can report a recipe or a person in Pantry, and block anyone you’re friends with. We review reports, and may remove content or close the accounts of people who break these rules. If something of yours was shared without permission, email <SupportEmail />.</p>
      </LegalSection>

      <LegalSection title="Imports and food safety">
        <p>Imports use AI and can be wrong. Amounts, ingredients or steps may be missing or misread, so check every recipe before you cook it.</p>
        <p><strong>Don’t rely on Pantry for allergies, medical diets or deciding whether food is safe to eat.</strong> Check labels, dates and the original recipe yourself.</p>
      </LegalSection>

      <LegalSection title="Pantry Plus">
        <p>Some features, including imports, may need a paid subscription called Pantry Plus. When you subscribe in the iPhone app:</p>
        <ul>
          <li>The app shows the price and length before you buy, and Apple charges your Apple Account when you confirm.</li>
          <li>The subscription renews automatically unless you cancel at least 24 hours before the current period ends.</li>
          <li>You can manage or cancel it in your Apple Account settings. You keep access until the period you paid for ends.</li>
          <li>Apple handles refunds. You can ask for one at <LegalLink href="https://reportaproblem.apple.com">reportaproblem.apple.com</LegalLink>.</li>
          <li>Deleting your Pantry account or the app doesn’t cancel the subscription.</li>
        </ul>
        <p>We may give some people, such as early testers, free access until a set date. Free access doesn’t turn into a paid subscription by itself.</p>
      </LegalSection>

      <LegalSection title="Fair use">
        <p>Don’t break the law with Pantry, try to get into other people’s accounts, disrupt the service, get around its limits, or copy its data with automated tools. Imports have a daily limit.</p>
      </LegalSection>

      <LegalSection title="Ending your use">
        <p>You can delete your account at any time. We may suspend or close an account that seriously or repeatedly breaks these terms. If we stop offering Pantry, we’ll give reasonable notice where we can.</p>
      </LegalSection>

      <LegalSection title="What we promise">
        <p>We work to keep Pantry useful and available, but we provide it “as is” and can’t promise it will always be available or free of mistakes. Keep your own copy of anything you can’t afford to lose.</p>
        <p>As far as the law allows, we aren’t responsible for indirect losses, or for losses from relying on an imported recipe, a date or an amount without checking it. Nothing here limits rights or responsibilities that the law doesn’t allow us to limit.</p>
      </LegalSection>

      <LegalSection title="The iPhone app">
        <p>Apple’s <LegalLink href="https://www.apple.com/legal/internet-services/itunes/dev/stdeula/">standard licence agreement</LegalLink> also covers your use of the iPhone app. We, not Apple, are responsible for Pantry and its support.</p>
      </LegalSection>

      <LegalSection title="Law and changes">
        <p>The law of <Detail name="governingLaw" /> applies to these terms. You keep any consumer rights you have where you live.</p>
        <p>If we change these terms, we’ll update this page and its date, and tell you about important changes before they apply.</p>
      </LegalSection>

      <LegalSection title="Contact">
        <p>Questions? Email <SupportEmail />.</p>
      </LegalSection>
    </LegalPage>
  );
}
