import { requireAuth } from "@/lib/auth";
import { listIngredientNames } from "@/services/ingredient-name-service";

export async function GET(request: Request) {
  const auth = await requireAuth(request);
  if (auth.response) { return auth.response; }

  try {
    return Response.json({ names: await listIngredientNames(auth.user.id) });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Internal Server Error" }, { status: 500 });
  }
}
