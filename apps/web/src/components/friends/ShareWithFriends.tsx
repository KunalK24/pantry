"use client";

import { isSharedRecipesResponse } from "@pantry/shared/friends";
import type { RecipeDetail } from "@pantry/shared/recipe";
import Link from "next/link";
import { useState } from "react";

import ActionIcon from "@/components/ActionIcon";
import { useFriends } from "@/hooks/useFriends";
import { errorMessage, friendRequest } from "@/lib/friends-api";

import ShareSwitch from "./ShareSwitch";

/** The switch on a recipe's page for whether friends see it. */
export default function ShareWithFriends({ recipe, onChange }: { recipe: RecipeDetail; onChange: (isShared: boolean) => void }) {
  const friends = useFriends().data?.friends;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isShared = recipe.isShared ?? false;

  async function change(next: boolean) {
    setPending(true);
    setError(null);
    onChange(next);
    try {
      await friendRequest("/api/friends/shared", isSharedRecipesResponse, { method: "PATCH", body: { recipeIds: [recipe.id], isShared: next } });
    } catch (caught) {
      onChange(!next);
      setError(errorMessage(caught));
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex min-h-11 flex-col justify-center">
      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm font-bold text-[#344b3a]">
        <ActionIcon action="friends" className="size-5 shrink-0 text-[#35644f]" />
        Share with friends
        <ShareSwitch checked={isShared} disabled={pending} label="Share with friends" onChange={(next) => void change(next)} />
      </label>
      {isShared && friends?.length === 0 ? <p className="mt-1 text-sm text-[#5c685f]">You haven’t added any friends yet. <Link className="font-bold text-[#35644f] underline" href="/account#friends">Add a friend</Link></p> : null}
      {error ? <p className="mt-1 text-sm font-semibold text-red-800" role="alert">{error}</p> : null}
    </div>
  );
}
