import BankRecipe from "@/components/recipe-bank/BankRecipe";
import SignedInShell from "@/components/SignedInShell";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <SignedInShell activeSection="recipes"><BankRecipe key={id} recipeId={id} /></SignedInShell>;
}
