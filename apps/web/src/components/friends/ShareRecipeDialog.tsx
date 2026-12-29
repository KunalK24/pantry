"use client";

import { isSharedRecipesResponse } from "@pantry/shared/friends";
import type { RecipeDetail } from "@pantry/shared/recipe";
import Link from "next/link";
import { useState } from "react";

import { useFriends } from "@/hooks/useFriends";
import { errorMessage, friendRequest } from "@/lib/friends-api";

import FriendDialog, { DialogError } from "./FriendDialog";
import ShareSwitch from "./ShareSwitch";

export default function ShareRecipeDialog({ recipe, onChange, onClose }: { recipe: RecipeDetail; onChange: (isShared: boolean) => void; onClose: () => void }) {
  const friends = useFriends().data?.friends;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isShared = recipe.isShared ?? false;

  async function change(next: boolean) {
    if (pending) {
      return;
    }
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

  const audience = !friends ? "Everyone in your friends list" : friends.length === 0 ? "You haven’t added any friends yet"
    : friends.length === 1 ? friends[0].name : `All ${friends.length} friends`;
  return (
    <FriendDialog closeLabel="Done" onClose={onClose} title={`Share ${recipe.name}`}>
      <div className="flex items-center justify-between gap-4 rounded-2xl bg-[#f4ead0] p-4">
        <div>
          <p className="font-bold">Show to friends</p>
          <p className="text-sm text-[#4b4327] [overflow-wrap:anywhere]">{audience}</p>
        </div>
        <ShareSwitch checked={isShared} disabled={pending} label="Show to friends" onChange={(next) => void change(next)} />
      </div>
      <p className="text-sm leading-6 text-[#4e5c52]">Friends can save their own copy. Your pantry, plans and lists stay private.</p>
      <DialogError>{error}</DialogError>
      <Link className="pantry-button-secondary" href="/friends">{friends?.length === 0 ? "Invite a friend" : "Open Friends"}</Link>
    </FriendDialog>
  );
}
