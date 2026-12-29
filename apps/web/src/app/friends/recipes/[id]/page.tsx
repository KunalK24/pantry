import FriendRecipe from "@/components/friends/FriendRecipe";
import SignedInShell from "@/components/SignedInShell";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SignedInShell activeSection="recipes"><FriendRecipe key={id} recipeId={id} /></SignedInShell>;
}
