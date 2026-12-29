import ShareRecipesPage from "@/components/friends/ShareRecipesPage";
import SignedInShell from "@/components/SignedInShell";

export default function Page() {
  return <SignedInShell activeSection="recipes"><ShareRecipesPage /></SignedInShell>;
}
