export const accountInputClasses =
  "mt-1 w-full rounded-xl border border-[#d8d3c8] bg-white px-3 py-2.5 text-sm text-[#24342b] outline-none transition-colors focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:cursor-not-allowed disabled:bg-[#f4f1e8]";

export default function PasswordField({ id, label, value, onChange, isNew = false, hint }: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  isNew?: boolean;
  hint?: string;
}) {
  return (
    <div>
      <label className="text-sm font-bold text-[#334238]" htmlFor={id}>{label}</label>
      <input
        aria-describedby={hint ? `${id}-hint` : undefined}
        autoComplete={isNew ? "new-password" : "current-password"}
        className={accountInputClasses}
        id={id}
        maxLength={200}
        minLength={isNew ? 8 : undefined}
        onChange={(event) => onChange(event.target.value)}
        required
        type="password"
        value={value}
      />
      {hint ? <p className="mt-2 text-xs text-[#6f7a71]" id={`${id}-hint`}>{hint}</p> : null}
    </div>
  );
}
