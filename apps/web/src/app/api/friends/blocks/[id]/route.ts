import { withFriendAuth, withId } from "@/lib/friends-request";
import { personIdSchema } from "@/schemas/friends";
import { blockFriend, unblockPerson } from "@/services/friend-service";

type Context = { params: Promise<{ id: string }> };

function change(request: Request, { params }: Context, apply: (userId: string, id: string) => Promise<void>) {
  return withFriendAuth(request, "/api/friends/blocks/[id]", async (userId) => withId((await params).id, personIdSchema, async (id) => {
    await apply(userId, id);
    return new Response(null, { status: 204 });
  }));
}

export function POST(request: Request, context: Context) {
  return change(request, context, blockFriend);
}

export function DELETE(request: Request, context: Context) {
  return change(request, context, unblockPerson);
}
