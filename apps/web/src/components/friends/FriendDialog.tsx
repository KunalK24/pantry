"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

import DialogHeader from "@/components/DialogHeader";

/** A small dialog that is open for as long as it is on the page. */
export default function FriendDialog({ title, onClose, busy = false, closeLabel = "Close", hasFood = false, children }: {
  title: string; onClose: () => void; busy?: boolean; closeLabel?: string; children: ReactNode;
  /** Food on the shelf, for the friendlier dialogs. */
  hasFood?: boolean;
}) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);

  return (
    <dialog aria-labelledby={id} className="pantry-dialog pantry-dialog-compact text-left" onCancel={(event) => {
      event.preventDefault();
      if (!busy) {
        onClose();
      }
    }} ref={ref}>
      <DialogHeader closeText={closeLabel} foods={hasFood ? undefined : []} isCloseDisabled={busy} onClose={onClose} title={title} titleId={id} tone="account" />
      <div className="space-y-5 p-5 sm:p-7">
        {children}
      </div>
    </dialog>
  );
}

export function DialogError({ children }: { children: string | null }) {
  return children ? <p className="text-sm font-semibold text-[#9b4f40]" role="alert">{children}</p> : null;
}
