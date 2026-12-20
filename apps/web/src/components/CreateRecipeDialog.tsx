"use client";

import { useEffect, useRef, useState } from "react";

import RecipeForm from "@/components/RecipeForm";

type CreateRecipeDialogProps = {
  onRecipeCreated: () => void;
  triggerClassName?: string;
  triggerLabel?: string;
};

export default function CreateRecipeDialog({
  onRecipeCreated,
  triggerClassName,
  triggerLabel = "Create recipe",
}: CreateRecipeDialogProps) {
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
        ?.querySelector<HTMLInputElement>("#recipe-name")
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

  function handleCreated(generation: number) {
    if (generation !== generationRef.current || !dialogRef.current?.open) {
      return;
    }

    closeDialog(true);
    onRecipeCreated();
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
        aria-labelledby="create-recipe-dialog-title"
        className="pantry-dialog pantry-dialog-wide"
        onChangeCapture={() => setIsDirty(true)}
        onInputCapture={() => setIsDirty(true)}
        onClickCapture={(event) => {
          if (event.target instanceof Element && event.target.closest("button")?.textContent?.match(/^(Add ingredient|Remove)$/)) {
            setIsDirty(true);
          }
        }}
        onClose={handleClose}
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
        ref={dialogRef}
      >
        {isOpen ? (
          <div className="p-5 sm:p-7">
            <div className="mb-6 flex items-center justify-between gap-4 border-b border-[#e5e1d8] pb-4">
              <h2
                className="[font-family:Georgia,serif] text-2xl font-bold text-[#24342b]"
                id="create-recipe-dialog-title"
              >
                Create recipe
              </h2>
              <button
                aria-label="Close create recipe dialog"
                className="pantry-dialog-close"
                disabled={isSubmitting}
                onClick={() => closeDialog()}
                type="button"
              >
                Close
              </button>
            </div>

            <RecipeForm
              key={openGeneration}
              onSubmittingChange={(submitting) =>
                handleSubmittingChange(openGeneration, submitting)
              }
              onSuccess={() => handleCreated(openGeneration)}
            />

            {isConfirmingDiscard ? (
              <div aria-live="polite" className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4" role="group">
                <p className="text-sm font-semibold text-[#24342b]">Discard your recipe changes?</p>
                <div className="mt-3 flex gap-3">
                  <button className="pantry-button-secondary" onClick={keepEditing} ref={keepEditingRef} type="button">Keep editing</button>
                  <button className="pantry-button-destructive" onClick={() => closeDialog(true)} type="button">Discard changes</button>
                </div>
              </div>
            ) : null}

            <div className="mt-6 border-t border-[#e5e1d8] pt-4">
              <button
                className="pantry-button-secondary"
                disabled={isSubmitting}
                onClick={() => closeDialog()}
                type="button"
              >
                Cancel
              </button>
            </div>
          </div>
        ) : null}
      </dialog>
    </>
  );
}
