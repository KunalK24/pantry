import { noStore } from "@/lib/auth-request";
import { withFriendAuth } from "@/lib/friends-request";
import { InvalidPageCursorError } from "@/lib/page-cursor";
import { friendRecipeQuerySchema } from "@/schemas/friends";
import { listFriendRecipes } from "@/services/shared-recipe-service";

const invalidFilters = () => Response.json({ error: "Invalid recipe filters" }, { status: 400, headers: noStore });

export function GET(request: Request) {
  return withFriendAuth(request, "/api/friends/recipes", async (userId) => {
    const query = friendRecipeQuerySchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
    if (!query.success) {
      return invalidFilters();
    }
    try {
      return Response.json(await listFriendRecipes(userId, query.data), { headers: noStore });
    } catch (error) {
      if (error instanceof InvalidPageCursorError) {
        return invalidFilters();
      }
      throw error;
    }
  });
}
