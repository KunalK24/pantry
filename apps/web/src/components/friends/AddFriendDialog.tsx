"use client";

import { readInviteToken } from "@pantry/shared/friends";
import { toQrCode } from "@pantry/shared/qr";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { toQR } from "toqr";

import { useInviteCode } from "@/hooks/useInviteCode";

import FriendDialog, { DialogError } from "./FriendDialog";

const SHARE_TEXT = "Let’s share recipes on Pantry. This link adds you as a friend:";
const QUIET_SQUARES = 4;

function QrImage({ text }: { text: string }) {
  const { size, runs } = useMemo(() => toQrCode(toQR(text)), [text]);
  const side = size + QUIET_SQUARES * 2;
  return (
    <svg aria-label="QR code with your invite link" className="aspect-square w-full" role="img" shapeRendering="crispEdges" viewBox={`${-QUIET_SQUARES} ${-QUIET_SQUARES} ${side} ${side}`}>
      <path d={runs.map(({ x, y, length }) => `M${x} ${y}h${length}v1h-${length}z`).join("")} fill="#1c2c24" />
    </svg>
  );
}

function MyCode() {
  const { url, wasUsed, error, markSent } = useInviteCode();
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const copied = url !== null && copiedUrl === url;

  async function copy() {
    if (!url) {
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      markSent();
      setCopiedUrl(url);
      setCopyFailed(false);
    } catch {
      setCopyFailed(true);
    }
  }

  async function share() {
    if (url) {
      // Closing the share sheet also rejects, and needs no message.
      await navigator.share({ text: SHARE_TEXT, url }).then(markSent, () => undefined);
    }
  }

  const canShare = typeof navigator !== "undefined" && "share" in navigator;
  return <>
    {wasUsed ? <p className="rounded-xl bg-[#edf3ed] px-4 py-3 text-sm font-semibold text-[#1d4435]" role="status">You have a new friend. This is a fresh code for the next person.</p> : null}
    {error ? null : (
      <div className="rounded-[1.5rem] bg-[#1d4435] px-5 py-6 text-center text-[#fff4df]">
        <div className="mx-auto flex aspect-square w-52 items-center justify-center overflow-hidden rounded-2xl bg-white">
          {url ? <QrImage text={url} /> : <p className="text-sm font-semibold text-[#69736b]" role="status">Making your code...</p>}
        </div>
        <p className="mt-4 text-balance [font-family:Georgia,serif] text-xl font-bold">Have your friend scan this</p>
      </div>
    )}
    {url ? <>
      <p className="text-sm leading-6 text-[#4e5c52]">Or send them the link. It adds one person and expires in 7 days. You’ll each see only the recipes the other chooses to share.</p>
      <input aria-label="Invite link" className="h-12 w-full rounded-xl border border-[#d8d3c8] bg-[#f4f1e8] px-3 text-sm text-[#24342b]" onCopy={markSent} onFocus={(event) => event.target.select()} readOnly value={url} />
      <div className="flex flex-wrap gap-3">
        {canShare ? <button className="pantry-button-primary" onClick={() => void share()} type="button">Send link</button> : null}
        <button className={canShare ? "pantry-button-secondary" : "pantry-button-primary"} onClick={() => void copy()} type="button">{copied ? "Copied" : "Copy link"}</button>
      </div>
      <p className="sr-only" role="status">{copied ? "Link copied" : ""}</p>
      <p className="text-sm leading-6 text-[#5d6b61]">If they don’t have a Pantry account yet, the link shows them how to ask for one.</p>
    </> : null}
    <DialogError>{error?.message ?? (copyFailed ? "Your browser didn’t allow copying. Select the link and copy it instead." : null)}</DialogError>
    {error?.needsName ? <Link className="pantry-button-primary" href="/account">Open Account</Link> : null}
  </>;
}

function PasteLink() {
  const router = useRouter();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  function open(event: FormEvent) {
    event.preventDefault();
    const token = readInviteToken(text);
    if (token) {
      router.push(`/friends/invite#${token}`);
    } else {
      setError(text.trim() ? "That isn’t a full Pantry invite link. Copy the whole link and try again." : "Paste the link your friend sent you.");
    }
  }

  return (
    <form className="space-y-4" noValidate onSubmit={open}>
      <label className="block text-sm font-bold" htmlFor="invite-link">Your friend’s invite link</label>
      <input aria-describedby="invite-link-help" aria-invalid={error !== null} autoComplete="off" className="h-12 w-full rounded-xl border border-[#cfc9ba] bg-white px-3 text-base outline-none focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/20" id="invite-link" onChange={(event) => { setText(event.target.value); setError(null); }} placeholder="Paste it here" type="text" value={text} />
      <p className="text-sm leading-6 text-[#5d6b61]" id="invite-link-help">You’ll see who it’s from before you add them. To scan a code instead, use your phone.</p>
      <DialogError>{error}</DialogError>
      <button className="pantry-button-primary" type="submit">Continue</button>
    </form>
  );
}

export default function AddFriendDialog({ onClose }: { onClose: () => void }) {
  const [isPasting, setIsPasting] = useState(false);
  return (
    <FriendDialog onClose={onClose} title="Add a friend">
      <div aria-label="How to add them" className="flex rounded-full bg-[#f0ede3] p-1" role="group">
        {[{ label: "My code", value: false }, { label: "Paste a link", value: true }].map(({ label, value }) => (
          <button aria-pressed={isPasting === value} className={`min-h-10 flex-1 rounded-full px-4 text-sm font-bold focus-visible:outline-2 focus-visible:outline-[#35644f] ${isPasting === value ? "bg-white text-[#1c2c24] shadow-sm" : "text-[#5d6b61]"}`} key={label} onClick={() => setIsPasting(value)} type="button">{label}</button>
        ))}
      </div>
      {isPasting ? <PasteLink /> : <MyCode />}
    </FriendDialog>
  );
}
