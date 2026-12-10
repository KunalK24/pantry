const tones = [
  "from-[#f3e1d6] to-[#d6e7db] text-[#9b5f4c]",
  "from-[#e6efe5] to-[#f7eadc] text-[#35644f]",
  "from-[#efe8d8] to-[#dde8ef] text-[#6c7558]",
  "from-[#f5e6df] to-[#e4eadf] text-[#b66f54]",
];

export default function RecipeThumbnail({ id, name, imageUrl, className = "" }: { id: string; name: string; imageUrl?: string | null; className?: string }) {
  const tone = tones[[...id].reduce((sum, character) => sum + character.charCodeAt(0), 0) % tones.length];
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]?.toUpperCase()).join("");
  return imageUrl ? (
    // Recipe covers are served by the application's authenticated image route.
    // eslint-disable-next-line @next/next/no-img-element
    <img alt="" className={`shrink-0 rounded-xl object-cover shadow-inner ${className}`} src={imageUrl} />
  ) : (
    <div aria-hidden="true" className={`flex shrink-0 items-center justify-center rounded-xl bg-gradient-to-br shadow-inner ${tone} ${className}`}>
      <span className="[font-family:Georgia,serif] text-3xl font-bold">{initials || "R"}</span>
    </div>
  );
}
