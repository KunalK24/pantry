import FriendShelf from "@/components/friends/FriendShelf";
import SignedInShell from "@/components/SignedInShell";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SignedInShell activeSection="recipes"><FriendShelf friendId={id} key={id} /></SignedInShell>;
}
