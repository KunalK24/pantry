import { noStore } from "@/lib/auth-request";
import { withBankAuth } from "@/lib/recipe-bank-request";
import { saveBankRecipe } from "@/services/recipe-bank-service";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withBankAuth(request, "/api/recipe-bank/[id]/save", async (userId) =>
    Response.json({ recipeId: await saveBankRecipe(userId, (await params).id) }, { headers: noStore }));
}
