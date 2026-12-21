"use client";

import { useState } from "react";

const CUSTOM = "__custom__";

type ChoiceWithCustomFieldProps = {
  className: string;
  customPlaceholder: string;
  id: string;
  maxLength: number;
  name: string;
  noneLabel: string;
  onChange: (value: string) => void;
  options: readonly string[];
  value: string;
};

/**
 * A dropdown of common choices that ends with "Custom…". Choosing it swaps in a text box,
 * and a value that is not in the list opens as custom text.
 */
export default function ChoiceWithCustomField({
  className,
  customPlaceholder,
  id,
  maxLength,
  name,
  noneLabel,
  onChange,
  options,
  value,
}: ChoiceWithCustomFieldProps) {
  const known = options.find((option) => option.toLowerCase() === value.trim().toLowerCase());
  const [typing, setTyping] = useState(value.trim() !== "" && known === undefined);

  if (typing) {
    return (
      <div className="flex gap-2">
        <input
          autoFocus={value === ""}
          className={className}
          id={id}
          maxLength={maxLength}
          name={name}
          onChange={(event) => onChange(event.target.value)}
          placeholder={customPlaceholder}
          type="text"
          value={value}
        />
        <button
          className="shrink-0 rounded-lg px-3 text-sm font-semibold text-[#35644f] hover:bg-[#eef3ee] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
          onClick={() => {
            setTyping(false);
            onChange("");
          }}
          type="button"
        >
          Show list
        </button>
      </div>
    );
  }

  return (
    <select
      className={className}
      id={id}
      name={name}
      onChange={(event) => {
        if (event.target.value === CUSTOM) {
          setTyping(true);
          onChange("");
        } else {
          onChange(event.target.value);
        }
      }}
      value={known ?? ""}
    >
      <option value="">{noneLabel}</option>
      {options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
      <option value={CUSTOM}>Custom…</option>
    </select>
  );
}
