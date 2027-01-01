import { noStore } from "@/lib/auth-request";
import { withBankAuth } from "@/lib/recipe-bank-request";
import { bankRecipeQuerySchema } from "@/schemas/list-page";
import { listBankRecipes } from "@/services/recipe-bank-service";

export function GET(request: Request) {
  return withBankAuth(request, "/api/recipe-bank", async (userId) => {
    const query = bankRecipeQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    return query.success
      ? Response.json(await listBankRecipes(userId, query.data), { headers: noStore })
      : Response.json({ error: "Invalid recipe filters" }, { status: 400, headers: noStore });
  });
}
