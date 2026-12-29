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
    <div className="rounded-[1.5rem] bg-[#f6e4d9] px-4 py-3 sm:max-w-md sm:px-5">
      <div className="flex items-center gap-3">
        <ActionIcon action="friends" className="size-6 shrink-0 text-[#a04d38]" />
        <div className="min-w-0 flex-1">
          <p className="font-bold text-[#1c2c24]">Share with friends</p>
          <p className="text-sm leading-5 text-[#4e5c52] [overflow-wrap:anywhere]">
            {friends?.length === 0 ? <>You haven’t added any friends yet. <Link className="font-bold text-[#35644f] underline" href="/account#friends">Add a friend</Link></>
              : isShared ? `${friends?.length === 1 ? friends[0].name : "Your friends"} can see and save this.` : "Only you can see this recipe."}
          </p>
        </div>
        <ShareSwitch checked={isShared} disabled={pending} label="Share with friends" onChange={(next) => void change(next)} />
      </div>
      {error ? <p className="mt-2 text-sm font-semibold text-red-800" role="alert">{error}</p> : null}
    </div>
  );
}
