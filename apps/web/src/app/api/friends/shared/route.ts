import { noStore, readAuthRequest } from "@/lib/auth-request";
import { withFriendAuth } from "@/lib/friends-request";
import { shareRecipesSchema } from "@/schemas/friends";
import { shareRecipes } from "@/services/shared-recipe-service";

/** Shows some of your own recipes to friends, or stops showing them. */
export function PATCH(request: Request) {
  return withFriendAuth(request, "/api/friends/shared", async (userId) => {
    const { data, response } = await readAuthRequest(request, shareRecipesSchema, "Choose at least one recipe.", 32 * 1024);
    return response ?? Response.json({ sharedCount: await shareRecipes(userId, data) }, { headers: noStore });
  });
}
