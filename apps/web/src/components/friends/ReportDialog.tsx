"use client";

import { MAX_REPORT_DETAILS, reportReasons, type ReportReason } from "@pantry/shared/friends";
import { useState, type SubmitEvent } from "react";

import { changeFriends, errorMessage } from "@/lib/friends-api";

import FriendDialog, { DialogError } from "./FriendDialog";

/** Reports a shared recipe, or the friend themselves. */
export default function ReportDialog({ target, personName, onClose }: {
  target: { recipeId: string } | { friendId: string }; personName: string; onClose: () => void;
}) {
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const isRecipe = "recipeId" in target;

  async function submit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state !== "idle") {
      return;
    }
    if (!reason) {
      setError("Choose what’s wrong first.");
      return;
    }
    setState("sending");
    setError(null);
    try {
      await changeFriends("/api/friends/reports", "POST", { ...target, reason, details });
      setState("sent");
    } catch (caught) {
      setState("idle");
      setError(errorMessage(caught));
    }
  }

  return (
    <FriendDialog busy={state === "sending"} onClose={onClose} title={isRecipe ? "Report this recipe" : `Report ${personName}`}>
      {state === "sent" ? (
        <p className="rounded-xl border border-[#b6d5bd] bg-[#edf7ee] p-4 text-sm font-semibold text-[#285843]" role="status">
          Thank you. We’ll look into it. To stop seeing {personName}’s recipes, remove or block them from their page.
        </p>
      ) : (
        <form className="space-y-4" onSubmit={submit}>
          <fieldset className="space-y-2" disabled={state === "sending"}>
            <legend className="mb-3 text-sm leading-6 text-[#4e5c52]">What’s wrong? {personName} won’t be told who reported it.</legend>
            {reportReasons.map(({ value, label }) => (
              <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-[#e5e1d8] bg-white px-4 text-sm font-bold has-checked:border-[#35644f] has-checked:bg-[#edf3ed]" key={value}>
                <input checked={reason === value} className="size-4 accent-[#1d4435]" name="reason" onChange={() => { setReason(value); setError(null); }} type="radio" value={value} />
                {label}
              </label>
            ))}
          </fieldset>
          <label className="block text-sm font-bold text-[#334238]">
            Anything else we should know? (optional)
            <textarea className="mt-1 min-h-24 w-full resize-y rounded-xl border border-[#d8d3c8] bg-white px-3 py-2.5 text-sm font-normal" disabled={state === "sending"} maxLength={MAX_REPORT_DETAILS} onChange={(event) => setDetails(event.target.value)} value={details} />
          </label>
          <DialogError>{error}</DialogError>
          <button className="pantry-button-primary" disabled={state === "sending"} type="submit">{state === "sending" ? "Sending..." : "Send report"}</button>
        </form>
      )}
    </FriendDialog>
  );
}
