import { noStore } from "@/lib/auth-request";
import { withFriendAuth, withId } from "@/lib/friends-request";
import { recipeIdSchema } from "@/schemas/recipe";
import { getFriendRecipe } from "@/services/shared-recipe-service";

export function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withFriendAuth(request, "/api/friends/recipes/[id]", async (userId) => withId((await params).id, recipeIdSchema, async (id) =>
    Response.json(await getFriendRecipe(userId, id), { headers: noStore })));
}
