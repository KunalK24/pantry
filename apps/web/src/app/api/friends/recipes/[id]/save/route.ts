import { noStore } from "@/lib/auth-request";
import { withFriendAuth, withId } from "@/lib/friends-request";
import { recipeIdSchema } from "@/schemas/recipe";
import { saveFriendRecipe } from "@/services/shared-recipe-service";

export function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withFriendAuth(request, "/api/friends/recipes/[id]/save", async (userId) => withId((await params).id, recipeIdSchema, async (id) =>
    Response.json({ recipeId: await saveFriendRecipe(userId, id) }, { headers: noStore })));
}
