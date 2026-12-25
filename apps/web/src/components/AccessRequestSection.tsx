import AccessRequestButton from "@/components/AccessRequestButton";

export default function AccessRequestSection() {
  return (
    <section className="mt-4 w-full rounded-[1.75rem] bg-[#ebd5a3] p-5 text-center sm:p-6">
      <h2 className="[font-family:Georgia,serif] text-xl font-bold text-[#1c2c24]">
        Interested in testing Pantry?
      </h2>
      <p className="mt-2 text-sm leading-6 text-[#4b4327]">
        We&apos;re inviting a small group of early testers. Tell us how you&apos;d use it.
      </p>
      <AccessRequestButton className="pantry-button-primary mt-4" />
    </section>
  );
}
