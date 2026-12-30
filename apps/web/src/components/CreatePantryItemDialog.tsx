"use client";

import { useEffect, useRef, useState } from "react";

import DialogHeader from "@/components/DialogHeader";
import PantryItemForm from "@/components/PantryItemForm";

type CreatePantryItemDialogProps = {
  onPantryItemCreated: () => void;
  triggerClassName?: string;
  triggerLabel?: string;
};

export default function CreatePantryItemDialog({
  onPantryItemCreated,
  triggerClassName,
  triggerLabel = "+ Add ingredient",
}: CreatePantryItemDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const generationRef = useRef(0);
  const submittingRef = useRef(false);
  const keepEditingRef = useRef<HTMLButtonElement>(null);
  const confirmationReturnFocusRef = useRef<HTMLElement | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [openGeneration, setOpenGeneration] = useState(0);
  const [isDirty, setIsDirty] = useState(false);
  const [isConfirmingDiscard, setIsConfirmingDiscard] = useState(false);

  useEffect(() => {
    if (isConfirmingDiscard) {
      keepEditingRef.current?.focus();
    }
  }, [isConfirmingDiscard]);

  function openDialog() {
    const generation = generationRef.current + 1;
    generationRef.current = generation;
    submittingRef.current = false;
    setIsSubmitting(false);
    setOpenGeneration(generation);
    setIsDirty(false);
    setIsConfirmingDiscard(false);
    setIsOpen(true);
    dialogRef.current?.showModal();
    requestAnimationFrame(() => {
      dialogRef.current
        ?.querySelector<HTMLInputElement>("#pantry-item-name")
        ?.focus();
    });
  }

  function closeDialog(force = false) {
    if (submittingRef.current) {
      return;
    }
    if (isDirty && !force) {
      if (!isConfirmingDiscard) {
        confirmationReturnFocusRef.current = document.activeElement instanceof HTMLElement
          ? document.activeElement
          : null;
      }
      setIsConfirmingDiscard(true);
      return;
    }
    dialogRef.current?.close();
  }

  function keepEditing() {
    setIsConfirmingDiscard(false);
    requestAnimationFrame(() => confirmationReturnFocusRef.current?.focus());
  }

  function handleClose() {
    generationRef.current += 1;
    submittingRef.current = false;
    setIsSubmitting(false);
    setIsOpen(false);
    triggerRef.current?.focus();
  }

  function handleSubmittingChange(generation: number, submitting: boolean) {
    if (generation !== generationRef.current) {
      return;
    }

    submittingRef.current = submitting;
    setIsSubmitting(submitting);
  }

  function handleCreated(generation: number, addAnother: boolean) {
    if (generation !== generationRef.current || !dialogRef.current?.open) {
      return;
    }

    onPantryItemCreated();
    if (addAnother) {
      setIsDirty(false);
    } else {
      closeDialog(true);
    }
  }

  return (
    <>
      <button
        className={
          triggerClassName ??
          "pantry-button-primary"
        }
        onClick={openDialog}
        ref={triggerRef}
        type="button"
      >
        {triggerLabel}
      </button>

      <dialog
        aria-labelledby="create-pantry-item-dialog-title"
        className="pantry-dialog"
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
        onChangeCapture={() => setIsDirty(true)}
        onInputCapture={() => setIsDirty(true)}
        onClickCapture={(event) => {
          if (event.target instanceof Element && event.target.closest("[data-form-edit]")) {
            setIsDirty(true);
          }
        }}
        onClose={handleClose}
        ref={dialogRef}
      >
        {isOpen ? (
          <>
            <DialogHeader closeLabel="Close add ingredient dialog" isCloseDisabled={isSubmitting} onClose={() => closeDialog()} title="Add ingredient" titleId="create-pantry-item-dialog-title" tone="pantry" />
            <div className="p-5 sm:p-7">
            <PantryItemForm
              hideIntro
              key={openGeneration}
              onCancel={() => closeDialog()}
              onSubmittingChange={(submitting) =>
                handleSubmittingChange(openGeneration, submitting)
              }
              onSuccess={(addAnother) => handleCreated(openGeneration, addAnother)}
            />
            {isConfirmingDiscard ? (
              <div aria-live="polite" className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4" role="group">
                <p className="text-sm font-semibold text-[#24342b]">Discard your ingredient changes?</p>
                <div className="mt-3 flex gap-3">
                  <button className="pantry-button-secondary" onClick={keepEditing} ref={keepEditingRef} type="button">Keep editing</button>
                  <button className="pantry-button-destructive" onClick={() => closeDialog(true)} type="button">Discard changes</button>
                </div>
              </div>
            ) : null}
            </div>
          </>
        ) : null}
      </dialog>
    </>
  );
}
