"use client";

import type { AccountUser } from "@pantry/shared/account";
import { useRef, useState, type ChangeEvent } from "react";

import ProfileAvatar from "@/components/ProfileAvatar";
import { Plank, ScaledFoodRow } from "@/components/Shelf";
import { saveProfile } from "@/lib/account-request";
import { prepareProfilePhoto } from "@/lib/profile-photo-upload";

/** The profile photo on a kitchen shelf, with buttons to change it. Each change is saved straight away. */
export default function ProfilePhotoField({ user, onSaved, onBusyChange, isMainAction = false }: {
  user: AccountUser;
  /** Set where adding a photo is the main thing to do. */
  isMainAction?: boolean;
  onSaved: (user: AccountUser) => void;
  onBusyChange?: (isBusy: boolean) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const busyRef = useRef(false);
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(change: () => ReturnType<typeof saveProfile>) {
    if (busyRef.current) {
      return;
    }
    busyRef.current = true;
    setIsBusy(true);
    onBusyChange?.(true);
    setError(null);
    try {
      const result = await change();
      if ("error" in result) {
        setError(result.error);
      } else {
        onSaved(result.user);
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Your photo couldn’t be saved. Please try again.");
    } finally {
      busyRef.current = false;
      setIsBusy(false);
      onBusyChange?.(false);
    }
  }

  function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Cleared so that choosing the same photo again still counts as a change.
    event.target.value = "";
    if (file) {
      void run(async () => saveProfile("/api/account/photo", "POST", await prepareProfilePhoto(file)));
    }
  }

  return (
    <div>
      <div className="overflow-hidden rounded-[1.5rem]">
        <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-3 bg-[#cfdccb] px-4 pt-6">
          <ScaledFoodRow className="h-20 min-w-0 justify-end gap-1.5" foods={["oil", "garlic"]} />
          <div className="mb-3 rounded-full border-4 border-[#fff4df]">
            <ProfileAvatar className={`size-28 text-5xl ${isBusy ? "opacity-60" : ""}`} user={user} />
          </div>
          <ScaledFoodRow className="h-20 min-w-0 gap-1.5" foods={["apple", "basil"]} />
        </div>
        <Plank slim />
      </div>
      <input accept="image/jpeg,image/png,image/webp" aria-label="Profile photo" className="sr-only" onChange={handleFile} ref={inputRef} tabIndex={-1} type="file" />
      <div className="mt-4 flex flex-wrap gap-3">
        <button className={isMainAction && !user.photoVersion ? "pantry-button-primary" : "pantry-button-secondary"} disabled={isBusy} onClick={() => inputRef.current?.click()} type="button">
          {isBusy ? "Saving photo..." : user.photoVersion ? "Change photo" : "Choose a photo"}
        </button>
        {user.photoVersion ? (
          <button className="pantry-button-secondary text-[#a74336]!" disabled={isBusy} onClick={() => void run(() => saveProfile("/api/account/photo", "DELETE"))} type="button">
            Remove
          </button>
        ) : null}
      </div>
      {error ? <p className="mt-3 text-sm font-semibold text-[#9b4f40]" role="alert">{error}</p> : null}
    </div>
  );
}
