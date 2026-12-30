"use client";

import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";

import { MAX_RECIPE_SOURCE_BYTES } from "@/lib/recipe-import-image";

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp"];

/** A local address for showing a file that has not been uploaded. */
export function useFilePreview(file: File | null) {
  const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);

  useEffect(() => {
    if (!file) {
      return;
    }
    const url = URL.createObjectURL(file);
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setPreview({ file, url });
      }
    });
    return () => {
      active = false;
      URL.revokeObjectURL(url);
    };
  }, [file]);

  return file && preview?.file === file ? preview.url : null;
}

type PhotoPickerProps = {
  id: string;
  /** Names the file field for screen readers. */
  label: string;
  /** The chosen or saved photo, or null to show the empty area. */
  imageUrl: string | null;
  imageAlt: string;
  emptyTitle: string;
  emptyHint?: string;
  onSelect: (file: File) => void;
  /** More buttons beside "Change photo", such as one to remove it. */
  actions?: ReactNode;
  disabled?: boolean;
  required?: boolean;
  describedBy?: string;
  /** Shows the whole photo, for one that has to be read, instead of filling the frame. */
  showWholePhoto?: boolean;
  ref?: Ref<HTMLInputElement>;
};

/** Choose a photo or drop one in. A chosen photo fills the frame. */
export default function PhotoPicker({ id, label, imageUrl, imageAlt, emptyTitle, emptyHint = "Or drop one here. JPEG, PNG, or WebP, up to 20 MiB.", onSelect, actions, disabled = false, required = false, describedBy, showWholePhoto = false, ref }: PhotoPickerProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [isDraggedOver, setIsDraggedOver] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    // Closing the file window without a choice sends a "cancel" that a surrounding dialog would take as its own.
    const keepCancel = (event: Event) => event.stopPropagation();
    root?.addEventListener("cancel", keepCancel);
    return () => root?.removeEventListener("cancel", keepCancel);
  }, []);

  function choose(file: File | undefined) {
    if (!file) {
      return;
    }
    if (!PHOTO_TYPES.includes(file.type) || file.size === 0 || file.size > MAX_RECIPE_SOURCE_BYTES) {
      setError("Choose a JPEG, PNG, or WebP photo up to 20 MiB.");
      return;
    }
    setError(null);
    onSelect(file);
  }

  // The field stays in the page for keyboards and screen readers. Its label is the visible button.
  const button = (text: string) => (
    <label className="pantry-button-secondary cursor-pointer group-has-[input:disabled]:cursor-not-allowed group-has-[input:disabled]:opacity-60 group-has-[input:focus-visible]:outline-2 group-has-[input:focus-visible]:outline-offset-2 group-has-[input:focus-visible]:outline-[#35644f]" htmlFor={id}>
      {text}
    </label>
  );

  return (
    <div
      className="group relative"
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setIsDraggedOver(false);
        }
      }}
      onDragOver={(event) => {
        event.preventDefault();
        setIsDraggedOver(true);
      }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDraggedOver(false);
        if (!event.currentTarget.querySelector("input:disabled")) {
          choose(event.dataTransfer.files[0]);
        }
      }}
      ref={rootRef}
    >
      <input
        accept="image/jpeg,image/png,image/webp"
        aria-describedby={[describedBy, error ? `${id}-error` : null].filter(Boolean).join(" ") || undefined}
        aria-label={label}
        className="sr-only bottom-0 left-1/2"
        disabled={disabled}
        id={id}
        onChange={(event) => {
          const file = event.target.files?.[0];
          // Cleared so that choosing the same photo again still counts as a change.
          event.target.value = "";
          choose(file);
        }}
        ref={ref}
        required={required && !imageUrl}
        type="file"
      />
      {imageUrl ? (
        <>
          <img alt={imageAlt} className={`w-full rounded-[1.25rem] ${showWholePhoto ? "max-h-80 bg-[#f4ead0] object-contain" : "aspect-[16/9] object-cover"} ${isDraggedOver ? "outline-3 outline-offset-2 outline-[#35644f]" : ""}`} src={imageUrl} />
          <div className="mt-3 flex flex-wrap gap-3">
            {button("Change photo")}
            {actions}
          </div>
        </>
      ) : (
        <div className={`rounded-[1.25rem] border-[1.5px] border-dashed px-5 py-8 text-center transition-colors ${isDraggedOver ? "border-[#35644f] bg-[#e8f1e9]" : "border-[#d3c8ab] bg-[#faf6ea]"}`}>
          <p className="[font-family:Georgia,serif] text-lg font-bold tracking-[-0.01em] text-[#1c2c24]">{emptyTitle}</p>
          <p className="mb-4 mt-1 text-sm leading-6 text-[#6f7a71]">{emptyHint}</p>
          <div className="flex flex-wrap justify-center gap-3">
            {button("Choose a photo")}
            {actions}
          </div>
        </div>
      )}
      {error ? <p className="mt-3 text-sm font-semibold text-red-800" id={`${id}-error`} role="alert">{error}</p> : null}
    </div>
  );
}
