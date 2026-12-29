"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";

/** A small dialog that is open for as long as it is on the page. */
export default function FriendDialog({ title, onClose, busy = false, closeLabel = "Close", children }: {
  title: string; onClose: () => void; busy?: boolean; closeLabel?: string; children: ReactNode;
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
      <div className="space-y-5 p-5 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <h2 className="[font-family:Georgia,serif] text-2xl font-bold tracking-[-0.02em] [overflow-wrap:anywhere]" id={id}>{title}</h2>
          <button className="pantry-dialog-close shrink-0" disabled={busy} onClick={onClose} type="button">{closeLabel}</button>
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function DialogError({ children }: { children: string | null }) {
  return children ? <p className="text-sm font-semibold text-[#9b4f40]" role="alert">{children}</p> : null;
}
