import { noStore } from "@/lib/auth-request";
import { withBankAuth } from "@/lib/recipe-bank-request";
import { getBankRecipe } from "@/services/recipe-bank-service";

export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withBankAuth(request, "/api/recipe-bank/[id]", async (userId) =>
    Response.json(await getBankRecipe(userId, (await params).id), { headers: noStore }));
}
