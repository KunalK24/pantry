import FriendsPage from "@/components/friends/FriendsPage";
import SignedInShell from "@/components/SignedInShell";

export default function Page() {
  return <SignedInShell activeSection="recipes"><FriendsPage /></SignedInShell>;
}
