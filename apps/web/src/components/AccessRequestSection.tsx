import AccessRequestButton from "@/components/AccessRequestButton";

export default function AccessRequestSection() {
  return (
    <section className="mt-5 w-full rounded-2xl border border-[#ded9cf] bg-white p-5 text-center shadow-[0_12px_30px_rgba(42,48,38,0.05)] sm:p-6">
      <h2 className="[font-family:Georgia,serif] text-xl font-bold text-[#24342b]">
        Interested in testing Pantry?
      </h2>
      <p className="mt-2 text-sm leading-6 text-[#6f7a71]">
        We&apos;re inviting a small group of early testers. Tell us how you&apos;d use it.
      </p>
      <AccessRequestButton className="mt-4 min-h-11 rounded-xl border border-[#35644f] px-5 text-sm font-bold text-[#35644f] transition-colors hover:bg-[#edf3ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]" />
    </section>
  );
}
