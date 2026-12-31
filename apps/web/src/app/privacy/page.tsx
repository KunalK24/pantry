import type { Metadata } from "next";

import LegalPage, { Detail, LegalLink, LegalSection, SupportEmail } from "@/components/legal/LegalPage";

export const metadata: Metadata = {
  title: "Privacy policy | Pantry",
  description: "What Pantry collects, who it is shared with, and how to delete it.",
};

export default function PrivacyPage() {
  return (
    <LegalPage dated title="Privacy policy" intro={
      <p>Pantry keeps your recipes, food, meal plans and grocery lists so you can cook from them. We don’t sell your data, show ads or track you across other apps and websites.</p>
    }>
      <LegalSection title="Who we are">
        <p>Pantry is run by <Detail name="operatorName" />. For anything about your data, email <SupportEmail />.</p>
      </LegalSection>

      <LegalSection title="What we collect">
        <ul>
          <li><strong>Your account:</strong> your name, your email address and a scrambled (hashed) form of your password. We can’t read the password itself.</li>
          <li><strong>Your profile photo:</strong> only if you add one. We keep a small copy without hidden details such as where it was taken. You can change or remove it in Account.</li>
          <li><strong>What you save:</strong> recipes and their photos, pantry items, staples you always have, meal plans, grocery lists and the meals you mark as cooked.</li>
          <li><strong>What you import:</strong> the text, link or photo you choose to import. We don’t keep your original text or photo after reading it, unless you save the photo as a recipe’s picture. From a receipt, we keep only the items you save. We keep a recipe link with the recipe, so its source can be credited. For links, we may keep the imported result for a short time so that its picture can be saved.</li>
          <li><strong>Friends:</strong> if you use it, who your friends are, which recipes you share, the invites you send, anyone you block and any reports you make.</li>
          <li><strong>Access requests:</strong> if you ask to test Pantry, your name, email address and what you tell us.</li>
          <li><strong>Subscriptions:</strong> if you subscribe, whether your subscription is active and when it ends. Apple takes the payment, so we never see your card.</li>
          <li><strong>Technical records:</strong> error reports, how long imports take, and counts that limit repeated sign-in attempts and imports. The sign-in counts use hashed forms of your email and internet address. Our hosting provider also records ordinary request details, such as internet addresses.</li>
        </ul>
        <p>The iPhone app uses your camera or photos only when you take or choose a picture.</p>
      </LegalSection>

      <LegalSection title="How we use it">
        <p>We use this information to run Pantry, keep accounts secure, fix problems, answer you, and send emails you need, such as a password reset. We don’t use it for advertising.</p>
      </LegalSection>

      <LegalSection title="Sharing with friends">
        <p>Nothing is shared until you invite someone or accept an invite, and then only what you choose:</p>
        <ul>
          <li><strong>Friends see</strong> your name, your photo and the recipes you show them, including their pictures. They can save their own copy.</li>
          <li><strong>Friends don’t see</strong> your email address, pantry, meal plans, grocery lists, favorites or other recipes.</li>
          <li><strong>Invite links</strong> show your name and photo to anyone who opens them. Each adds one person and expires after 7 days.</li>
        </ul>
        <p>You can stop showing a recipe, or remove or block a friend, at any time. Copies that friends already saved stay with them, even if you delete the recipe or your account.</p>
        <p>If you report a recipe or a person, we keep the report so we can look into it, even if the recipe or an account is later deleted. It includes a copy of the recipe, the photo you could see, and the name and email address of the person reported. We delete the photo about 90 days after we finish with the report, unless we need it as evidence or the law requires us to keep it. We don’t tell them who reported it.</p>
        <p>If a report involves a serious crime, we may hide saved copies of a recipe while it is looked into. We report suspected child sexual abuse to the National Center for Missing &amp; Exploited Children.</p>
      </LegalSection>

      <LegalSection title="AI imports">
        <p>Imports use Google Gemini, an AI service run by Google, to turn what you share into a recipe or a list of food:</p>
        <ul>
          <li><strong>Recipe text and photos</strong>, <strong>photos of your food</strong> and <strong>photos of your receipts</strong> are sent to Google.</li>
          <li><strong>YouTube links</strong> are sent to Google, which reviews the public video. Pantry checks the video’s length first with YouTube API Services, under the <LegalLink href="https://www.youtube.com/t/terms">YouTube Terms of Service</LegalLink> and <LegalLink href="https://policies.google.com/privacy">Google Privacy Policy</LegalLink>.</li>
          <li><strong>Other recipe links</strong> are opened by Pantry. If we can’t read the recipe directly, the link goes to Firecrawl, a service that reads web pages, and the page’s contents go to Google.</li>
        </ul>
        <p>We don’t send your email address or account details with an import. Please avoid photos that show people or private information, and cover card numbers, names and addresses on a receipt.</p>
        <p>When you correct a line on a receipt, we remember the store, the line’s wording and what you chose, such as its name, size or where you keep it, so the next receipt is read better for you. Only you can use these, and they’re deleted with your account.</p>
        <p>Google doesn’t use these imports to improve its products. It may keep them for a limited time to detect abuse, under the <LegalLink href="https://ai.google.dev/gemini-api/terms">Gemini API terms</LegalLink>.</p>
        <p>We keep a monthly total of what your imports cost us, by kind of import, so we can set fair limits. It doesn’t include what you imported.</p>
        <p>The iPhone app asks for your permission before the first import, and you can withdraw it in Account. Everything else in Pantry works without AI imports.</p>
      </LegalSection>

      <LegalSection title="Who else handles your data">
        <p>These companies process data for us so that Pantry can work:</p>
        <ul>
          <li><strong>Vercel</strong> hosts the website and service.</li>
          <li><strong>Neon</strong> hosts the database.</li>
          <li><strong>Google</strong> and <strong>Firecrawl</strong> process imports, as described above.</li>
          <li><strong>Resend</strong> delivers our emails.</li>
          <li><strong>Apple</strong> distributes the iPhone app and handles subscriptions.</li>
        </ul>
        <p>They may process data in the United States and other countries. We may also share information when the law requires it, or to protect people or Pantry from harm.</p>
      </LegalSection>

      <LegalSection title="How long we keep it">
        <p>We keep your account and what you save until you delete it. Sign-ins last up to 30 days. Copies in backups and provider logs can remain for a limited time after deletion.</p>
      </LegalSection>

      <LegalSection title="Your choices">
        <ul>
          <li><strong>Delete your account</strong> from the Account page in the app or on the website. This permanently deletes your recipes, pantry, plans and lists.</li>
          <li><strong>See, correct or export your data</strong> by emailing us. Depending on where you live, you may also have the right to object to or limit how we use it, or to complain to your local data protection authority.</li>
          <li><strong>Turn off camera or photo access</strong> in your iPhone’s Settings.</li>
        </ul>
        <p>Deleting your Pantry account doesn’t cancel an Apple subscription. Cancel that in your Apple Account settings.</p>
      </LegalSection>

      <LegalSection title="Cookies and storage">
        <p>The website uses one cookie to keep you signed in. Your browser also stores small notes, such as an import you haven’t finished. We don’t use advertising or analytics cookies.</p>
      </LegalSection>

      <LegalSection title="Age">
        <p>Pantry is for adults aged 18 and over. If you think a child has given us information, email us and we’ll delete it.</p>
      </LegalSection>

      <LegalSection title="Changes">
        <p>If we change this policy, we’ll update this page and its date. We’ll tell you in the app or by email about important changes.</p>
      </LegalSection>
    </LegalPage>
  );
}
