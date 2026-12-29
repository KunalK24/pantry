"use client";

import { clientFetch } from "@/lib/client-cache";

import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type SubmitEvent,
} from "react";
import { z } from "zod";

import RecipeForm, { type RecipeFormDraft, type RecipeFormValues, type RecipeImageCandidate } from "@/components/RecipeForm";
import { MAX_RECIPE_SOURCE_BYTES, prepareRecipeImage } from "@/lib/recipe-import-image";
import { recipeInputSchema, videoRecipeDraftSchema } from "@/schemas/recipe";
import { aiJobIdSchema } from "@/schemas/ai-job";

type ImportRecipeDialogProps = {
  onRecipeCreated: () => void;
  autoOpen?: boolean;
  onAutoOpened?: () => void;
  triggerClassName?: string;
  triggerLabel?: string;
};

type DialogStep = "paste" | "review";
type ImportMode = "text" | "image" | "url";

const supportedImageTypes = ["image/jpeg", "image/png", "image/webp"] as const;
const importModeOptions = [
  { value: "text", label: "Text" },
  { value: "image", label: "Image" },
  { value: "url", label: "URL" },
] as const;
const importTimeoutMs = 100_000;
const draftStoragePrefix = "pantry.recipe-import.draft.";

export type SavedImport = {
  step: DialogStep;
  importMode: ImportMode;
  sourceText: string;
  sourceUrl: string;
  hadSourceImage: boolean;
  draft: RecipeFormValues | null;
  formDraft: RecipeFormDraft | null;
  draftJobId: string | null;
  draftKey: string;
  missingFields: string[];
  imageCandidate: RecipeImageCandidate | null;
};

// Files survive client-side navigation, while the JSON copy also survives a reload.
const volatileDrafts = new Map<string, SavedImport & { sourceImage: File | null }>();
export function clearRecipeImportDraftMemory() { volatileDrafts.clear(); }

export function restorableDraft(saved: SavedImport & { sourceImage?: File | null }): SavedImport {
  return {
    step: saved.step,
    importMode: saved.importMode,
    sourceText: saved.sourceText,
    sourceUrl: saved.sourceUrl,
    hadSourceImage: saved.hadSourceImage,
    draft: saved.draft,
    draftJobId: saved.draftJobId,
    draftKey: saved.draftKey,
    missingFields: saved.missingFields,
    formDraft: saved.formDraft ? {
      ...saved.formDraft,
      imageFile: null,
      imageChoice: saved.formDraft.imageChoice === "upload" ||
        (saved.formDraft.imageChoice === "suggested" && saved.imageCandidate?.kind === "source_upload")
        ? "omit" : saved.formDraft.imageChoice,
    } : null,
    imageCandidate: saved.imageCandidate?.kind === "source_upload" ? null : saved.imageCandidate,
  };
}

function isSupportedImageType(
  type: string,
): type is (typeof supportedImageTypes)[number] {
  return supportedImageTypes.includes(
    type as (typeof supportedImageTypes)[number],
  );
}

function responseErrorMessage(payload: unknown) {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof payload.error === "string"
  ) {
    return payload.error;
  }

  return "Unable to import the recipe. Please try again.";
}

const completeImportResponseSchema = z.object({
  status: z.undefined().optional(),
  draft: recipeInputSchema,
  imageCandidate: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("source_url"), url: z.url() }),
    z.object({ kind: z.literal("source_upload") }),
  ]).nullable(),
  importJobId: aiJobIdSchema.nullable(),
});
const importResponseSchema = z.union([
  completeImportResponseSchema,
  z.object({
    status: z.literal("needs_input"),
    draft: videoRecipeDraftSchema,
    missingFields: z.array(z.string()),
    imageCandidate: z.null(),
    importJobId: z.null(),
  }),
]);

function readFileAsDataUrl(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
        return;
      }

      reject(new Error("missing file contents"));
    });
    reader.addEventListener("error", () => {
      reject(reader.error ?? new Error("file read failed"));
    });
    reader.readAsDataURL(file);
  });
}

export default function ImportRecipeDialog({
  onRecipeCreated,
  autoOpen = false,
  onAutoOpened,
  triggerClassName,
  triggerLabel = "Import recipe",
}: ImportRecipeDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const parsingRef = useRef(false);
  const requestAbortRef = useRef<AbortController | null>(null);
  const importGenerationRef = useRef(0);
  const hasLocalChangesRef = useRef(false);
  const savingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const keepWorkingRef = useRef<HTMLButtonElement>(null);
  const confirmationReturnFocusRef = useRef<HTMLElement | null>(null);
  const [step, setStep] = useState<DialogStep>("paste");
  const [importMode, setImportMode] = useState<ImportMode>("text");
  const [sourceText, setSourceText] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceImage, setSourceImage] = useState<File | null>(null);
  const preparedImageRef = useRef<File | null>(null);
  const [draft, setDraft] = useState<RecipeFormValues | null>(null);
  const [formDraft, setFormDraft] = useState<RecipeFormDraft | null>(null);
  const [draftKey, setDraftKey] = useState("");
  const [draftUserId, setDraftUserId] = useState<string | null>(null);
  const [draftJobId, setDraftJobId] = useState<string | null>(null);
  const [missingFields, setMissingFields] = useState<string[]>([]);
  const [imageCandidate, setImageCandidate] = useState<RecipeImageCandidate | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [stage, setStage] = useState<string | null>(null);
  const [isConfirmingDiscard, setIsConfirmingDiscard] = useState(false);

  useEffect(() => {
    if (!isParsing) {return;}
    const started = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Math.floor((Date.now() - started) / 1000);
      if (elapsed >= 40) {setStage("Still converting the recipe. Videos and large pages can take a little longer...");}
      else if (elapsed >= 15) {setStage("Extracting ingredients and instructions with Gemini...");}
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isParsing]);

  useEffect(() => {
    const controller = new AbortController();
    void clientFetch("/api/auth/me", { cache: "no-store", signal: controller.signal }).then(async (response) => {
      if (!response.ok || controller.signal.aborted) { return; }
      const payload: unknown = await response.json().catch(() => null);
      if (controller.signal.aborted || typeof payload !== "object" || payload === null ||
          !("user" in payload) || typeof payload.user !== "object" || payload.user === null ||
          !("id" in payload.user) || typeof payload.user.id !== "string") { return; }
      const userId = payload.user.id;
      let saved: (SavedImport & { sourceImage?: File | null }) | null = volatileDrafts.get(userId) ?? null;
      if (!saved) {
        try {
          const serialized = window.sessionStorage.getItem(`${draftStoragePrefix}${userId}`);
          if (serialized) {
            const parsed: unknown = JSON.parse(serialized);
            if (typeof parsed === "object" && parsed !== null && "step" in parsed &&
              (parsed.step === "paste" || parsed.step === "review") &&
              "sourceText" in parsed && typeof parsed.sourceText === "string" &&
              "sourceUrl" in parsed && typeof parsed.sourceUrl === "string" &&
              "draft" in parsed && (parsed.draft === null || typeof parsed.draft === "object")) {
              saved = restorableDraft(parsed as SavedImport);
            }
          }
        } catch { /* A corrupt or unavailable browser store leaves the current dialog usable. */ }
      }
      if (saved && !hasLocalChangesRef.current) {
        setStep(saved.step);
        setImportMode(saved.importMode);
        setSourceText(saved.sourceText);
        setSourceUrl(saved.sourceUrl);
        setSourceImage(saved.sourceImage ?? null);
        setDraft(saved.draft);
        setFormDraft(saved.formDraft);
        setDraftJobId(saved.draftJobId);
        setDraftKey(saved.draftKey);
        setMissingFields(saved.missingFields);
        setImageCandidate(saved.imageCandidate);
        if (saved.hadSourceImage && !saved.sourceImage && !saved.draft) {
          setError("Choose the recipe image again to continue importing.");
        }
      }
      setDraftUserId(userId);
    }).catch(() => undefined);
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!draftUserId) { return; }
    if (!sourceText && !sourceUrl && !sourceImage && !draft) {
      volatileDrafts.delete(draftUserId);
      try { window.sessionStorage.removeItem(`${draftStoragePrefix}${draftUserId}`); } catch { /* No stored copy. */ }
      return;
    }
    const saved: SavedImport & { sourceImage: File | null } = {
      step, importMode, sourceText, sourceUrl, hadSourceImage: Boolean(sourceImage), sourceImage,
      draft, formDraft, draftJobId, draftKey, missingFields, imageCandidate,
    };
    volatileDrafts.set(draftUserId, saved);
    try {
      window.sessionStorage.setItem(`${draftStoragePrefix}${draftUserId}`, JSON.stringify(restorableDraft(saved)));
    } catch { /* Navigation still retains the in-memory copy. */ }
  }, [draftUserId, step, importMode, sourceText, sourceUrl, sourceImage, draft, formDraft, draftJobId, draftKey, missingFields, imageCandidate]);

  useEffect(() => {
    if (isConfirmingDiscard) {
      keepWorkingRef.current?.focus();
    }
  }, [isConfirmingDiscard]);

  useEffect(
    () => () => {
      importGenerationRef.current += 1;
      requestAbortRef.current?.abort();
    },
    [],
  );

  function isBusy() {
    return parsingRef.current || savingRef.current;
  }

  function openDialog() {
    setIsConfirmingDiscard(false);
    dialogRef.current?.showModal();
    requestAnimationFrame(() => {
      if (step === "review") {
        dialogRef.current?.querySelector<HTMLInputElement>("#recipe-name")?.focus();
      } else if (importMode === "image") {
        fileInputRef.current?.focus();
      } else if (importMode === "url") {
        dialogRef.current?.querySelector<HTMLInputElement>("#recipe-source-url")?.focus();
      } else {
        textareaRef.current?.focus();
      }
    });
  }

  useEffect(() => {
    if (!autoOpen || dialogRef.current?.open) {
      return;
    }
    triggerRef.current?.click();
    onAutoOpened?.();
  }, [autoOpen, onAutoOpened]);

  function closeDialog() {
    if (savingRef.current) {
      return;
    }

    if (parsingRef.current) {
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

  function discardImport(force = false) {
    if (savingRef.current && !force) {
      return;
    }

    hasLocalChangesRef.current = true;

    importGenerationRef.current += 1;
    requestAbortRef.current?.abort();
    requestAbortRef.current = null;
    parsingRef.current = false;
    setIsParsing(false);
    setStage(null);
    setStep("paste");
    setImportMode("text");
    setSourceText("");
    setSourceUrl("");
    setSourceImage(null);
    preparedImageRef.current = null;
    setDraft(null);
    setFormDraft(null);
    setDraftKey("");
    setDraftJobId(null);
    setMissingFields([]);
    setImageCandidate(null);
    setError(null);
    setIsConfirmingDiscard(false);
    if (draftUserId) {
      volatileDrafts.delete(draftUserId);
      try { window.sessionStorage.removeItem(`${draftStoragePrefix}${draftUserId}`); } catch { /* No stored copy. */ }
    }
    dialogRef.current?.close();
  }

  function requestDiscard() {
    if (savingRef.current) {
      return;
    }
    if (parsingRef.current || sourceText.trim() || sourceUrl.trim() || sourceImage || draft) {
      confirmationReturnFocusRef.current = document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
      setIsConfirmingDiscard(true);
      return;
    }
    discardImport();
  }

  function keepWorking() {
    setIsConfirmingDiscard(false);
    requestAnimationFrame(() => confirmationReturnFocusRef.current?.focus());
  }

  function handleClose() {
    triggerRef.current?.focus();
  }

  function handleImportModeChange(mode: ImportMode) {
    hasLocalChangesRef.current = true;
    setImportMode(mode);
    setError(null);
    requestAnimationFrame(() => {
      if (mode === "text") {
        textareaRef.current?.focus();
      } else if (mode === "image") {
        fileInputRef.current?.focus();
      } else {
        dialogRef.current
          ?.querySelector<HTMLInputElement>("#recipe-source-url")
          ?.focus();
      }
    });
  }

  function handleImageChange(event: ChangeEvent<HTMLInputElement>) {
    hasLocalChangesRef.current = true;
    const file = event.target.files?.[0] ?? null;
    setSourceImage(file);
    preparedImageRef.current = null;
    setError(null);
  }

  async function buildRequestBody() {
    if (importMode === "text") {
      const text = sourceText.trim();
      if (!text) {
        throw new Error("Paste a recipe before continuing.");
      }

      return { type: "text", text };
    }

    if (importMode === "url") {
      const url = sourceUrl.trim();
      if (!url) {
        throw new Error("Enter a recipe URL before continuing.");
      }
      return { type: "url", url };
    }

    if (!sourceImage) {
      throw new Error("Choose a recipe image before continuing.");
    }

    if (!isSupportedImageType(sourceImage.type)) {
      throw new Error("Choose a JPEG, PNG, or WebP image.");
    }

    if (sourceImage.size === 0) {
      throw new Error("Choose an image that is not empty.");
    }

    if (sourceImage.size > MAX_RECIPE_SOURCE_BYTES) {
      throw new Error("Choose an image no larger than 20 MiB.");
    }

    const preparedImage = await prepareRecipeImage(sourceImage);
    preparedImageRef.current = preparedImage;
    const dataUrl = await readFileAsDataUrl(preparedImage).catch(() => {
      throw new Error("Unable to read that image. Please choose another file.");
    });
    const [, data = ""] = dataUrl.split(",", 2);
    if (!data) {
      throw new Error("Unable to read that image. Please choose another file.");
    }

    return {
      type: "image",
      image: {
        mimeType: preparedImage.type,
        data,
      },
    };
  }

  async function handleParse(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    hasLocalChangesRef.current = true;

    if (parsingRef.current) {
      return;
    }

    parsingRef.current = true;
    setIsParsing(true);
    setError(null);
    setStage("Starting import...");

    const generation = ++importGenerationRef.current;
    const controller = new AbortController();
    const deadlineSignal = AbortSignal.timeout(importTimeoutMs);
    const requestSignal = AbortSignal.any([controller.signal, deadlineSignal]);
    requestAbortRef.current = controller;
    const isCurrent = () => importGenerationRef.current === generation;

    try {
      let requestBody: Awaited<ReturnType<typeof buildRequestBody>>;
      try {
        requestBody = await buildRequestBody();
      } catch (buildError) {
        if (!isCurrent()) {
          return;
        }
        setError(
          buildError instanceof Error
            ? buildError.message
            : "Check the recipe source before continuing.",
        );
        if (importMode === "text") {
          textareaRef.current?.focus();
        } else if (importMode === "image") {
          fileInputRef.current?.focus();
        } else {
          dialogRef.current
            ?.querySelector<HTMLInputElement>("#recipe-source-url")
            ?.focus();
        }
        return;
      }

      if (!isCurrent()) {
        return;
      }

      setStage("Reading source and converting recipe with Gemini...");

      const response = await clientFetch("/api/recipe-imports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
        signal: requestSignal,
      });
      const payload: unknown = await response.json().catch(() => null);

      if (!isCurrent()) { return; }

      if (!response.ok) {
        setError(responseErrorMessage(payload));
        return;
      }

      const result = importResponseSchema.safeParse(payload);
      if (!result.success) {
        setError("The imported recipe was incomplete. Please try again.");
        return;
      }
      // Kept from this request: the address box can change before the draft is saved.
      setDraft({ ...result.data.draft, sourceUrl: requestBody.type === "url" ? requestBody.url : null });
      setFormDraft(null);
      setDraftKey(crypto.randomUUID());
      setMissingFields(result.data.status === "needs_input" ? result.data.missingFields : []);
      setDraftJobId(result.data.importJobId);
      setImageCandidate(
        result.data.imageCandidate?.kind === "source_url" && result.data.importJobId
          ? { ...result.data.imageCandidate, importJobId: result.data.importJobId }
          : result.data.imageCandidate?.kind === "source_upload" && preparedImageRef.current
            ? { kind: "source_upload", file: preparedImageRef.current }
            : null,
      );
      setStep("review");
      requestAnimationFrame(() => dialogRef.current?.querySelector<HTMLInputElement>("#recipe-name")?.focus());
    } catch (requestError) {
      if (!isCurrent()) {
        return;
      }
      if (deadlineSignal.aborted) {
        console.error("[recipe-import-ui] request timed out", {
          timeoutMs: importTimeoutMs,
        });
        setError(
          `Recipe import timed out after ${importTimeoutMs / 1000} seconds. Please try again.`,
        );
      } else if (!controller.signal.aborted) {
        console.error("[recipe-import-ui] request failed", {
          error:
            requestError instanceof Error
              ? requestError.message
              : String(requestError),
        });
        setError("Unable to reach the server. Please try again.");
      }
    } finally {
      if (isCurrent() && requestAbortRef.current === controller) {
        requestAbortRef.current = null;
      }
      if (isCurrent()) {
        parsingRef.current = false;
        setIsParsing(false);
        setStage(null);
      }
    }
  }

  function returnToPaste() {
    if (isBusy()) {
      return;
    }

    setStep("paste");
    setError(null);
    requestAnimationFrame(() => {
      if (importMode === "text") {
        textareaRef.current?.focus();
      } else if (importMode === "image") {
        fileInputRef.current?.focus();
      } else {
        dialogRef.current
          ?.querySelector<HTMLInputElement>("#recipe-source-url")
          ?.focus();
      }
    });
  }

  function returnToDraft() {
    if (!draft || isBusy()) {
      return;
    }
    setStep("review");
    setError(null);
    requestAnimationFrame(() => {
      dialogRef.current
        ?.querySelector<HTMLInputElement>("#recipe-name")
        ?.focus();
    });
  }

  function handleSavingChange(saving: boolean) {
    savingRef.current = saving;
    setIsSaving(saving);
  }

  function handleCreated() {
    discardImport(true);
    onRecipeCreated();
  }

  return (
    <>
      <button
        className={
          triggerClassName ??
          "rounded-xl border border-[#ded9cf] bg-white px-4 py-2 text-sm font-bold text-[#35644f] transition-colors hover:bg-[#edf3ed] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#35644f]"
        }
        data-first-use-target="recipes"
        onClick={openDialog}
        ref={triggerRef}
        type="button"
      >
        {triggerLabel}
      </button>

      <dialog
        aria-labelledby="import-recipe-dialog-title"
        className="pantry-dialog pantry-dialog-wide"
        style={{ width: "min(64rem, calc(100vw - 2rem))" }}
        onCancel={(event) => {
          event.preventDefault();
          closeDialog();
        }}
        onClose={handleClose}
        ref={dialogRef}
      >
        <div className="p-5 sm:p-7">
          <div className="mb-6 flex items-center justify-between gap-4 border-b border-[#e5e1d8] pb-4">
            <h2
              className="[font-family:Georgia,serif] text-2xl font-bold text-[#24342b]"
              id="import-recipe-dialog-title"
            >
              Import recipe
            </h2>
            <button
              aria-label="Close import recipe dialog"
              className="pantry-dialog-close"
              disabled={isSaving}
              onClick={closeDialog}
              type="button"
            >
              Close
            </button>
          </div>

          {step === "paste" ? (
            <form className="space-y-5" onSubmit={handleParse}>
              <fieldset className="space-y-2">
                <legend className="text-sm font-bold text-[#334238]">
                  Import from
                </legend>
                <div className="grid grid-cols-3 gap-2">
                  {importModeOptions.map((option) => (
                    <label
                      className="flex cursor-pointer items-center gap-2 rounded-xl border border-[#ded9cf] bg-white px-3 py-2 text-sm font-bold text-[#6f7a71] transition-colors has-[:checked]:border-[#35644f] has-[:checked]:bg-[#e8f1e9] has-[:checked]:text-[#285843] has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60"
                      key={option.value}
                    >
                      <input
                        checked={importMode === option.value}
                        disabled={isParsing}
                        name="recipe-import-mode"
                        onChange={() => handleImportModeChange(option.value)}
                        type="radio"
                        value={option.value}
                      />
                      {option.label}
                    </label>
                  ))}
                </div>
              </fieldset>

              <div>
                {importMode === "text" ? (
                  <label
                    className="text-sm font-bold text-[#334238]"
                    htmlFor="recipe-source-text"
                  >
                    Recipe text
                  </label>
                ) : null}
                {importMode === "image" ? (
                  <label
                    className="text-sm font-bold text-[#334238]"
                    htmlFor="recipe-source-image"
                  >
                    Recipe image
                  </label>
                ) : null}
                {importMode === "url" ? (
                  <label
                    className="text-sm font-bold text-[#334238]"
                    htmlFor="recipe-source-url"
                  >
                    Recipe URL
                  </label>
                ) : null}
                <p
                  className="mt-1 text-xs font-semibold text-[#8b958c]"
                  id="recipe-import-disclosure"
                >
                  {importMode === "url"
                    ? "For YouTube videos, Gemini reviews the public video. For recipe pages, we read the page and send its contents to Gemini. Review and complete the draft before saving."
                    : "Recipe sources are sent to Google Gemini for conversion. Review the draft before saving."}
                </p>
                {importMode === "image" ? (
                  <p className="mt-1 text-xs text-[#6f7a71]">JPEG, PNG, or WebP, up to 20 MiB. Large images are resized before import.</p>
                ) : null}
                {importMode === "text" ? (
                  <textarea
                    aria-describedby={
                      error
                        ? "recipe-import-disclosure recipe-import-error"
                        : "recipe-import-disclosure"
                    }
                    className="mt-1 min-h-64 w-full resize-y rounded-xl border border-[#d8d3c8] bg-white px-3 py-2 text-sm text-[#24342b] outline-none transition-colors placeholder:text-[#9aa39b] focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:cursor-not-allowed disabled:bg-[#f4f1e8]"
                    disabled={isParsing}
                    id="recipe-source-text"
                    maxLength={20000}
                    onChange={(event) => {
                      hasLocalChangesRef.current = true;
                      setSourceText(event.target.value);
                      setError(null);
                    }}
                    placeholder="Paste the recipe name, ingredients, and instructions"
                    ref={textareaRef}
                    required
                    value={sourceText}
                  />
                ) : null}
                {importMode === "image" ? (
                  <input
                    accept="image/jpeg,image/png,image/webp"
                    aria-describedby={
                      error
                        ? "recipe-import-disclosure recipe-import-error"
                        : "recipe-import-disclosure"
                    }
                    className="mt-1 w-full rounded-xl border border-[#d8d3c8] bg-white px-3 py-2 text-sm text-[#24342b] file:mr-3 file:rounded-lg file:border-0 file:bg-[#35644f] file:px-3 file:py-1.5 file:text-sm file:font-bold file:text-white disabled:cursor-not-allowed disabled:bg-[#f4f1e8]"
                    disabled={isParsing}
                    id="recipe-source-image"
                    onChange={handleImageChange}
                    ref={fileInputRef}
                    required={!sourceImage}
                    type="file"
                  />
                ) : null}
                {importMode === "url" ? (
                  <input
                    aria-describedby={
                      error
                        ? "recipe-import-disclosure recipe-import-error"
                        : "recipe-import-disclosure"
                    }
                    className="mt-1 h-11 w-full rounded-xl border border-[#d8d3c8] bg-white px-3 py-2 text-sm text-[#24342b] outline-none transition-colors placeholder:text-[#9aa39b] focus:border-[#35644f] focus:ring-2 focus:ring-[#35644f]/15 disabled:cursor-not-allowed disabled:bg-[#f4f1e8]"
                    disabled={isParsing}
                    id="recipe-source-url"
                    maxLength={2048}
                    onChange={(event) => {
                      hasLocalChangesRef.current = true;
                      setSourceUrl(event.target.value);
                      setError(null);
                    }}
                    placeholder="Recipe page or public YouTube Short URL"
                    required
                    type="url"
                    value={sourceUrl}
                  />
                ) : null}
              </div>

              {error ? (
                <p
                  className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800"
                  id="recipe-import-error"
                  role="alert"
                >
                  {error}
                </p>
              ) : null}

              {isParsing ? (
                <p
                  className="text-sm font-semibold text-[#6f7a71]"
                  role="status"
                >
                  {stage ?? "Converting recipe..."}
                </p>
              ) : null}

              <button
                className="pantry-button-primary"
                disabled={isParsing}
                type="submit"
              >
                {isParsing ? "Converting..." : "Review recipe"}
              </button>
              {draft ? (
                <button
                  className="pantry-button-secondary ml-3"
                  disabled={isParsing}
                  onClick={returnToDraft}
                  type="button"
                >
                  Return to edited draft
                </button>
              ) : null}
            </form>
          ) : null}

          {draft ? (
            <div className="space-y-6" hidden={step !== "review"}>
              {missingFields.length > 0 ? (
                <p className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-[#56410b]" role="status">
                  The video left out some recipe details. Fill in the blank fields before saving; no amounts or steps were guessed.
                </p>
              ) : null}
              <button
                className="pantry-button-secondary"
                disabled={isSaving}
                onClick={returnToPaste}
                type="button"
              >
                Back to import source
              </button>
              <RecipeForm
                draftState={formDraft}
                imageCandidate={imageCandidate}
                initialValues={draft}
                key={draftKey}
                onDraftChange={setFormDraft}
                onSubmittingChange={handleSavingChange}
                onSuccess={handleCreated}
                onCancel={requestDiscard}
              />
            </div>
          ) : null}

          {step === "paste" ? <div className="mt-6 border-t border-[#e5e1d8] pt-4">
            <button
              className="pantry-button-secondary"
              disabled={isSaving}
              onClick={requestDiscard}
              type="button"
            >
              Cancel
            </button>
          </div> : null}
          {isConfirmingDiscard ? (
            <div aria-live="polite" className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4" role="group">
              <p className="text-sm font-semibold text-[#24342b]">
                {isParsing ? "Cancel this import and discard your progress?" : "Discard this import and your draft?"}
              </p>
              <div className="mt-3 flex flex-wrap gap-3">
                <button className="pantry-button-secondary" onClick={keepWorking} ref={keepWorkingRef} type="button">Keep working</button>
                {!isParsing ? <button className="pantry-button-secondary" onClick={closeDialog} type="button">Close and keep draft</button> : null}
                <button className="pantry-button-destructive" onClick={() => discardImport()} type="button">Discard import</button>
              </div>
            </div>
          ) : null}
        </div>
      </dialog>
    </>
  );
}
