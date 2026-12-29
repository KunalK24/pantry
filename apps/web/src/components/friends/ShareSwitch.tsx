/** An on/off switch for whether friends can see a recipe. */
export default function ShareSwitch({ checked, label, disabled = false, onChange }: { checked: boolean; label: string; disabled?: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button aria-checked={checked} aria-label={label} className={`relative h-8 w-14 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f] disabled:opacity-60 ${checked ? "bg-[#1d4435]" : "bg-[#cfc9ba]"}`} disabled={disabled} onClick={() => onChange(!checked)} role="switch" type="button">
      <span aria-hidden="true" className={`absolute left-1 top-1 size-6 rounded-full bg-white transition-transform ${checked ? "translate-x-6" : ""}`} />
    </button>
  );
}
