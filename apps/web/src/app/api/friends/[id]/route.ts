import { withFriendAuth, withId } from "@/lib/friends-request";
import { personIdSchema } from "@/schemas/friends";
import { removeFriend } from "@/services/friend-service";

export function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  return withFriendAuth(request, "/api/friends/[id]", async (userId) => withId((await params).id, personIdSchema, async (id) => {
    await removeFriend(userId, id);
    return new Response(null, { status: 204 });
  }));
}
