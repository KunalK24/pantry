"use client";

import type { HomeResponse } from "@pantry/shared/home";
import Link from "next/link";
import { useState } from "react";

import HomePanel, { HomeCardShelf } from "@/components/HomePanel";

import AddFriendDialog from "./AddFriendDialog";
import FriendRecipeCard from "./FriendRecipeCard";

/** The last part of Home: what friends shared this week, or how to add the first friend. With nothing new it stays away. */
export default function HomeFriends({ friends, onAdded }: { friends: HomeResponse["friends"]; onAdded: () => void }) {
  const [adding, setAdding] = useState(false);

  return <>
    {friends && !friends.hasFriends ? <HomePanel
      actions={<button className="pantry-button-primary" onClick={() => setAdding(true)} type="button">Add a friend</button>}
      foods={["books", "cookies", "jar"]}
      id="home-friends-title"
      title="Friends"
      tone="friends"
    >Swap recipes with people you know. They only see the ones you choose to share.</HomePanel> : null}
    {friends?.recipes.length ? <HomeCardShelf
      action={<Link className="pantry-button-secondary" href="/recipes?view=friends">See all →</Link>}
      id="home-friends-title"
      title="New from friends"
      tone="friends"
    >
      {friends.recipes.map((recipe) => <FriendRecipeCard fromHome key={recipe.id} recipe={recipe} />)}
    </HomeCardShelf> : null}
    {adding ? <AddFriendDialog onClose={() => { setAdding(false); onAdded(); }} /> : null}
  </>;
}
