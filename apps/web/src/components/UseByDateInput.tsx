import { useId } from "react";

type UseByDateInputProps = {
  className?: string;
  disabled?: boolean;
  id: string;
  /** Says the date is a guess, so people check it against the label. */
  isEstimate: boolean;
  name?: string;
  onChange: (value: string) => void;
  value: string;
};

/** A date field that points out when Pantry filled the date in. */
export default function UseByDateInput({ className, disabled, id, isEstimate, name, onChange, value }: UseByDateInputProps) {
  const noteId = useId();
  const showNote = isEstimate && value !== "";
  return (
    <>
      <input
        aria-describedby={showNote ? noteId : undefined}
        className={className}
        disabled={disabled}
        id={id}
        name={name}
        onChange={(event) => onChange(event.target.value)}
        type="date"
        value={value}
      />
      {showNote ? <p className="mt-1.5 text-xs leading-5 text-[#6f7a71]" id={noteId}>Estimated. Use the date on the label if there is one.</p> : null}
    </>
  );
}
