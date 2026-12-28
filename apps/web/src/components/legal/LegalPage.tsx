import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { canShowLegalPages, legalDetails, legalLinks } from "@/lib/legal";

const linkClasses =
  "font-bold text-[#35644f] underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]";

/** A reading page for the privacy policy, terms and support. */
export default function LegalPage({ title, intro, dated = false, children }: {
  title: string;
  intro: ReactNode;
  dated?: boolean;
  children: ReactNode;
}) {
  if (!canShowLegalPages()) {
    notFound();
  }

  return (
    <main className="flex-1 bg-[#fbfaf6] text-[#1c2c24]">
      <div className="mx-auto w-full max-w-3xl px-5 py-12 sm:px-8 sm:py-16">
        <h1 className="pantry-page-title">{title}</h1>
        {dated ? <p className="mt-4 text-sm text-[#5d6b61]">Effective <Detail name="effectiveDate" /></p> : null}
        <div className="mt-6 text-lg leading-8">{intro}</div>
        <div className="mt-10 space-y-10">{children}</div>
        <nav aria-label="Privacy, terms and support" className="mt-14 border-t border-[#e5e1d8] pt-6">
          <ul className="flex flex-wrap gap-6">
            {legalLinks.map((link) => <li key={link.href}><Link className={linkClasses} href={link.href}>{link.label}</Link></li>)}
          </ul>
        </nav>
      </div>
    </main>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h2 className="[font-family:Georgia,serif] text-2xl font-bold tracking-[-0.02em]">{title}</h2>
      <div className="mt-3 space-y-4 leading-7 [&_li]:mt-2 [&_ul]:list-disc [&_ul]:pl-5">{children}</div>
    </section>
  );
}

export function LegalLink({ href, children }: { href: string; children: ReactNode }) {
  return <a className={linkClasses} href={href}>{children}</a>;
}

/** One of the owner's details, or a yellow gap in development while it is missing. */
export function Detail({ name }: { name: "operatorName" | "governingLaw" | "effectiveDate" }) {
  return legalDetails[name] ?? <mark>[{name}]</mark>;
}

export function SupportEmail() {
  const { supportEmail } = legalDetails;
  return supportEmail
    ? <LegalLink href={`mailto:${supportEmail}`}>{supportEmail}</LegalLink>
    : <mark>[supportEmail]</mark>;
}
